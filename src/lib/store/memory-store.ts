import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  canDeleteDocument,
  canEditDocument,
  canManageSharing,
  canReadDocument,
  resolveDocumentAccess,
} from "../access";
import { toPublicUser } from "../auth";
import {
  countWordsAndChars,
  createEmptyTipTapDoc,
  extractPlainTextSnippet,
} from "../markdown-to-tiptap";
import {
  SEEDED_COMMENTS,
  SEEDED_DOCUMENTS,
  SEEDED_SHARES,
  SEEDED_USERS,
  SEEDED_VERSIONS,
  type SeedCommentRecord,
  type SeedDocumentRecord,
  type SeedShareRecord,
  type SeedVersionRecord,
} from "../seed-data";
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

export const PRESENCE_TTL_MS = 35_000;
export const AUTOSAVE_COALESCE_MS = 180_000;
export const MAX_VERSIONS_PER_DOC = 50;

interface PresenceEntry {
  documentId: string;
  userId: string;
  tabId: string;
  status: PresenceStatus;
  deviceLabel?: string;
  cursorAnchor?: number | null;
  cursorHead?: number | null;
  pointerX?: number | null;
  pointerY?: number | null;
  lastSeenAt: string;
}

interface PersistedState {
  users: UserRecord[];
  documents: SeedDocumentRecord[];
  shares: SeedShareRecord[];
  comments: SeedCommentRecord[];
  versions: SeedVersionRecord[];
  presence: PresenceEntry[];
}

function normalizePersistedState(raw?: Partial<PersistedState>): PersistedState {
  if (!raw) {
    return {
      users: structuredClone(SEEDED_USERS),
      documents: structuredClone(SEEDED_DOCUMENTS),
      shares: structuredClone(SEEDED_SHARES),
      comments: structuredClone(SEEDED_COMMENTS),
      versions: structuredClone(SEEDED_VERSIONS),
      presence: [],
    };
  }

  const documents = raw.documents ?? structuredClone(SEEDED_DOCUMENTS);
  const docIdSet = new Set(documents.map((d) => d.id));

  const versions = raw.versions
    ? structuredClone(raw.versions)
    : structuredClone(SEEDED_VERSIONS).filter((v) => docIdSet.has(v.documentId));

  // Ensure every existing document has at least one initial version entry
  for (const doc of documents) {
    if (!versions.some((v) => v.documentId === doc.id)) {
      versions.push({
        id: crypto.randomUUID(),
        documentId: doc.id,
        authorId: doc.ownerId,
        title: doc.title,
        content: structuredClone(doc.content),
        snippet: extractPlainTextSnippet(doc.content),
        wordCount: countWordsAndChars(doc.content).words,
        reason: doc.sourceFileName ? "Imported from file" : "Initial version",
        createdAt: doc.createdAt,
      });
    }
  }

  const comments = raw.comments
    ? structuredClone(raw.comments)
    : structuredClone(SEEDED_COMMENTS).filter((c) => docIdSet.has(c.documentId));

  return {
    users: raw.users ?? structuredClone(SEEDED_USERS),
    documents,
    shares: raw.shares ?? structuredClone(SEEDED_SHARES),
    comments,
    versions,
    presence: raw.presence ?? [],
  };
}

export function sameDocSnapshot(
  aTitle: string,
  aContent: TipTapDoc,
  bTitle: string,
  bContent: TipTapDoc
): boolean {
  return aTitle === bTitle && JSON.stringify(aContent) === JSON.stringify(bContent);
}

export class InMemoryDocumentStore implements DocumentStore {
  public readonly backendName: "memory" | "local-file";
  protected state: PersistedState;

  constructor(
    initialState?: Partial<PersistedState>,
    backendName: "memory" | "local-file" = "memory"
  ) {
    this.backendName = backendName;
    this.state = normalizePersistedState(initialState);
  }

  protected persist(): void {
    // Overridden by LocalFileDocumentStore
  }

  async listPublicUsers(): Promise<PublicUser[]> {
    return this.state.users.map(toPublicUser);
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    const found = this.state.users.find((u) => u.id === userId);
    return found ? structuredClone(found) : null;
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    const found = this.state.users.find((u) => u.email.toLowerCase() === normalized);
    return found ? structuredClone(found) : null;
  }

  private getDocAndRole(documentId: string, actorUserId: string) {
    const doc = this.state.documents.find((d) => d.id === documentId);
    if (!doc) {
      throw new StoreError("Document not found.", 404);
    }
    const docShares = this.state.shares.filter((s) => s.documentId === doc.id);
    const role = resolveDocumentAccess(actorUserId, doc.ownerId, docShares);
    return { doc, docShares, role };
  }

  private buildSharesForDoc(documentId: string): DocumentShareView[] {
    return this.state.shares
      .filter((s) => s.documentId === documentId)
      .map((s) => {
        const user = this.state.users.find((u) => u.id === s.sharedWithUserId);
        if (!user) return null;
        return {
          id: s.id,
          documentId: s.documentId,
          permission: s.permission,
          createdAt: s.createdAt,
          user: toPublicUser(user),
        };
      })
      .filter((item): item is DocumentShareView => item !== null)
      .sort((a, b) => a.user.name.localeCompare(b.user.name));
  }

  private toCommentView(record: SeedCommentRecord): DocumentCommentView {
    const author = this.state.users.find((u) => u.id === record.authorId);
    if (!author) {
      throw new StoreError("Comment author record is missing.", 500);
    }
    return {
      id: record.id,
      documentId: record.documentId,
      body: record.body,
      quotedText: record.quotedText,
      resolved: record.resolved,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      author: toPublicUser(author),
    };
  }

  private toVersionDetail(record: SeedVersionRecord): DocumentVersionDetail {
    const author = this.state.users.find((u) => u.id === record.authorId);
    if (!author) {
      throw new StoreError("Version author record is missing.", 500);
    }
    return {
      id: record.id,
      documentId: record.documentId,
      title: record.title,
      snippet: record.snippet,
      wordCount: record.wordCount,
      reason: record.reason,
      createdAt: record.createdAt,
      author: toPublicUser(author),
      content: structuredClone(record.content),
    };
  }

  private getSortedDocVersions(documentId: string): SeedVersionRecord[] {
    return this.state.versions
      .filter((v) => v.documentId === documentId)
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }

  private recordVersionInternal(params: {
    doc: SeedDocumentRecord;
    authorId: string;
    reason: string;
    coalesceAutosave: boolean;
    timestampIso?: string;
  }): SeedVersionRecord {
    const nowIso = params.timestampIso ?? new Date().toISOString();
    const sorted = this.getSortedDocVersions(params.doc.id);
    const latest = sorted[0];
    const monotonicIso =
      latest &&
      new Date(nowIso).getTime() <= new Date(latest.createdAt).getTime()
        ? new Date(new Date(latest.createdAt).getTime() + 1).toISOString()
        : nowIso;
    const snippet = extractPlainTextSnippet(params.doc.content);
    const wordCount = countWordsAndChars(params.doc.content).words;

    if (latest) {
      const identical = sameDocSnapshot(
        latest.title,
        latest.content,
        params.doc.title,
        params.doc.content
      );

      if (identical && params.coalesceAutosave) {
        return latest;
      }

      if (
        identical &&
        latest.reason === params.reason &&
        latest.authorId === params.authorId &&
        Math.abs(new Date(nowIso).getTime() - new Date(latest.createdAt).getTime()) < 5_000
      ) {
        return latest;
      }

      if (
        params.coalesceAutosave &&
        latest.reason === "Autosave checkpoint" &&
        params.reason === "Autosave checkpoint" &&
        latest.authorId === params.authorId &&
        new Date(monotonicIso).getTime() - new Date(latest.createdAt).getTime() <
          AUTOSAVE_COALESCE_MS
      ) {
        latest.title = params.doc.title;
        latest.content = structuredClone(params.doc.content);
        latest.snippet = snippet;
        latest.wordCount = wordCount;
        latest.createdAt = monotonicIso;
        return latest;
      }
    }

    const created: SeedVersionRecord = {
      id: crypto.randomUUID(),
      documentId: params.doc.id,
      authorId: params.authorId,
      title: params.doc.title,
      content: structuredClone(params.doc.content),
      snippet,
      wordCount,
      reason: params.reason,
      createdAt: monotonicIso,
    };

    this.state.versions.push(created);

    // Cap per-document versions to MAX_VERSIONS_PER_DOC (keep newest)
    const afterSorted = this.getSortedDocVersions(params.doc.id);
    if (afterSorted.length > MAX_VERSIONS_PER_DOC) {
      const dropIds = new Set(
        afterSorted.slice(MAX_VERSIONS_PER_DOC).map((v) => v.id)
      );
      this.state.versions = this.state.versions.filter((v) => !dropIds.has(v.id));
    }

    return created;
  }

  private toDocumentDetail(doc: SeedDocumentRecord, viewerUserId: string): DocumentDetail {
    const owner = this.state.users.find((u) => u.id === doc.ownerId);
    if (!owner) {
      throw new StoreError("Document owner record is missing.", 500);
    }

    const docShares = this.state.shares.filter((s) => s.documentId === doc.id);
    const accessRole = resolveDocumentAccess(viewerUserId, doc.ownerId, docShares);
    if (!canReadDocument(accessRole) || accessRole === "none") {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    return {
      id: doc.id,
      title: doc.title,
      snippet: extractPlainTextSnippet(doc.content),
      content: structuredClone(doc.content),
      owner: toPublicUser(owner),
      accessRole,
      isOwner: accessRole === "owner",
      sourceFileName: doc.sourceFileName,
      sourceFilePath: doc.sourceFilePath,
      shares: this.buildSharesForDoc(doc.id),
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  async listDocumentsForUser(userId: string): Promise<DocumentSummary[]> {
    const summaries: DocumentSummary[] = [];

    for (const doc of this.state.documents) {
      const docShares = this.state.shares.filter((s) => s.documentId === doc.id);
      const role = resolveDocumentAccess(userId, doc.ownerId, docShares);
      if (!canReadDocument(role) || role === "none") continue;

      const detail = this.toDocumentDetail(doc, userId);
      const { content: _content, sourceFilePath: _path, ...summary } = detail;
      summaries.push(summary);
    }

    return summaries.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  async getDocumentForUser(documentId: string, userId: string): Promise<DocumentDetail> {
    const doc = this.state.documents.find((d) => d.id === documentId);
    if (!doc) {
      throw new StoreError("Document not found.", 404);
    }
    return this.toDocumentDetail(doc, userId);
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentDetail> {
    const owner = await this.getUserById(input.ownerId);
    if (!owner) {
      throw new StoreError("Authenticated owner account was not found.", 401);
    }

    const rawTitle = input.title ?? "Untitled Document";
    const titleCheck = validateDocumentTitle(rawTitle);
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

    const now = new Date().toISOString();
    const record: SeedDocumentRecord = {
      id: crypto.randomUUID(),
      title: titleCheck.value,
      content: structuredClone(content),
      ownerId: owner.id,
      sourceFileName: input.sourceFileName ?? null,
      sourceFilePath: input.sourceFilePath ?? null,
      createdAt: now,
      updatedAt: now,
    };

    this.state.documents.unshift(record);
    this.recordVersionInternal({
      doc: record,
      authorId: owner.id,
      reason: input.sourceFileName ? "Imported from file" : "Initial version",
      coalesceAutosave: false,
      timestampIso: now,
    });
    this.persist();
    return this.toDocumentDetail(record, owner.id);
  }

  async updateDocument(input: UpdateDocumentInput): Promise<DocumentDetail> {
    const { doc, role } = this.getDocAndRole(input.documentId, input.actorUserId);
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }
    if (!canEditDocument(role)) {
      throw new StoreError(
        "You have view-only access to this document and cannot save changes.",
        403
      );
    }

    if (input.title === undefined && input.content === undefined) {
      throw new StoreError("Provide a title or content update.", 400);
    }

    if (input.title !== undefined) {
      const titleCheck = validateDocumentTitle(input.title);
      if (!titleCheck.ok) {
        throw new StoreError(titleCheck.error, 400);
      }
      doc.title = titleCheck.value;
    }

    if (input.content !== undefined) {
      const contentCheck = validateTipTapContent(input.content);
      if (!contentCheck.ok) {
        throw new StoreError(contentCheck.error, 400);
      }
      doc.content = structuredClone(contentCheck.value);
    }

    const now = new Date().toISOString();
    doc.updatedAt = now;

    const explicitReason = input.checkpointReason?.trim();
    const reasonCheck = validateCheckpointReason(
      explicitReason || "Autosave checkpoint"
    );
    const reason = reasonCheck.ok ? reasonCheck.value : "Autosave checkpoint";

    this.recordVersionInternal({
      doc,
      authorId: input.actorUserId,
      reason,
      coalesceAutosave: !explicitReason || reason === "Autosave checkpoint",
      timestampIso: now,
    });

    this.persist();
    return this.toDocumentDetail(doc, input.actorUserId);
  }

  async deleteDocument(documentId: string, actorUserId: string): Promise<void> {
    const idx = this.state.documents.findIndex((d) => d.id === documentId);
    if (idx === -1) {
      throw new StoreError("Document not found.", 404);
    }

    const doc = this.state.documents[idx];
    const docShares = this.state.shares.filter((s) => s.documentId === doc.id);
    const role = resolveDocumentAccess(actorUserId, doc.ownerId, docShares);
    if (!canDeleteDocument(role)) {
      throw new StoreError("Only the document owner can delete this document.", 403);
    }

    this.state.documents.splice(idx, 1);
    this.state.shares = this.state.shares.filter((s) => s.documentId !== documentId);
    this.state.comments = this.state.comments.filter((c) => c.documentId !== documentId);
    this.state.versions = this.state.versions.filter((v) => v.documentId !== documentId);
    this.state.presence = this.state.presence.filter((p) => p.documentId !== documentId);
    this.persist();
  }

  async shareDocument(input: ShareDocumentInput): Promise<DocumentShareView> {
    const { doc, role } = this.getDocAndRole(input.documentId, input.actorUserId);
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
      (await this.getUserById(targetTrimmed));
    if (!targetUser) {
      throw new StoreError(
        `No user account found for "${targetTrimmed}". Choose one of the seeded accounts.`,
        404
      );
    }

    if (targetUser.id === doc.ownerId) {
      throw new StoreError("You already own this document.", 400);
    }

    const existing = this.state.shares.find(
      (s) => s.documentId === doc.id && s.sharedWithUserId === targetUser.id
    );

    if (existing) {
      existing.permission = permCheck.value;
      this.persist();
      return {
        id: existing.id,
        documentId: existing.documentId,
        permission: existing.permission,
        createdAt: existing.createdAt,
        user: toPublicUser(targetUser),
      };
    }

    const created: SeedShareRecord = {
      id: crypto.randomUUID(),
      documentId: doc.id,
      sharedWithUserId: targetUser.id,
      permission: permCheck.value,
      createdAt: new Date().toISOString(),
    };
    this.state.shares.push(created);
    this.persist();

    return {
      id: created.id,
      documentId: created.documentId,
      permission: created.permission,
      createdAt: created.createdAt,
      user: toPublicUser(targetUser),
    };
  }

  async revokeShare(input: RevokeShareInput): Promise<void> {
    const { doc, role } = this.getDocAndRole(input.documentId, input.actorUserId);
    if (!canManageSharing(role)) {
      throw new StoreError("Only the document owner can revoke access.", 403);
    }

    const beforeCount = this.state.shares.length;
    this.state.shares = this.state.shares.filter(
      (s) => !(s.documentId === doc.id && s.sharedWithUserId === input.targetUserId)
    );
    if (this.state.shares.length === beforeCount) {
      throw new StoreError("Share record not found.", 404);
    }
    this.state.presence = this.state.presence.filter(
      (p) => !(p.documentId === doc.id && p.userId === input.targetUserId)
    );
    this.persist();
  }

  async listComments(
    documentId: string,
    actorUserId: string
  ): Promise<DocumentCommentView[]> {
    const { role } = this.getDocAndRole(documentId, actorUserId);
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    return this.state.comments
      .filter((c) => c.documentId === documentId)
      .sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      )
      .map((c) => this.toCommentView(c));
  }

  async createComment(input: CreateCommentInput): Promise<DocumentCommentView> {
    const { doc, role } = this.getDocAndRole(input.documentId, input.actorUserId);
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
    const record: SeedCommentRecord = {
      id: crypto.randomUUID(),
      documentId: doc.id,
      authorId: input.actorUserId,
      body: bodyCheck.value,
      quotedText: quoteCheck.value,
      resolved: false,
      createdAt: now,
      updatedAt: now,
    };

    this.state.comments.push(record);
    this.persist();
    return this.toCommentView(record);
  }

  async updateComment(input: UpdateCommentInput): Promise<DocumentCommentView> {
    const { role } = this.getDocAndRole(input.documentId, input.actorUserId);
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }
    if (!canEditDocument(role)) {
      throw new StoreError(
        "View-only collaborators cannot modify comments.",
        403
      );
    }

    const comment = this.state.comments.find(
      (c) => c.id === input.commentId && c.documentId === input.documentId
    );
    if (!comment) {
      throw new StoreError("Comment not found.", 404);
    }

    if (input.resolved === undefined && input.body === undefined) {
      throw new StoreError("Provide a resolved state or comment body update.", 400);
    }

    if (input.body !== undefined) {
      if (comment.authorId !== input.actorUserId) {
        throw new StoreError("Only the comment author can edit its text.", 403);
      }
      const bodyCheck = validateCommentBody(input.body);
      if (!bodyCheck.ok) {
        throw new StoreError(bodyCheck.error, 400);
      }
      comment.body = bodyCheck.value;
    }

    if (input.resolved !== undefined) {
      if (typeof input.resolved !== "boolean") {
        throw new StoreError("resolved must be a boolean.", 400);
      }
      comment.resolved = input.resolved;
    }

    comment.updatedAt = new Date().toISOString();
    this.persist();
    return this.toCommentView(comment);
  }

  async deleteComment(input: DeleteCommentInput): Promise<void> {
    const { role } = this.getDocAndRole(input.documentId, input.actorUserId);
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    const idx = this.state.comments.findIndex(
      (c) => c.id === input.commentId && c.documentId === input.documentId
    );
    if (idx === -1) {
      throw new StoreError("Comment not found.", 404);
    }

    const comment = this.state.comments[idx];
    if (comment.authorId !== input.actorUserId && role !== "owner") {
      throw new StoreError(
        "Only the comment author or document owner can delete this comment.",
        403
      );
    }

    this.state.comments.splice(idx, 1);
    this.persist();
  }

  async listVersions(
    documentId: string,
    actorUserId: string
  ): Promise<DocumentVersionDetail[]> {
    const { doc, role } = this.getDocAndRole(documentId, actorUserId);
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    let sorted = this.getSortedDocVersions(doc.id);
    if (sorted.length === 0) {
      const initial = this.recordVersionInternal({
        doc,
        authorId: doc.ownerId,
        reason: doc.sourceFileName ? "Imported from file" : "Initial version",
        coalesceAutosave: false,
        timestampIso: doc.updatedAt,
      });
      this.persist();
      sorted = [initial];
    }

    return sorted.map((v) => this.toVersionDetail(v));
  }

  async createVersionCheckpoint(
    input: CreateVersionCheckpointInput
  ): Promise<DocumentVersionDetail> {
    const { doc, role } = this.getDocAndRole(input.documentId, input.actorUserId);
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

    const created = this.recordVersionInternal({
      doc,
      authorId: input.actorUserId,
      reason: reasonCheck.value,
      coalesceAutosave: false,
    });
    this.persist();
    return this.toVersionDetail(created);
  }

  async restoreDocumentVersion(input: RestoreVersionInput): Promise<{
    document: DocumentDetail;
    versions: DocumentVersionDetail[];
  }> {
    const { doc, role } = this.getDocAndRole(input.documentId, input.actorUserId);
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }
    if (!canEditDocument(role)) {
      throw new StoreError(
        "View-only collaborators cannot restore previous versions.",
        403
      );
    }

    const target = this.state.versions.find(
      (v) => v.id === input.versionId && v.documentId === doc.id
    );
    if (!target) {
      throw new StoreError("Version checkpoint not found.", 404);
    }

    const latest = this.getSortedDocVersions(doc.id)[0];
    if (
      !latest ||
      !sameDocSnapshot(latest.title, latest.content, doc.title, doc.content)
    ) {
      this.recordVersionInternal({
        doc,
        authorId: input.actorUserId,
        reason: "Before restore",
        coalesceAutosave: false,
      });
    }

    const restoredAt = new Date(Date.now() + 1).toISOString();
    doc.title = target.title;
    doc.content = structuredClone(target.content);
    doc.updatedAt = restoredAt;

    this.recordVersionInternal({
      doc,
      authorId: input.actorUserId,
      reason: "Restored version",
      coalesceAutosave: false,
      timestampIso: restoredAt,
    });

    this.persist();
    return {
      document: this.toDocumentDetail(doc, input.actorUserId),
      versions: this.getSortedDocVersions(doc.id).map((v) =>
        this.toVersionDetail(v)
      ),
    };
  }

  private pruneExpiredPresence(): boolean {
    const cutoff = Date.now() - PRESENCE_TTL_MS;
    const before = this.state.presence.length;
    this.state.presence = this.state.presence.filter(
      (p) => new Date(p.lastSeenAt).getTime() >= cutoff
    );
    return this.state.presence.length !== before;
  }

  private buildCollaboratorPresence(
    doc: SeedDocumentRecord,
    docShares: SeedShareRecord[]
  ): DocumentCollaboratorPresence[] {
    const active = this.state.presence.filter((p) => p.documentId === doc.id);
    const grouped = new Map<
      string,
      {
        status: PresenceStatus;
        lastSeenAt: string;
        tabCount: number;
        sessions: CollaboratorSessionPresence[];
      }
    >();

    for (const entry of active) {
      const sessionView: CollaboratorSessionPresence = {
        tabId: entry.tabId,
        status: entry.status,
        deviceLabel: entry.deviceLabel ?? "Web",
        cursorAnchor: entry.cursorAnchor ?? null,
        cursorHead: entry.cursorHead ?? null,
        pointerX: entry.pointerX ?? null,
        pointerY: entry.pointerY ?? null,
        lastSeenAt: entry.lastSeenAt,
      };

      const prev = grouped.get(entry.userId);
      if (!prev) {
        grouped.set(entry.userId, {
          status: entry.status,
          lastSeenAt: entry.lastSeenAt,
          tabCount: 1,
          sessions: [sessionView],
        });
      } else {
        prev.tabCount += 1;
        prev.sessions.push(sessionView);
        if (entry.status === "editing") {
          prev.status = "editing";
        }
        if (new Date(entry.lastSeenAt).getTime() > new Date(prev.lastSeenAt).getTime()) {
          prev.lastSeenAt = entry.lastSeenAt;
        }
      }
    }

    const result: DocumentCollaboratorPresence[] = [];
    for (const [userId, agg] of grouped.entries()) {
      const user = this.state.users.find((u) => u.id === userId);
      if (!user) continue;
      const role = resolveDocumentAccess(userId, doc.ownerId, docShares);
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
        user: toPublicUser(user),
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
    const { doc, docShares, role } = this.getDocAndRole(documentId, actorUserId);
    if (!canReadDocument(role)) {
      throw new StoreError("You do not have permission to access this document.", 403);
    }

    if (this.pruneExpiredPresence()) {
      this.persist();
    }
    return this.buildCollaboratorPresence(doc, docShares);
  }

  async upsertPresence(
    input: UpsertPresenceInput
  ): Promise<DocumentCollaboratorPresence[]> {
    const { doc, docShares, role } = this.getDocAndRole(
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

    this.pruneExpiredPresence();
    const effectiveStatus: PresenceStatus = canEditDocument(role)
      ? validated.value.status
      : "viewing";
    const nowIso = new Date().toISOString();

    const existing = this.state.presence.find(
      (p) =>
        p.documentId === doc.id &&
        p.userId === input.actorUserId &&
        p.tabId === validated.value.tabId
    );
    if (existing) {
      existing.status = effectiveStatus;
      existing.lastSeenAt = nowIso;
      if (input.deviceLabel !== undefined) {
        existing.deviceLabel = validated.value.deviceLabel;
      }
      if (input.cursorAnchor !== undefined) {
        existing.cursorAnchor = validated.value.cursorAnchor;
      }
      if (input.cursorHead !== undefined) {
        existing.cursorHead = validated.value.cursorHead;
      }
      if (input.pointerX !== undefined) {
        existing.pointerX = validated.value.pointerX;
      }
      if (input.pointerY !== undefined) {
        existing.pointerY = validated.value.pointerY;
      }
    } else {
      this.state.presence.push({
        documentId: doc.id,
        userId: input.actorUserId,
        tabId: validated.value.tabId,
        status: effectiveStatus,
        deviceLabel: validated.value.deviceLabel,
        cursorAnchor: validated.value.cursorAnchor,
        cursorHead: validated.value.cursorHead,
        pointerX: validated.value.pointerX,
        pointerY: validated.value.pointerY,
        lastSeenAt: nowIso,
      });
    }

    this.persist();
    return this.buildCollaboratorPresence(doc, docShares);
  }

  async removePresence(input: RemovePresenceInput): Promise<void> {
    const tabTrimmed = input.tabId?.trim();
    if (!tabTrimmed) return;
    const before = this.state.presence.length;
    this.state.presence = this.state.presence.filter(
      (p) =>
        !(
          p.documentId === input.documentId &&
          p.userId === input.actorUserId &&
          p.tabId === tabTrimmed
        )
    );
    if (this.state.presence.length !== before) {
      this.persist();
    }
  }

  async uploadRawFile(params: {
    ownerId: string;
    fileName: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<string> {
    const safeName = sanitizeStorageSegment(params.fileName);
    return `${params.ownerId}/${Date.now()}-${safeName}`;
  }
}

export class LocalFileDocumentStore extends InMemoryDocumentStore {
  private readonly dataDir: string;
  private readonly storeFilePath: string;
  private readonly uploadsDir: string;

  constructor(dataDir = path.join(process.cwd(), ".local-data")) {
    fs.mkdirSync(dataDir, { recursive: true });
    const storeFilePath = path.join(dataDir, "store.json");
    let loaded: Partial<PersistedState> | undefined;

    if (fs.existsSync(storeFilePath)) {
      try {
        loaded = JSON.parse(
          fs.readFileSync(storeFilePath, "utf8")
        ) as Partial<PersistedState>;
      } catch {
        loaded = undefined;
      }
    }

    super(loaded, "local-file");
    this.dataDir = dataDir;
    this.storeFilePath = storeFilePath;
    this.uploadsDir = path.join(dataDir, "uploads");
    fs.mkdirSync(this.uploadsDir, { recursive: true });

    this.persist();
  }

  protected override persist(): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.storeFilePath, JSON.stringify(this.state, null, 2), "utf8");
  }

  override async uploadRawFile(params: {
    ownerId: string;
    fileName: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<string> {
    const safeName = sanitizeStorageSegment(params.fileName);
    const relativeKey = `${params.ownerId}/${Date.now()}-${safeName}`;
    const fullDir = path.join(this.uploadsDir, params.ownerId);
    fs.mkdirSync(fullDir, { recursive: true });
    fs.writeFileSync(path.join(this.uploadsDir, relativeKey), Buffer.from(params.bytes));
    return relativeKey;
  }
}
