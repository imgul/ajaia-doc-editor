import {
  assertSameOrigin,
  handleApiError,
  jsonPrivate,
  requireAuthenticatedUser,
} from "@/lib/api-helpers";
import type { TipTapDoc } from "@/lib/types";

export async function GET() {
  try {
    const { user, store } = await requireAuthenticatedUser();
    const documents = await store.listDocumentsForUser(user.id);
    return jsonPrivate({ documents });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { user, store } = await requireAuthenticatedUser();
    const body = (await request.json().catch(() => ({}))) as {
      title?: string;
      content?: TipTapDoc;
    };

    const created = await store.createDocument({
      ownerId: user.id,
      title: body.title ?? "Untitled Document",
      content: body.content,
    });

    return jsonPrivate({ document: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
