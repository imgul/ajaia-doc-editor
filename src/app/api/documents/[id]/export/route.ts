import { NextResponse } from "next/server";
import {
  handleApiError,
  PRIVATE_NO_STORE_HEADERS,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";
import {
  buildContentDispositionHeader,
  generateDocumentExport,
  isValidExportFormat,
} from "@/lib/document-export";
import { StoreError } from "@/lib/store";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const url = new URL(request.url);
    const formatParam = (url.searchParams.get("format") ?? "pdf").toLowerCase();

    if (!isValidExportFormat(formatParam)) {
      throw new StoreError(
        "Unsupported export format. Supported formats: pdf, docx, md, txt, html.",
        400
      );
    }

    const { user, store } = await requireAuthenticatedUser();
    const document = await store.getDocumentForUser(id, user.id);

    const exported = await generateDocumentExport(
      formatParam,
      document.content,
      {
        title: document.title,
        ownerName: document.owner.name,
        updatedAt: document.updatedAt,
      }
    );

    const responseBuffer = Buffer.from(exported.bytes);

    return new NextResponse(responseBuffer, {
      status: 200,
      headers: {
        ...PRIVATE_NO_STORE_HEADERS,
        "Content-Type": exported.mimeType,
        "Content-Disposition": buildContentDispositionHeader(exported.fileName),
        "Content-Length": String(responseBuffer.byteLength),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
