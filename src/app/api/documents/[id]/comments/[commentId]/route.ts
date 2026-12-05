import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";
import { StoreError } from "@/lib/store";

interface RouteContext {
  params: Promise<{ id: string; commentId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id, commentId } = await context.params;
    const [{ user, store }, body] = await Promise.all([
      requireAuthenticatedUser(),
      request.json().catch(() => null) as Promise<{
        resolved?: boolean;
        body?: string;
      } | null>,
    ]);

    if (!body || typeof body !== "object") {
      throw new StoreError("Invalid comment update payload.", 400);
    }

    const comment = await store.updateComment({
      actorUserId: user.id,
      documentId: id,
      commentId,
      resolved: body.resolved,
      body: body.body,
    });

    return jsonPrivate({ comment });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id, commentId } = await context.params;
    const { user, store } = await requireAuthenticatedUser();
    await store.deleteComment({
      actorUserId: user.id,
      documentId: id,
      commentId,
    });
    return jsonPrivate({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
