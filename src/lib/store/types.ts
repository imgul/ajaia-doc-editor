import type {
  DocumentDetail,
  DocumentShareView,
  DocumentSummary,
  PublicUser,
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

  uploadRawFile(params: {
    ownerId: string;
    fileName: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<string>;
}
