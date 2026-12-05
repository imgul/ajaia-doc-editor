import type { PresenceStatus, SharePermission, TipTapDoc } from "./types";

export const MAX_TITLE_LENGTH = 200;
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_QUOTE_LENGTH = 280;
export const MAX_CHECKPOINT_REASON_LENGTH = 120;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_TIPTAP_DEPTH = 16;
export const MAX_TIPTAP_NODES = 10_000;
export const ALLOWED_UPLOAD_EXTENSIONS = [".txt", ".md"] as const;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function validateDocumentTitle(rawTitle: unknown): ValidationResult<string> {
  if (typeof rawTitle !== "string") {
    return { ok: false, error: "Document title must be a string." };
  }

  const trimmed = rawTitle.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "Document title cannot be empty." };
  }

  if (trimmed.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      error: `Document title must be ${MAX_TITLE_LENGTH} characters or fewer.`,
    };
  }

  return { ok: true, value: trimmed };
}

export function validateTipTapContent(rawContent: unknown): ValidationResult<TipTapDoc> {
  if (!rawContent || typeof rawContent !== "object" || Array.isArray(rawContent)) {
    return { ok: false, error: "Document content must be a structured TipTap JSON object." };
  }

  const candidate = rawContent as Record<string, unknown>;
  if (candidate.type !== "doc" || !Array.isArray(candidate.content)) {
    return {
      ok: false,
      error: 'Document content must have root shape { type: "doc", content: [...] }.',
    };
  }

  // Guard recursive tree walkers against deeply nested or oversized JSON payloads
  let visitedNodes = 0;
  function validateNodes(nodes: unknown[], depth: number): string | null {
    if (depth > MAX_TIPTAP_DEPTH) {
      return `Document content exceeds the maximum nesting depth of ${MAX_TIPTAP_DEPTH}.`;
    }
    for (const item of nodes) {
      visitedNodes += 1;
      if (visitedNodes > MAX_TIPTAP_NODES) {
        return `Document content exceeds the maximum node count of ${MAX_TIPTAP_NODES}.`;
      }
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return "Each TipTap content entry must be a JSON node object.";
      }
      const nodeObj = item as Record<string, unknown>;
      if (typeof nodeObj.type !== "string" || !nodeObj.type.trim()) {
        return "Each TipTap node must include a non-empty string type.";
      }
      if (nodeObj.content !== undefined) {
        if (!Array.isArray(nodeObj.content)) {
          return "TipTap node content property must be an array when present.";
        }
        const childErr = validateNodes(nodeObj.content, depth + 1);
        if (childErr) return childErr;
      }
    }
    return null;
  }

  const treeError = validateNodes(candidate.content, 1);
  if (treeError) {
    return { ok: false, error: treeError };
  }

  return {
    ok: true,
    value: {
      type: "doc",
      content:
        candidate.content.length > 0
          ? (candidate.content as TipTapDoc["content"])
          : [{ type: "paragraph" }],
    },
  };
}

export function getUploadExtension(fileName: string): ".txt" | ".md" | null {
  const normalized = fileName.trim().toLowerCase();
  if (normalized.endsWith(".md")) return ".md";
  if (normalized.endsWith(".txt")) return ".txt";
  return null;
}

export function validateUploadFile(params: {
  fileName: string;
  sizeBytes: number;
}): ValidationResult<{ extension: ".txt" | ".md"; cleanFileName: string }> {
  const cleanFileName = params.fileName.trim();
  if (!cleanFileName) {
    return { ok: false, error: "Uploaded file must have a valid filename." };
  }

  const extension = getUploadExtension(cleanFileName);
  if (!extension) {
    return {
      ok: false,
      error: "Unsupported file type. Only .txt and .md files are supported.",
    };
  }

  if (params.sizeBytes <= 0) {
    return {
      ok: false,
      error: "The uploaded file is empty. Please upload a non-empty .txt or .md file.",
    };
  }

  if (params.sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: "File exceeds the 2 MB limit. Please upload a smaller .txt or .md file.",
    };
  }

  return { ok: true, value: { extension, cleanFileName } };
}

export function validateSharePermission(raw: unknown): ValidationResult<SharePermission> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: "edit" };
  }
  if (raw === "view" || raw === "edit") {
    return { ok: true, value: raw };
  }
  return { ok: false, error: 'Share permission must be either "edit" or "view".' };
}

export function deriveTitleFromFileName(fileName: string): string {
  const withoutExt = fileName.trim().replace(/\.(txt|md)$/i, "");
  const cleaned = withoutExt.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Imported Document";
  return cleaned.slice(0, MAX_TITLE_LENGTH);
}

export function sanitizeStorageSegment(fileName: string): string {
  return fileName
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 100);
}

export function validateCommentBody(raw: unknown): ValidationResult<string> {
  if (typeof raw !== "string") {
    return { ok: false, error: "Comment body must be a string." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Comment cannot be empty." };
  }
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    return {
      ok: false,
      error: `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, value: trimmed };
}

export function validateCommentQuote(raw: unknown): ValidationResult<string | null> {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "Quoted text must be a string or null." };
  }
  const normalized = raw.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return { ok: true, value: null };
  }
  return { ok: true, value: normalized.slice(0, MAX_QUOTE_LENGTH) };
}

export function validateCheckpointReason(raw: unknown): ValidationResult<string> {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, value: "Saved checkpoint" };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "Checkpoint reason must be a string." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: "Saved checkpoint" };
  }
  if (trimmed.length > MAX_CHECKPOINT_REASON_LENGTH) {
    return {
      ok: false,
      error: `Checkpoint reason must be ${MAX_CHECKPOINT_REASON_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, value: trimmed };
}

const MAX_CURSOR_OFFSET = 2_000_000;

function sanitizeOptionalCursorOffset(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(MAX_CURSOR_OFFSET, Math.floor(num)));
}

function sanitizeOptionalPointerRatio(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(1, num));
}

function sanitizeDeviceLabel(raw: unknown): string {
  if (typeof raw !== "string") return "Web";
  const cleaned = raw.replace(/[^a-zA-Z0-9 ._-]/g, "").trim().slice(0, 24);
  return cleaned || "Web";
}

export function validatePresenceInput(raw: unknown): ValidationResult<{
  tabId: string;
  status: PresenceStatus;
  deviceLabel: string;
  cursorAnchor: number | null;
  cursorHead: number | null;
  pointerX: number | null;
  pointerY: number | null;
}> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Presence payload must be an object." };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.tabId !== "string" || !obj.tabId.trim() || obj.tabId.trim().length > 80) {
    return { ok: false, error: "tabId must be a non-empty string up to 80 characters." };
  }
  const rawStatus = obj.status ?? "viewing";
  if (rawStatus !== "viewing" && rawStatus !== "editing") {
    return { ok: false, error: 'Presence status must be "viewing" or "editing".' };
  }
  return {
    ok: true,
    value: {
      tabId: obj.tabId.trim(),
      status: rawStatus,
      deviceLabel: sanitizeDeviceLabel(obj.deviceLabel),
      cursorAnchor: sanitizeOptionalCursorOffset(obj.cursorAnchor),
      cursorHead: sanitizeOptionalCursorOffset(obj.cursorHead),
      pointerX: sanitizeOptionalPointerRatio(obj.pointerX),
      pointerY: sanitizeOptionalPointerRatio(obj.pointerY),
    },
  };
}
