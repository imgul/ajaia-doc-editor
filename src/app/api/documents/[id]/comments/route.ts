import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";
import { StoreError } from "@/lib/store";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { user, store } = await requireAuthenticatedUser();
    const comments = await store.listComments(id, user.id);
    return jsonPrivate({ comments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id } = await context.params;
    const [{ user, store }, body] = await Promise.all([
      requireAuthenticatedUser(),
      request.json().catch(() => null) as Promise<{
        body?: string;
        quotedText?: string | null;
      } | null>,
    ]);

    if (!body || typeof body !== "object") {
      throw new StoreError("Invalid comment payload.", 400);
    }

    const comment = await store.createComment({
      actorUserId: user.id,
      documentId: id,
      body: typeof body.body === "string" ? body.body : "",
      quotedText: body.quotedText ?? null,
    });

    return jsonPrivate({ comment }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
