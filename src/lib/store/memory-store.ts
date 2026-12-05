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
  createEmptyTipTapDoc,
  extractPlainTextSnippet,
} from "../markdown-to-tiptap";
import {
  SEEDED_DOCUMENTS,
  SEEDED_SHARES,
  SEEDED_USERS,
  type SeedDocumentRecord,
  type SeedShareRecord,
} from "../seed-data";
import type {
  DocumentDetail,
  DocumentShareView,
  DocumentSummary,
  PublicUser,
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

interface PersistedState {
  users: UserRecord[];
  documents: SeedDocumentRecord[];
  shares: SeedShareRecord[];
}

function cloneSeedState(): PersistedState {
  return {
    users: structuredClone(SEEDED_USERS),
    documents: structuredClone(SEEDED_DOCUMENTS),
    shares: structuredClone(SEEDED_SHARES),
  };
}

export class InMemoryDocumentStore implements DocumentStore {
  public readonly backendName: "memory" | "local-file";
  protected state: PersistedState;

  constructor(initialState?: PersistedState, backendName: "memory" | "local-file" = "memory") {
    this.backendName = backendName;
    this.state = initialState ?? cloneSeedState();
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
    this.persist();
    return this.toDocumentDetail(record, owner.id);
  }

  async updateDocument(input: UpdateDocumentInput): Promise<DocumentDetail> {
    const doc = this.state.documents.find((d) => d.id === input.documentId);
    if (!doc) {
      throw new StoreError("Document not found.", 404);
    }

    const docShares = this.state.shares.filter((s) => s.documentId === doc.id);
    const role = resolveDocumentAccess(input.actorUserId, doc.ownerId, docShares);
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

    doc.updatedAt = new Date().toISOString();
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
    this.persist();
  }

  async shareDocument(input: ShareDocumentInput): Promise<DocumentShareView> {
    const doc = this.state.documents.find((d) => d.id === input.documentId);
    if (!doc) {
      throw new StoreError("Document not found.", 404);
    }

    const docShares = this.state.shares.filter((s) => s.documentId === doc.id);
    const role = resolveDocumentAccess(input.actorUserId, doc.ownerId, docShares);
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
    const doc = this.state.documents.find((d) => d.id === input.documentId);
    if (!doc) {
      throw new StoreError("Document not found.", 404);
    }

    const docShares = this.state.shares.filter((s) => s.documentId === doc.id);
    const role = resolveDocumentAccess(input.actorUserId, doc.ownerId, docShares);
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
    this.persist();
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
    let loaded: PersistedState | undefined;

    if (fs.existsSync(storeFilePath)) {
      try {
        loaded = JSON.parse(fs.readFileSync(storeFilePath, "utf8")) as PersistedState;
      } catch {
        loaded = undefined;
      }
    }

    super(loaded, "local-file");
    this.dataDir = dataDir;
    this.storeFilePath = storeFilePath;
    this.uploadsDir = path.join(dataDir, "uploads");
    fs.mkdirSync(this.uploadsDir, { recursive: true });

    if (!loaded) {
      this.persist();
    }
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
