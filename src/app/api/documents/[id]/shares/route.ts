import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";
import { StoreError } from "@/lib/store";
import type { SharePermission } from "@/lib/types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id } = await context.params;
    const [{ user, store }, body] = await Promise.all([
      requireAuthenticatedUser(),
      request.json().catch(() => null) as Promise<{
        target?: string;
        email?: string;
        userId?: string;
        permission?: SharePermission;
      } | null>,
    ]);

    if (!body) {
      throw new StoreError("Invalid share request payload.", 400);
    }

    const target = body.target ?? body.email ?? body.userId ?? "";
    const share = await store.shareDocument({
      actorUserId: user.id,
      documentId: id,
      targetEmailOrUserId: target,
      permission: body.permission,
    });

    const document = await store.getDocumentForUser(id, user.id);
    return jsonPrivate({ share, document }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id } = await context.params;
    const { user, store } = await requireAuthenticatedUser();

    const url = new URL(request.url);
    let targetUserId = url.searchParams.get("userId") ?? "";

    if (!targetUserId) {
      const body = (await request.json().catch(() => null)) as {
        userId?: string;
      } | null;
      targetUserId = body?.userId ?? "";
    }

    if (!targetUserId.trim()) {
      throw new StoreError("Target userId is required to revoke sharing.", 400);
    }

    await store.revokeShare({
      actorUserId: user.id,
      documentId: id,
      targetUserId: targetUserId.trim(),
    });

    const document = await store.getDocumentForUser(id, user.id);
    return jsonPrivate({ ok: true, document });
  } catch (err) {
    return handleApiError(err);
  }
}
