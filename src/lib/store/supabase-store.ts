import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  canDeleteDocument,
  canEditDocument,
  canManageSharing,
  canReadDocument,
  resolveDocumentAccess,
  type ShareGrant,
} from "../access";
import { toPublicUser } from "../auth";
import {
  countWordsAndChars,
  createEmptyTipTapDoc,
  extractPlainTextSnippet,
} from "../markdown-to-tiptap";
import type {
  CollaboratorSessionPresence,
  DocumentCollaboratorPresence,
  DocumentCommentView,
  DocumentDetail,
  DocumentShareView,
  DocumentSummary,
  DocumentVersionDetail,
  PresenceStatus,
  PublicUser,
  SharePermission,
  TipTapDoc,
  UserRecord,
} from "../types";
import {
  sanitizeStorageSegment,
  validateCheckpointReason,
  validateCommentBody,
  validateCommentQuote,
  validateDocumentTitle,
  validatePresenceInput,
  validateSharePermission,
  validateTipTapContent,
} from "../validation";
import {
  AUTOSAVE_COALESCE_MS,
  MAX_VERSIONS_PER_DOC,
  PRESENCE_TTL_MS,
  sameDocSnapshot,
} from "./memory-store";
import {
  type CreateCommentInput,
  type CreateDocumentInput,
  type CreateVersionCheckpointInput,
  type DeleteCommentInput,
  type DocumentStore,
  type RemovePresenceInput,
  type RestoreVersionInput,
  type RevokeShareInput,
  type ShareDocumentInput,
  StoreError,
  type UpdateCommentInput,
  type UpdateDocumentInput,
  type UpsertPresenceInput,
} from "./types";

const UPLOAD_BUCKET = "document-uploads";

interface DbPublicUserRow {
  id: string;
  email: string;
  name: string;
  role_title: string;
  avatar_color: string;
  created_at: string;
}

interface DbUserRow extends DbPublicUserRow {
  password_hash: string;
}

interface DbDocumentRow {
  id: string;
  title: string;
  content: TipTapDoc;
  owner_id: string;
  source_file_name: string | null;
  source_file_path: string | null;
  created_at: string;
  updated_at: string;
}

interface DbShareRow {
  id: string;
  document_id: string;
  shared_with_user_id: string;
  permission: SharePermission;
  created_at: string;
}

interface DbCommentRow {
  id: string;
  document_id: string;
  author_id: string;
  body: string;
  quoted_text: string | null;
  resolved: boolean;
  created_at: string;
  updated_at: string;
}

interface DbVersionRow {
  id: string;
  document_id: string;
  author_id: string;
  title: string;
  content: TipTapDoc;
  snippet: string;
  word_count: number;
  reason: string;
  created_at: string;
}

interface DbPresenceRow {
  document_id: string;
  user_id: string;
  tab_id: string;
  status: PresenceStatus;
  device_label?: string | null;
  cursor_anchor?: number | null;
  cursor_head?: number | null;
  pointer_x?: number | null;
  pointer_y?: number | null;
  last_seen_at: string;
}

function mapUserRow(row: DbUserRow): UserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    roleTitle: row.role_title,
    avatarColor: row.avatar_color,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  };
}

export class SupabaseDocumentStore implements DocumentStore {
  public readonly backendName = "supabase" as const;
  private readonly supabase: SupabaseClient;

  constructor(supabaseUrl: string, serviceRoleKey: string) {
    this.supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  async listPublicUsers(): Promise<PublicUser[]> {
    const { data, error } = await this.supabase
      .from("users")
      .select("id, email, name, role_title, avatar_color, created_at")
      .order("created_at", { ascending: true });

    if (error) {
      throw new StoreError(`Failed to load users: ${error.message}`, 500);
    }

    return ((data ?? []) as DbPublicUserRow[]).map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      roleTitle: row.role_title,
      avatarColor: row.avatar_color,
      createdAt: row.created_at,
    }));
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    const { data, error } = await this.supabase
      .from("users")
      .select("id, email, name, role_title, avatar_color, password_hash, created_at")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      throw new StoreError(`Failed to query user: ${error.message}`, 500);
    }
    return data ? mapUserRow(data as DbUserRow) : null;
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;

    const { data, error } = await this.supabase
      .from("users")
      .select("id, email, name, role_title, avatar_color, password_hash, created_at")
      .eq("email", normalized)
      .maybeSingle();

    if (error) {
      throw new StoreError(`Failed to query user by email: ${error.message}`, 500);
    }
    return data ? mapUserRow(data as DbUserRow) : null;
  }

  private async fetchUsersMap(): Promise<Map<string, PublicUser>> {
    const users = await this.listPublicUsers();
    return new Map(users.map((u) => [u.id, u]));
  }

  private async fetchSharesForDocuments(documentIds: string[]): Promise<DbShareRow[]> {
    if (documentIds.length === 0) return [];
    const { data, error } = await this.supabase
      .from("document_shares")
      .select("id, document_id, shared_with_user_id, permission, created_at")
      .in("document_id", documentIds);

    if (error) {
      throw new StoreError(`Failed to load document shares: ${error.message}`, 500);
    }
    return (data ?? []) as DbShareRow[];
  }

  private async fetchDocAndAccess(documentId: string, actorUserId: string) {
    const [docRes, shareRows, usersMap] = await Promise.all([
      this.supabase
        .from("documents")
        .select(
          "id, title, content, owner_id, source_file_name, source_file_path, created_at, updated_at"
        )
        .eq("id", documentId)
        .maybeSingle(),
      this.fetchSharesForDocuments([documentId]).catch(() => [] as DbShareRow[]),
      this.fetchUsersMap(),
    ]);

    if (docRes.error) {
      if (docRes.error.code === "22P02") {
        throw new StoreError("Document not found.", 404);
      }
      throw new StoreError(`Failed to fetch document: ${docRes.error.message}`, 500);
    }
    if (!docRes.data) {
      throw new StoreError("Document not found.", 404);
    }

    const docRow = docRes.data as DbDocumentRow;
    const grants: ShareGrant[] = shareRows.map((s) => ({
      sharedWithUserId: s.shared_with_user_id,
      permission: s.permission,
    }));
    const role = resolveDocumentAccess(actorUserId, docRow.owner_id, grants);

    return { docRow, shareRows, grants, role, usersMap };
  }

  private mapCommentRow(
    row: DbCommentRow,
    usersMap: Map<string, PublicUser>
  ): DocumentCommentView {
    const author = usersMap.get(row.author_id);
    if (!author) {
      throw new StoreError("Comment author record is missing.", 500);
    }
    return {
      id: row.id,
      documentId: row.document_id,
      body: row.body,
      quotedText: row.quoted_text,
      resolved: row.resolved,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      author,
    };
  }

  private mapVersionRow(
    row: DbVersionRow,
    usersMap: Map<string, PublicUser>
  ): DocumentVersionDetail {
    const author = usersMap.get(row.author_id);
    if (!author) {
      throw new StoreError("Version author record is missing.", 500);
    }
    const contentCheck = validateTipTapContent(row.content);
    const normalizedContent = contentCheck.ok
      ? contentCheck.value
      : createEmptyTipTapDoc();
    return {
      id: row.id,
      documentId: row.document_id,
      title: row.title,
      snippet: row.snippet || extractPlainTextSnippet(normalizedContent),
      wordCount: row.word_count,
      reason: row.reason,
      createdAt: row.created_at,
      author,
      content: normalizedContent,
    };
  }

  private async recordVersionRow(params: {
    docRow: DbDocumentRow;
    authorId: string;
    reason: string;
    coalesceAutosave: boolean;
    timestampIso?: string;
  }): Promise<DbVersionRow> {
    const nowIso = params.timestampIso ?? new Date().toISOString();
    const contentCheck = validateTipTapContent(params.docRow.content);
    const normalizedContent = contentCheck.ok
      ? contentCheck.value
      : createEmptyTipTapDoc();
    const snippet = extractPlainTextSnippet(normalizedContent);
    const wordCount = countWordsAndChars(normalizedContent).words;

    const { data: latestRows } = await this.supabase
      .from("document_versions")
      .select(
        "id, document_id, author_id, title, content, snippet, word_count, reason, created_at"
      )
      .eq("document_id", params.docRow.id)
      .order("created_at", { ascending: false })
      .limit(1);

    const latest = ((latestRows ?? []) as DbVersionRow[])[0];
    const monotonicIso =
      latest &&
      new Date(nowIso).getTime() <= new Date(latest.created_at).getTime()
        ? new Date(new Date(latest.created_at).getTime() + 1).toISOString()
        : nowIso;

    if (latest) {
      const latestCheck = validateTipTapContent(latest.content);
      const latestContent = latestCheck.ok
        ? latestCheck.value
        : createEmptyTipTapDoc();
      const identical = sameDocSnapshot(
        latest.title,
        latestContent,
        params.docRow.title,
        normalizedContent
      );

      if (identical && params.coalesceAutosave) {
        return latest;
      }

      if (
        identical &&
        latest.reason === params.reason &&
        latest.author_id === params.authorId &&
        Math.abs(
          new Date(nowIso).getTime() - new Date(latest.created_at).getTime()
        ) < 5_000
      ) {
        return latest;
      }

      if (
        params.coalesceAutosave &&
        latest.reason === "Autosave checkpoint" &&
        params.reason === "Autosave checkpoint" &&
        latest.author_id === params.authorId &&
        new Date(monotonicIso).getTime() - new Date(latest.created_at).getTime() <
          AUTOSAVE_COALESCE_MS
      ) {
        const { data: updated, error: updateErr } = await this.supabase
          .from("document_versions")
          .update({
            title: params.docRow.title,
            content: normalizedContent,
            snippet,
            word_count: wordCount,
            created_at: monotonicIso,
          })
          .eq("id", latest.id)
          .select(
            "id, document_id, author_id, title, content, snippet, word_count, reason, created_at"
          )
          .single();

        if (!updateErr && updated) {
          return updated as DbVersionRow;
        }
      }
    }

    const { data: inserted, error: insertErr } = await this.supabase
      .from("document_versions")
      .insert({
        document_id: params.docRow.id,
        author_id: params.authorId,
        title: params.docRow.title,
        content: normalizedContent,
        snippet,
        word_count: wordCount,
        reason: params.reason,
        created_at: monotonicIso,
      })
      .select(
        "id, document_id, author_id, title, content, snippet, word_count, reason, created_at"
      )
      .single();

    if (insertErr || !inserted) {
      throw new StoreError(
        `Failed to record version checkpoint: ${insertErr?.message ?? "Unknown error"}`,
        500
      );
    }

    // Best-effort trim beyond MAX_VERSIONS_PER_DOC
    const { data: allIds } = await this.supabase
      .from("document_versions")
      .select("id")
      .eq("document_id", params.docRow.id)
      .order("created_at", { ascending: false });
    if (allIds && allIds.length > MAX_VERSIONS_PER_DOC) {
      const staleIds = (allIds as { id: string }[])
        .slice(MAX_VERSIONS_PER_DOC)
        .map((r) => r.id);
      if (staleIds.length > 0) {
        await this.supabase.from("document_versions").delete().in("id", staleIds);
      }
    }

    return inserted as DbVersionRow;
  }

  private assembleDetail(
    row: DbDocumentRow,
    viewerUserId: string,
    shareRows: DbShareRow[],
    usersMap: Map<string, PublicUser>
  ): DocumentDetail {
    const owner = usersMap.get(row.owner_id);
    if (!owner) {
      throw new StoreError("Document owner record is missing.", 500);
    }

    const grants: ShareGrant[] = shareRows.map((s) => ({
      sharedWithUserId: s.shared_with_user_id,
      permission: s.permission,
    }));

    const accessRole = resolveDocumentAccess(viewerUserId, row.owner_id, grants);
    if (!canReadDocument(accessRole) || accessRole === "none") {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    const shareViews: DocumentShareView[] = shareRows
      .map((s) => {
        const u = usersMap.get(s.shared_with_user_id);
        if (!u) return null;
        return {
          id: s.id,
          documentId: s.document_id,
          permission: s.permission,
          createdAt: s.created_at,
          user: u,
        };
      })
      .filter((item): item is DocumentShareView => item !== null)
      .sort((a, b) => a.user.name.localeCompare(b.user.name));

    const contentCheck = validateTipTapContent(row.content);
    const normalizedContent = contentCheck.ok
      ? contentCheck.value
      : createEmptyTipTapDoc();

    return {
      id: row.id,
      title: row.title,
      snippet: extractPlainTextSnippet(normalizedContent),
      content: normalizedContent,
      owner,
      accessRole,
      isOwner: accessRole === "owner",
      sourceFileName: row.source_file_name,
      sourceFilePath: row.source_file_path,
      shares: shareViews,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async listDocumentsForUser(userId: string): Promise<DocumentSummary[]> {
    const [ownedRes, sharedGrantsRes, usersMap] = await Promise.all([
      this.supabase
        .from("documents")
        .select(
          "id, title, content, owner_id, source_file_name, source_file_path, created_at, updated_at"
        )
        .eq("owner_id", userId)
        .order("updated_at", { ascending: false }),
      this.supabase
        .from("document_shares")
        .select("document_id")
        .eq("shared_with_user_id", userId),
      this.fetchUsersMap(),
    ]);

    if (ownedRes.error) {
      throw new StoreError(`Failed to load owned documents: ${ownedRes.error.message}`, 500);
    }
    if (sharedGrantsRes.error) {
      throw new StoreError(
        `Failed to load shared document grants: ${sharedGrantsRes.error.message}`,
        500
      );
    }

    const ownedRows = (ownedRes.data ?? []) as DbDocumentRow[];
    const ownedIds = new Set(ownedRows.map((d) => d.id));
    const sharedDocIds = ((sharedGrantsRes.data ?? []) as { document_id: string }[])
      .map((s) => s.document_id)
      .filter((id) => !ownedIds.has(id));

    let sharedRows: DbDocumentRow[] = [];
    if (sharedDocIds.length > 0) {
      const { data, error } = await this.supabase
        .from("documents")
        .select(
          "id, title, content, owner_id, source_file_name, source_file_path, created_at, updated_at"
        )
        .in("id", sharedDocIds);

      if (error) {
        throw new StoreError(`Failed to load shared documents: ${error.message}`, 500);
      }
      sharedRows = (data ?? []) as DbDocumentRow[];
    }

    const allRows = [...ownedRows, ...sharedRows];
    const allShares = await this.fetchSharesForDocuments(allRows.map((d) => d.id));

    const summaries: DocumentSummary[] = allRows.map((row) => {
      const docShares = allShares.filter((s) => s.document_id === row.id);
      const detail = this.assembleDetail(row, userId, docShares, usersMap);
      const { content: _content, sourceFilePath: _path, ...summary } = detail;
      return summary;
    });

    return summaries.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  async getDocumentForUser(documentId: string, userId: string): Promise<DocumentDetail> {
    const { docRow, shareRows, usersMap } = await this.fetchDocAndAccess(
      documentId,
      userId
    );
    return this.assembleDetail(docRow, userId, shareRows, usersMap);
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentDetail> {
    const titleCheck = validateDocumentTitle(input.title ?? "Untitled Document");
    if (!titleCheck.ok) {
      throw new StoreError(titleCheck.error, 400);
    }

    let content: TipTapDoc = createEmptyTipTapDoc();
    if (input.content !== undefined) {
      const contentCheck = validateTipTapContent(input.content);
      if (!contentCheck.ok) {
        throw new StoreError(contentCheck.error, 400);
      }
      content = contentCheck.value;
    }

    const usersMap = await this.fetchUsersMap();
    const owner = usersMap.get(input.ownerId);
    if (!owner) {
      throw new StoreError("Authenticated owner account was not found.", 401);
    }

    const { data, error } = await this.supabase
      .from("documents")
      .insert({
        title: titleCheck.value,
        content,
        owner_id: owner.id,
        source_file_name: input.sourceFileName ?? null,
        source_file_path: input.sourceFilePath ?? null,
      })
      .select(
        "id, title, content, owner_id, source_file_name, source_file_path, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      throw new StoreError(
        `Failed to create document: ${error?.message ?? "Unknown error"}`,
        500
      );
    }

    const createdDoc = data as DbDocumentRow;
    await this.recordVersionRow({
      docRow: createdDoc,
      authorId: owner.id,
      reason: input.sourceFileName ? "Imported from file" : "Initial version",
      coalesceAutosave: false,
      timestampIso: createdDoc.created_at,
    }).catch(() => null);

    return this.assembleDetail(createdDoc, owner.id, [], usersMap);
  }

  async updateDocument(input: UpdateDocumentInput): Promise<DocumentDetail> {
    if (input.title === undefined && input.content === undefined) {
      throw new StoreError("Provide a title or content update.", 400);
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (input.title !== undefined) {
      const titleCheck = validateDocumentTitle(input.title);
      if (!titleCheck.ok) {
        throw new StoreError(titleCheck.error, 400);
      }
      patch.title = titleCheck.value;
    }

    if (input.content !== undefined) {
      const contentCheck = validateTipTapContent(input.content);
      if (!contentCheck.ok) {
        throw new StoreError(contentCheck.error, 400);
      }
      patch.content = contentCheck.value;
    }

    const { docRow: existing, shareRows, role, usersMap } =
      await this.fetchDocAndAccess(input.documentId, input.actorUserId);

    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }
    if (!canEditDocument(role)) {
      throw new StoreError(
        "You have view-only access to this document and cannot save changes.",
        403
      );
    }

    const { data: updatedData, error: updateError } = await this.supabase
      .from("documents")
      .update(patch)
      .eq("id", existing.id)
      .select(
        "id, title, content, owner_id, source_file_name, source_file_path, created_at, updated_at"
      )
      .single();

    if (updateError || !updatedData) {
      throw new StoreError(
        `Failed to update document: ${updateError?.message ?? "Unknown error"}`,
        500
      );
    }

    const updatedRow = updatedData as DbDocumentRow;
    const explicitReason = input.checkpointReason?.trim();
    const reasonCheck = validateCheckpointReason(
      explicitReason || "Autosave checkpoint"
    );
    const reason = reasonCheck.ok ? reasonCheck.value : "Autosave checkpoint";

    await this.recordVersionRow({
      docRow: updatedRow,
      authorId: input.actorUserId,
      reason,
      coalesceAutosave: !explicitReason || reason === "Autosave checkpoint",
      timestampIso: updatedRow.updated_at,
    }).catch(() => null);

    return this.assembleDetail(updatedRow, input.actorUserId, shareRows, usersMap);
  }

  async deleteDocument(documentId: string, actorUserId: string): Promise<void> {
    const { data: existingData, error: fetchError } = await this.supabase
      .from("documents")
      .select("id, owner_id, source_file_path")
      .eq("id", documentId)
      .maybeSingle();

    if (fetchError) {
      if (fetchError.code === "22P02") {
        throw new StoreError("Document not found.", 404);
      }
      throw new StoreError(`Failed to fetch document: ${fetchError.message}`, 500);
    }
    if (!existingData) {
      throw new StoreError("Document not found.", 404);
    }

    const existing = existingData as {
      id: string;
      owner_id: string;
      source_file_path: string | null;
    };
    const role = resolveDocumentAccess(actorUserId, existing.owner_id, []);
    if (!canDeleteDocument(role)) {
      throw new StoreError("Only the document owner can delete this document.", 403);
    }

    const { error: deleteError } = await this.supabase
      .from("documents")
      .delete()
      .eq("id", existing.id);

    if (deleteError) {
      throw new StoreError(`Failed to delete document: ${deleteError.message}`, 500);
    }

    if (existing.source_file_path) {
      await this.supabase.storage
        .from(UPLOAD_BUCKET)
        .remove([existing.source_file_path]);
    }
  }

  async shareDocument(input: ShareDocumentInput): Promise<DocumentShareView> {
    const { data: docData, error: docError } = await this.supabase
      .from("documents")
      .select("id, owner_id")
      .eq("id", input.documentId)
      .maybeSingle();

    if (docError) {
      if (docError.code === "22P02") {
        throw new StoreError("Document not found.", 404);
      }
      throw new StoreError(`Failed to query document: ${docError.message}`, 500);
    }
    if (!docData) {
      throw new StoreError("Document not found.", 404);
    }

    const role = resolveDocumentAccess(input.actorUserId, docData.owner_id as string, []);
    if (!canManageSharing(role)) {
      throw new StoreError("Only the document owner can manage sharing.", 403);
    }

    const permCheck = validateSharePermission(input.permission);
    if (!permCheck.ok) {
      throw new StoreError(permCheck.error, 400);
    }

    const targetTrimmed = input.targetEmailOrUserId.trim();
    if (!targetTrimmed) {
      throw new StoreError("Select a user or enter a collaborator email address.", 400);
    }

    const targetUser =
      (await this.getUserByEmail(targetTrimmed)) ??
      (targetTrimmed.includes("@") ? null : await this.getUserById(targetTrimmed));
    if (!targetUser) {
      throw new StoreError(
        `No user account found for "${targetTrimmed}". Choose one of the seeded accounts.`,
        404
      );
    }

    if (targetUser.id === docData.owner_id) {
      throw new StoreError("You already own this document.", 400);
    }

    const { data: upserted, error: upsertError } = await this.supabase
      .from("document_shares")
      .upsert(
        {
          document_id: input.documentId,
          shared_with_user_id: targetUser.id,
          permission: permCheck.value,
        },
        { onConflict: "document_id,shared_with_user_id" }
      )
      .select("id, document_id, shared_with_user_id, permission, created_at")
      .single();

    if (upsertError || !upserted) {
      throw new StoreError(
        `Failed to share document: ${upsertError?.message ?? "Unknown error"}`,
        500
      );
    }

    const row = upserted as DbShareRow;
    return {
      id: row.id,
      documentId: row.document_id,
      permission: row.permission,
      createdAt: row.created_at,
      user: toPublicUser(targetUser),
    };
  }

  async revokeShare(input: RevokeShareInput): Promise<void> {
    const { data: docData, error: docError } = await this.supabase
      .from("documents")
      .select("id, owner_id")
      .eq("id", input.documentId)
      .maybeSingle();

    if (docError) {
      if (docError.code === "22P02") {
        throw new StoreError("Document not found.", 404);
      }
      throw new StoreError(`Failed to query document: ${docError.message}`, 500);
    }
    if (!docData) {
      throw new StoreError("Document not found.", 404);
    }

    const role = resolveDocumentAccess(input.actorUserId, docData.owner_id as string, []);
    if (!canManageSharing(role)) {
      throw new StoreError("Only the document owner can revoke access.", 403);
    }

    const { data: deleted, error: deleteError } = await this.supabase
      .from("document_shares")
      .delete()
      .eq("document_id", input.documentId)
      .eq("shared_with_user_id", input.targetUserId)
      .select("id");

    if (deleteError) {
      throw new StoreError(`Failed to revoke share: ${deleteError.message}`, 500);
    }
    if (!deleted || deleted.length === 0) {
      throw new StoreError("Share record not found.", 404);
    }

    await this.supabase
      .from("document_presence")
      .delete()
      .eq("document_id", input.documentId)
      .eq("user_id", input.targetUserId);
  }

  async listComments(
    documentId: string,
    actorUserId: string
  ): Promise<DocumentCommentView[]> {
    const { role, usersMap } = await this.fetchDocAndAccess(documentId, actorUserId);
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    const { data, error } = await this.supabase
      .from("document_comments")
      .select(
        "id, document_id, author_id, body, quoted_text, resolved, created_at, updated_at"
      )
      .eq("document_id", documentId)
      .order("created_at", { ascending: true });

    if (error) {
      throw new StoreError(`Failed to load comments: ${error.message}`, 500);
    }

    return ((data ?? []) as DbCommentRow[]).map((row) =>
      this.mapCommentRow(row, usersMap)
    );
  }

  async createComment(input: CreateCommentInput): Promise<DocumentCommentView> {
    const { docRow, role, usersMap } = await this.fetchDocAndAccess(
      input.documentId,
      input.actorUserId
    );
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }
    if (!canEditDocument(role)) {
      throw new StoreError(
        "View-only collaborators cannot post new comments.",
        403
      );
    }

    const bodyCheck = validateCommentBody(input.body);
    if (!bodyCheck.ok) {
      throw new StoreError(bodyCheck.error, 400);
    }
    const quoteCheck = validateCommentQuote(input.quotedText);
    if (!quoteCheck.ok) {
      throw new StoreError(quoteCheck.error, 400);
    }

    const now = new Date().toISOString();
    const { data, error } = await this.supabase
      .from("document_comments")
      .insert({
        document_id: docRow.id,
        author_id: input.actorUserId,
        body: bodyCheck.value,
        quoted_text: quoteCheck.value,
        resolved: false,
        created_at: now,
        updated_at: now,
      })
      .select(
        "id, document_id, author_id, body, quoted_text, resolved, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      throw new StoreError(
        `Failed to save comment: ${error?.message ?? "Unknown error"}`,
        500
      );
    }

    return this.mapCommentRow(data as DbCommentRow, usersMap);
  }

  async updateComment(input: UpdateCommentInput): Promise<DocumentCommentView> {
    const { role, usersMap } = await this.fetchDocAndAccess(
      input.documentId,
      input.actorUserId
    );
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }
    if (!canEditDocument(role)) {
      throw new StoreError(
        "View-only collaborators cannot modify comments.",
        403
      );
    }

    const { data: existingData, error: findErr } = await this.supabase
      .from("document_comments")
      .select(
        "id, document_id, author_id, body, quoted_text, resolved, created_at, updated_at"
      )
      .eq("id", input.commentId)
      .eq("document_id", input.documentId)
      .maybeSingle();

    if (findErr) {
      if (findErr.code === "22P02") {
        throw new StoreError("Comment not found.", 404);
      }
      throw new StoreError(`Failed to load comment: ${findErr.message}`, 500);
    }
    if (!existingData) {
      throw new StoreError("Comment not found.", 404);
    }

    const existing = existingData as DbCommentRow;
    if (input.resolved === undefined && input.body === undefined) {
      throw new StoreError("Provide a resolved state or comment body update.", 400);
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (input.body !== undefined) {
      if (existing.author_id !== input.actorUserId) {
        throw new StoreError("Only the comment author can edit its text.", 403);
      }
      const bodyCheck = validateCommentBody(input.body);
      if (!bodyCheck.ok) {
        throw new StoreError(bodyCheck.error, 400);
      }
      patch.body = bodyCheck.value;
    }

    if (input.resolved !== undefined) {
      if (typeof input.resolved !== "boolean") {
        throw new StoreError("resolved must be a boolean.", 400);
      }
      patch.resolved = input.resolved;
    }

    const { data: updatedData, error: updateErr } = await this.supabase
      .from("document_comments")
      .update(patch)
      .eq("id", existing.id)
      .select(
        "id, document_id, author_id, body, quoted_text, resolved, created_at, updated_at"
      )
      .single();

    if (updateErr || !updatedData) {
      throw new StoreError(
        `Failed to update comment: ${updateErr?.message ?? "Unknown error"}`,
        500
      );
    }

    return this.mapCommentRow(updatedData as DbCommentRow, usersMap);
  }

  async deleteComment(input: DeleteCommentInput): Promise<void> {
    const { role } = await this.fetchDocAndAccess(
      input.documentId,
      input.actorUserId
    );
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    const { data: existingData, error: findErr } = await this.supabase
      .from("document_comments")
      .select("id, author_id")
      .eq("id", input.commentId)
      .eq("document_id", input.documentId)
      .maybeSingle();

    if (findErr) {
      if (findErr.code === "22P02") {
        throw new StoreError("Comment not found.", 404);
      }
      throw new StoreError(`Failed to load comment: ${findErr.message}`, 500);
    }
    if (!existingData) {
      throw new StoreError("Comment not found.", 404);
    }

    const existing = existingData as { id: string; author_id: string };
    if (existing.author_id !== input.actorUserId && role !== "owner") {
      throw new StoreError(
        "Only the comment author or document owner can delete this comment.",
        403
      );
    }

    const { error: delErr } = await this.supabase
      .from("document_comments")
      .delete()
      .eq("id", existing.id);

    if (delErr) {
      throw new StoreError(`Failed to delete comment: ${delErr.message}`, 500);
    }
  }

  async listVersions(
    documentId: string,
    actorUserId: string
  ): Promise<DocumentVersionDetail[]> {
    const { docRow, role, usersMap } = await this.fetchDocAndAccess(
      documentId,
      actorUserId
    );
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    const { data, error } = await this.supabase
      .from("document_versions")
      .select(
        "id, document_id, author_id, title, content, snippet, word_count, reason, created_at"
      )
      .eq("document_id", docRow.id)
      .order("created_at", { ascending: false })
      .limit(MAX_VERSIONS_PER_DOC);

    if (error) {
      throw new StoreError(`Failed to load version history: ${error.message}`, 500);
    }

    let rows = (data ?? []) as DbVersionRow[];
    if (rows.length === 0) {
      const initial = await this.recordVersionRow({
        docRow,
        authorId: docRow.owner_id,
        reason: docRow.source_file_name ? "Imported from file" : "Initial version",
        coalesceAutosave: false,
        timestampIso: docRow.updated_at,
      });
      rows = [initial];
    }

    return rows.map((r) => this.mapVersionRow(r, usersMap));
  }

  async createVersionCheckpoint(
    input: CreateVersionCheckpointInput
  ): Promise<DocumentVersionDetail> {
    const { docRow, role, usersMap } = await this.fetchDocAndAccess(
      input.documentId,
      input.actorUserId
    );
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }
    if (!canEditDocument(role)) {
      throw new StoreError(
        "View-only collaborators cannot create version checkpoints.",
        403
      );
    }

    const reasonCheck = validateCheckpointReason(input.reason ?? "Manual checkpoint");
    if (!reasonCheck.ok) {
      throw new StoreError(reasonCheck.error, 400);
    }

    const created = await this.recordVersionRow({
      docRow,
      authorId: input.actorUserId,
      reason: reasonCheck.value,
      coalesceAutosave: false,
    });
    return this.mapVersionRow(created, usersMap);
  }

  async restoreDocumentVersion(input: RestoreVersionInput): Promise<{
    document: DocumentDetail;
    versions: DocumentVersionDetail[];
  }> {
    const { docRow, shareRows, role, usersMap } = await this.fetchDocAndAccess(
      input.documentId,
      input.actorUserId
    );
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }
    if (!canEditDocument(role)) {
      throw new StoreError(
        "View-only collaborators cannot restore previous versions.",
        403
      );
    }

    const { data: targetData, error: targetErr } = await this.supabase
      .from("document_versions")
      .select(
        "id, document_id, author_id, title, content, snippet, word_count, reason, created_at"
      )
      .eq("id", input.versionId)
      .eq("document_id", docRow.id)
      .maybeSingle();

    if (targetErr) {
      if (targetErr.code === "22P02") {
        throw new StoreError("Version checkpoint not found.", 404);
      }
      throw new StoreError(
        `Failed to fetch version checkpoint: ${targetErr.message}`,
        500
      );
    }
    if (!targetData) {
      throw new StoreError("Version checkpoint not found.", 404);
    }

    const target = targetData as DbVersionRow;
    const targetContentCheck = validateTipTapContent(target.content);
    const restoredContent = targetContentCheck.ok
      ? targetContentCheck.value
      : createEmptyTipTapDoc();

    const currentContentCheck = validateTipTapContent(docRow.content);
    const currentContent = currentContentCheck.ok
      ? currentContentCheck.value
      : createEmptyTipTapDoc();

    // Save safety snapshot of pre-restore state if it differs from latest
    await this.recordVersionRow({
      docRow: { ...docRow, content: currentContent },
      authorId: input.actorUserId,
      reason: "Before restore",
      coalesceAutosave: true,
    });

    const restoredAt = new Date(Date.now() + 1).toISOString();
    const { data: updatedDocData, error: updateErr } = await this.supabase
      .from("documents")
      .update({
        title: target.title,
        content: restoredContent,
        updated_at: restoredAt,
      })
      .eq("id", docRow.id)
      .select(
        "id, title, content, owner_id, source_file_name, source_file_path, created_at, updated_at"
      )
      .single();

    if (updateErr || !updatedDocData) {
      throw new StoreError(
        `Failed to restore document version: ${updateErr?.message ?? "Unknown error"}`,
        500
      );
    }

    const updatedDoc = updatedDocData as DbDocumentRow;
    await this.recordVersionRow({
      docRow: updatedDoc,
      authorId: input.actorUserId,
      reason: "Restored version",
      coalesceAutosave: false,
      timestampIso: restoredAt,
    });

    const versions = await this.listVersions(docRow.id, input.actorUserId);
    return {
      document: this.assembleDetail(
        updatedDoc,
        input.actorUserId,
        shareRows,
        usersMap
      ),
      versions,
    };
  }

  private assembleCollaboratorPresence(
    rows: DbPresenceRow[],
    docRow: DbDocumentRow,
    grants: ShareGrant[],
    usersMap: Map<string, PublicUser>
  ): DocumentCollaboratorPresence[] {
    const grouped = new Map<
      string,
      {
        status: PresenceStatus;
        lastSeenAt: string;
        tabCount: number;
        sessions: CollaboratorSessionPresence[];
      }
    >();

    for (const row of rows) {
      const sessionView: CollaboratorSessionPresence = {
        tabId: row.tab_id,
        status: row.status,
        deviceLabel: row.device_label ?? "Web",
        cursorAnchor: row.cursor_anchor ?? null,
        cursorHead: row.cursor_head ?? null,
        pointerX: row.pointer_x ?? null,
        pointerY: row.pointer_y ?? null,
        lastSeenAt: row.last_seen_at,
      };

      const prev = grouped.get(row.user_id);
      if (!prev) {
        grouped.set(row.user_id, {
          status: row.status,
          lastSeenAt: row.last_seen_at,
          tabCount: 1,
          sessions: [sessionView],
        });
      } else {
        prev.tabCount += 1;
        prev.sessions.push(sessionView);
        if (row.status === "editing") {
          prev.status = "editing";
        }
        if (
          new Date(row.last_seen_at).getTime() > new Date(prev.lastSeenAt).getTime()
        ) {
          prev.lastSeenAt = row.last_seen_at;
        }
      }
    }

    const result: DocumentCollaboratorPresence[] = [];
    for (const [userId, agg] of grouped.entries()) {
      const user = usersMap.get(userId);
      if (!user) continue;
      const role = resolveDocumentAccess(userId, docRow.owner_id, grants);
      if (!canReadDocument(role) || role === "none") continue;
      const canEdit = canEditDocument(role);
      const clampedStatus: PresenceStatus = canEdit ? agg.status : "viewing";
      const clampedSessions = agg.sessions
        .map((s) => ({
          ...s,
          status: (canEdit ? s.status : "viewing") as PresenceStatus,
        }))
        .sort((a, b) => a.tabId.localeCompare(b.tabId));

      result.push({
        user,
        status: clampedStatus,
        accessRole: role,
        lastSeenAt: agg.lastSeenAt,
        tabCount: agg.tabCount,
        sessions: clampedSessions,
      });
    }

    return result.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "editing" ? -1 : 1;
      }
      return a.user.name.localeCompare(b.user.name);
    });
  }

  async listPresence(
    documentId: string,
    actorUserId: string
  ): Promise<DocumentCollaboratorPresence[]> {
    const { docRow, grants, role, usersMap } = await this.fetchDocAndAccess(
      documentId,
      actorUserId
    );
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    const cutoffIso = new Date(Date.now() - PRESENCE_TTL_MS).toISOString();
    const { data, error } = await this.supabase
      .from("document_presence")
      .select(
        "document_id, user_id, tab_id, status, device_label, cursor_anchor, cursor_head, pointer_x, pointer_y, last_seen_at"
      )
      .eq("document_id", docRow.id)
      .gte("last_seen_at", cutoffIso);

    if (error) {
      throw new StoreError(`Failed to load presence: ${error.message}`, 500);
    }

    return this.assembleCollaboratorPresence(
      (data ?? []) as DbPresenceRow[],
      docRow,
      grants,
      usersMap
    );
  }

  async upsertPresence(
    input: UpsertPresenceInput
  ): Promise<DocumentCollaboratorPresence[]> {
    const { docRow, grants, role, usersMap } = await this.fetchDocAndAccess(
      input.documentId,
      input.actorUserId
    );
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    const validated = validatePresenceInput({
      tabId: input.tabId,
      status: input.status,
      deviceLabel: input.deviceLabel,
      cursorAnchor: input.cursorAnchor,
      cursorHead: input.cursorHead,
      pointerX: input.pointerX,
      pointerY: input.pointerY,
    });
    if (!validated.ok) {
      throw new StoreError(validated.error, 400);
    }

    const effectiveStatus: PresenceStatus = canEditDocument(role)
      ? validated.value.status
      : "viewing";
    const nowIso = new Date().toISOString();
    const cutoffIso = new Date(Date.now() - PRESENCE_TTL_MS).toISOString();

    const upsertRow: Record<string, unknown> = {
      document_id: docRow.id,
      user_id: input.actorUserId,
      tab_id: validated.value.tabId,
      status: effectiveStatus,
      device_label: validated.value.deviceLabel,
      last_seen_at: nowIso,
    };
    if (input.cursorAnchor !== undefined) {
      upsertRow.cursor_anchor = validated.value.cursorAnchor;
    }
    if (input.cursorHead !== undefined) {
      upsertRow.cursor_head = validated.value.cursorHead;
    }
    if (input.pointerX !== undefined) {
      upsertRow.pointer_x = validated.value.pointerX;
    }
    if (input.pointerY !== undefined) {
      upsertRow.pointer_y = validated.value.pointerY;
    }

    const { error: upsertErr } = await this.supabase
      .from("document_presence")
      .upsert(upsertRow, { onConflict: "document_id,user_id,tab_id" });

    if (upsertErr) {
      throw new StoreError(`Failed to update presence: ${upsertErr.message}`, 500);
    }

    await this.supabase
      .from("document_presence")
      .delete()
      .eq("document_id", docRow.id)
      .lt("last_seen_at", cutoffIso);

    const { data, error } = await this.supabase
      .from("document_presence")
      .select(
        "document_id, user_id, tab_id, status, device_label, cursor_anchor, cursor_head, pointer_x, pointer_y, last_seen_at"
      )
      .eq("document_id", docRow.id)
      .gte("last_seen_at", cutoffIso);

    if (error) {
      throw new StoreError(`Failed to load presence: ${error.message}`, 500);
    }

    return this.assembleCollaboratorPresence(
      (data ?? []) as DbPresenceRow[],
      docRow,
      grants,
      usersMap
    );
  }

  async removePresence(input: RemovePresenceInput): Promise<void> {
    const tabTrimmed = input.tabId?.trim();
    if (!tabTrimmed) return;
    await this.supabase
      .from("document_presence")
      .delete()
      .eq("document_id", input.documentId)
      .eq("user_id", input.actorUserId)
      .eq("tab_id", tabTrimmed);
  }

  async uploadRawFile(params: {
    ownerId: string;
    fileName: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<string> {
    const safeName = sanitizeStorageSegment(params.fileName);
    const storagePath = `${params.ownerId}/${Date.now()}-${safeName}`;

    const { error } = await this.supabase.storage
      .from(UPLOAD_BUCKET)
      .upload(storagePath, params.bytes, {
        contentType: params.contentType || "text/plain",
        upsert: false,
      });

    if (error) {
      throw new StoreError(`Failed to store uploaded file: ${error.message}`, 500);
    }

    return storagePath;
  }
}
