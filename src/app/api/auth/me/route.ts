import { getSessionUserIdFromCookies } from "@/lib/auth";
import { handleApiError, jsonPrivate } from "@/lib/api-helpers";
import { getDocumentStore } from "@/lib/store";

export async function GET() {
  try {
    const store = getDocumentStore();
    const [sessionUserId, users] = await Promise.all([
      getSessionUserIdFromCookies(),
      store.listPublicUsers(),
    ]);

    const currentUser = sessionUserId
      ? (users.find((u) => u.id === sessionUserId) ?? null)
      : null;

    return jsonPrivate({
      currentUser,
      users,
      backend: store.backendName,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
