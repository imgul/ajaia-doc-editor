import type {
  DocumentCollaboratorPresence,
  DocumentCommentView,
  DocumentDetail,
  DocumentShareView,
  DocumentSummary,
  DocumentVersionDetail,
  PublicUser,
  PresenceStatus,
  SharePermission,
  TipTapDoc,
  UserRecord,
} from "../types";

export class StoreError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "StoreError";
    this.status = status;
  }
}

export interface CreateDocumentInput {
  ownerId: string;
  title?: string;
  content?: TipTapDoc;
  sourceFileName?: string | null;
  sourceFilePath?: string | null;
}

export interface UpdateDocumentInput {
  actorUserId: string;
  documentId: string;
  title?: string;
  content?: TipTapDoc;
  checkpointReason?: string;
}

export interface ShareDocumentInput {
  actorUserId: string;
  documentId: string;
  targetEmailOrUserId: string;
  permission?: SharePermission;
}

export interface RevokeShareInput {
  actorUserId: string;
  documentId: string;
  targetUserId: string;
}

export interface CreateCommentInput {
  actorUserId: string;
  documentId: string;
  body: string;
  quotedText?: string | null;
}

export interface UpdateCommentInput {
  actorUserId: string;
  documentId: string;
  commentId: string;
  resolved?: boolean;
  body?: string;
}

export interface DeleteCommentInput {
  actorUserId: string;
  documentId: string;
  commentId: string;
}

export interface CreateVersionCheckpointInput {
  actorUserId: string;
  documentId: string;
  reason?: string;
}

export interface RestoreVersionInput {
  actorUserId: string;
  documentId: string;
  versionId: string;
}

export interface UpsertPresenceInput {
  actorUserId: string;
  documentId: string;
  tabId: string;
  status: PresenceStatus;
  deviceLabel?: string;
  cursorAnchor?: number | null;
  cursorHead?: number | null;
  pointerX?: number | null;
  pointerY?: number | null;
}

export interface RemovePresenceInput {
  actorUserId: string;
  documentId: string;
  tabId: string;
}

export interface DocumentStore {
  readonly backendName: "supabase" | "local-file" | "memory";

  listPublicUsers(): Promise<PublicUser[]>;
  getUserById(userId: string): Promise<UserRecord | null>;
  getUserByEmail(email: string): Promise<UserRecord | null>;

  listDocumentsForUser(userId: string): Promise<DocumentSummary[]>;
  getDocumentForUser(documentId: string, userId: string): Promise<DocumentDetail>;

  createDocument(input: CreateDocumentInput): Promise<DocumentDetail>;
  updateDocument(input: UpdateDocumentInput): Promise<DocumentDetail>;
  deleteDocument(documentId: string, actorUserId: string): Promise<void>;

  shareDocument(input: ShareDocumentInput): Promise<DocumentShareView>;
  revokeShare(input: RevokeShareInput): Promise<void>;

  listComments(documentId: string, actorUserId: string): Promise<DocumentCommentView[]>;
  createComment(input: CreateCommentInput): Promise<DocumentCommentView>;
  updateComment(input: UpdateCommentInput): Promise<DocumentCommentView>;
  deleteComment(input: DeleteCommentInput): Promise<void>;

  listVersions(documentId: string, actorUserId: string): Promise<DocumentVersionDetail[]>;
  createVersionCheckpoint(input: CreateVersionCheckpointInput): Promise<DocumentVersionDetail>;
  restoreDocumentVersion(input: RestoreVersionInput): Promise<{
    document: DocumentDetail;
    versions: DocumentVersionDetail[];
  }>;

  listPresence(documentId: string, actorUserId: string): Promise<DocumentCollaboratorPresence[]>;
  upsertPresence(input: UpsertPresenceInput): Promise<DocumentCollaboratorPresence[]>;
  removePresence(input: RemovePresenceInput): Promise<void>;

  uploadRawFile(params: {
    ownerId: string;
    fileName: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<string>;
}
