import { NextResponse } from "next/server";
import { getSessionUserIdFromCookies, toPublicUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { getDocumentStore } from "@/lib/store";

export async function GET() {
  try {
    const store = getDocumentStore();
    const [sessionUserId, users] = await Promise.all([
      getSessionUserIdFromCookies(),
      store.listPublicUsers(),
    ]);

    let currentUser = null;
    if (sessionUserId) {
      const record = await store.getUserById(sessionUserId);
      if (record) {
        currentUser = toPublicUser(record);
      }
    }

    return NextResponse.json({
      currentUser,
      users,
      backend: store.backendName,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
