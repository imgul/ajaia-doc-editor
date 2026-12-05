export type SharePermission = "view" | "edit";

export type DocumentAccessRole = "owner" | "edit" | "view" | "none";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  roleTitle: string;
  avatarColor: string;
  passwordHash: string;
  createdAt: string;
}

export type PublicUser = Omit<UserRecord, "passwordHash">;

export interface TipTapMark {
  type: "bold" | "italic" | "underline" | string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  marks?: TipTapMark[];
  text?: string;
  content?: TipTapNode[];
}

export interface TipTapDoc {
  type: "doc";
  content: TipTapNode[];
}

export interface DocumentShareView {
  id: string;
  documentId: string;
  permission: SharePermission;
  createdAt: string;
  user: PublicUser;
}

export interface DocumentSummary {
  id: string;
  title: string;
  snippet: string;
  owner: PublicUser;
  accessRole: Exclude<DocumentAccessRole, "none">;
  isOwner: boolean;
  sourceFileName: string | null;
  shares: DocumentShareView[];
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  content: TipTapDoc;
  sourceFilePath: string | null;
}

export type PresenceStatus = "viewing" | "editing";

export interface DocumentCommentView {
  id: string;
  documentId: string;
  body: string;
  quotedText: string | null;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
  author: PublicUser;
}

export interface DocumentVersionSummary {
  id: string;
  documentId: string;
  title: string;
  snippet: string;
  wordCount: number;
  reason: string;
  createdAt: string;
  author: PublicUser;
}

export interface DocumentVersionDetail extends DocumentVersionSummary {
  content: TipTapDoc;
}

export interface CollaboratorSessionPresence {
  tabId: string;
  status: PresenceStatus;
  deviceLabel: string;
  cursorAnchor: number | null;
  cursorHead: number | null;
  pointerX: number | null;
  pointerY: number | null;
  lastSeenAt: string;
}

export interface DocumentCollaboratorPresence {
  user: PublicUser;
  status: PresenceStatus;
  accessRole: Exclude<DocumentAccessRole, "none">;
  lastSeenAt: string;
  tabCount: number;
  sessions?: CollaboratorSessionPresence[];
}
