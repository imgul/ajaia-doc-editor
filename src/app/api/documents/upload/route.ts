import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";
import { importedFileToTipTap } from "@/lib/markdown-to-tiptap";
import { enforceRateLimit } from "@/lib/rate-limit";
import { StoreError } from "@/lib/store";
import {
  deriveTitleFromFileName,
  MAX_UPLOAD_BYTES,
  validateDocumentTitle,
  validateUploadFile,
} from "@/lib/validation";

const MULTIPART_ENVELOPE_ALLOWANCE_BYTES = 128 * 1024;

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, {
      bucket: "documents:upload",
      limit: 30,
      windowMs: 60_000,
    });
    const { user, store } = await requireAuthenticatedUser();

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLength = Number(contentLengthHeader);
      if (
        Number.isFinite(declaredLength) &&
        declaredLength > MAX_UPLOAD_BYTES + MULTIPART_ENVELOPE_ALLOWANCE_BYTES
      ) {
        throw new StoreError(
          "File exceeds the 2 MB limit. Please upload a smaller .txt or .md file.",
          413
        );
      }
    }

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      throw new StoreError("Expected multipart/form-data upload payload.", 400);
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new StoreError("Please select a .txt or .md file to upload.", 400);
    }

    const fileCheck = validateUploadFile({
      fileName: fileEntry.name,
      sizeBytes: fileEntry.size,
    });
    if (!fileCheck.ok) {
      throw new StoreError(fileCheck.error, 400);
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Reject binary files disguised with .txt or .md extension (null byte check)
    for (let i = 0; i < Math.min(bytes.length, 8192); i++) {
      if (bytes[i] === 0) {
        throw new StoreError(
          "Uploaded file appears to be binary. Only UTF-8 .txt and .md text files are supported.",
          400
        );
      }
    }

    const decodedText = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (!decodedText.trim()) {
      throw new StoreError(
        "The uploaded file contains only whitespace. Please upload a file with text content.",
        400
      );
    }

    const customTitleRaw = formData.get("title");
    let resolvedTitle = deriveTitleFromFileName(fileCheck.value.cleanFileName);
    if (typeof customTitleRaw === "string" && customTitleRaw.trim()) {
      const customCheck = validateDocumentTitle(customTitleRaw);
      if (!customCheck.ok) {
        throw new StoreError(customCheck.error, 400);
      }
      resolvedTitle = customCheck.value;
    }

    const structuredContent = importedFileToTipTap(
      decodedText,
      fileCheck.value.extension
    );

    const storagePath = await store.uploadRawFile({
      ownerId: user.id,
      fileName: fileCheck.value.cleanFileName,
      bytes,
      contentType:
        fileCheck.value.extension === ".md" ? "text/markdown" : "text/plain",
    });

    const document = await store.createDocument({
      ownerId: user.id,
      title: resolvedTitle,
      content: structuredContent,
      sourceFileName: fileCheck.value.cleanFileName,
      sourceFilePath: storagePath,
    });

    return jsonPrivate({ document }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
