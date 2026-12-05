import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";

interface RouteContext {
  params: Promise<{ id: string; versionId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id, versionId } = await context.params;
    const { user, store } = await requireAuthenticatedUser();
    const result = await store.restoreDocumentVersion({
      actorUserId: user.id,
      documentId: id,
      versionId,
    });
    return jsonPrivate(result);
  } catch (err) {
    return handleApiError(err);
  }
}
