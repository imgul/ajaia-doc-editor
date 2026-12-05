import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { user, store } = await requireAuthenticatedUser();
    const versions = await store.listVersions(id, user.id);
    return jsonPrivate({ versions });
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
      request.json().catch(() => ({})) as Promise<{
        reason?: string;
      }>,
    ]);

    const version = await store.createVersionCheckpoint({
      actorUserId: user.id,
      documentId: id,
      reason: body?.reason,
    });

    return jsonPrivate({ version }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
