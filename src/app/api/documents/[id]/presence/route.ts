import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";
import { StoreError } from "@/lib/store";
import type { PresenceStatus } from "@/lib/types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { user, store } = await requireAuthenticatedUser();
    const collaborators = await store.listPresence(id, user.id);
    return jsonPrivate({ collaborators });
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
        tabId?: string;
        status?: PresenceStatus;
        deviceLabel?: string;
        cursorAnchor?: number | null;
        cursorHead?: number | null;
        pointerX?: number | null;
        pointerY?: number | null;
      } | null>,
    ]);

    if (!body || typeof body !== "object") {
      throw new StoreError("Invalid presence payload.", 400);
    }

    const collaborators = await store.upsertPresence({
      actorUserId: user.id,
      documentId: id,
      tabId: typeof body.tabId === "string" ? body.tabId : "",
      status: body.status ?? "viewing",
      deviceLabel: body.deviceLabel,
      cursorAnchor: body.cursorAnchor,
      cursorHead: body.cursorHead,
      pointerX: body.pointerX,
      pointerY: body.pointerY,
    });

    return jsonPrivate({ collaborators });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const { id } = await context.params;
    const url = new URL(request.url);
    const queryTabId = url.searchParams.get("tabId");
    const [{ user, store }, body] = await Promise.all([
      requireAuthenticatedUser(),
      request.json().catch(() => null) as Promise<{ tabId?: string } | null>,
    ]);

    const tabId = body?.tabId ?? queryTabId ?? "";
    if (tabId) {
      await store.removePresence({
        actorUserId: user.id,
        documentId: id,
        tabId,
      });
    }

    return jsonPrivate({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
