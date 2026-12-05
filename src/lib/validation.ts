import type { SharePermission, TipTapDoc } from "./types";

export const MAX_TITLE_LENGTH = 200;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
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
