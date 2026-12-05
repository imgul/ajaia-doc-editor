import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";
import { StoreError } from "@/lib/store";
import type { TipTapDoc } from "@/lib/types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { user, store } = await requireAuthenticatedUser();
    const document = await store.getDocumentForUser(id, user.id);
    return jsonPrivate({ document });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id } = await context.params;
    const [{ user, store }, body] = await Promise.all([
      requireAuthenticatedUser(),
      request.json().catch(() => null) as Promise<{
        title?: string;
        content?: TipTapDoc;
        checkpointReason?: string;
      } | null>,
    ]);

    if (!body || typeof body !== "object") {
      throw new StoreError("Invalid update payload.", 400);
    }

    const updated = await store.updateDocument({
      actorUserId: user.id,
      documentId: id,
      title: body.title,
      content: body.content,
      checkpointReason: body.checkpointReason,
    });

    return jsonPrivate({ document: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id } = await context.params;
    const { user, store } = await requireAuthenticatedUser();
    await store.deleteDocument(id, user.id);
    return jsonPrivate({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
