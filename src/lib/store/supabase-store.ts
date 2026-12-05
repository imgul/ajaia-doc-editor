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
  createEmptyTipTapDoc,
  extractPlainTextSnippet,
} from "../markdown-to-tiptap";
import type {
  DocumentDetail,
  DocumentShareView,
  DocumentSummary,
  PublicUser,
  SharePermission,
  TipTapDoc,
  UserRecord,
} from "../types";
import {
  sanitizeStorageSegment,
  validateDocumentTitle,
  validateSharePermission,
  validateTipTapContent,
} from "../validation";
import {
  type CreateDocumentInput,
  type DocumentStore,
  type RevokeShareInput,
  type ShareDocumentInput,
  StoreError,
  type UpdateDocumentInput,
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

    return this.assembleDetail(docRes.data as DbDocumentRow, userId, shareRows, usersMap);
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

    return this.assembleDetail(data as DbDocumentRow, owner.id, [], usersMap);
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

    const [docRes, shareRows, usersMap] = await Promise.all([
      this.supabase
        .from("documents")
        .select(
          "id, title, content, owner_id, source_file_name, source_file_path, created_at, updated_at"
        )
        .eq("id", input.documentId)
        .maybeSingle(),
      this.fetchSharesForDocuments([input.documentId]).catch(() => [] as DbShareRow[]),
      this.fetchUsersMap(),
    ]);

    if (docRes.error) {
      if (docRes.error.code === "22P02") {
        throw new StoreError("Document not found.", 404);
      }
      throw new StoreError(`Failed to load document: ${docRes.error.message}`, 500);
    }
    if (!docRes.data) {
      throw new StoreError("Document not found.", 404);
    }

    const existing = docRes.data as DbDocumentRow;
    const role = resolveDocumentAccess(
      input.actorUserId,
      existing.owner_id,
      shareRows.map((s) => ({
        sharedWithUserId: s.shared_with_user_id,
        permission: s.permission,
      }))
    );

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

    return this.assembleDetail(
      updatedData as DbDocumentRow,
      input.actorUserId,
      shareRows,
      usersMap
    );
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
