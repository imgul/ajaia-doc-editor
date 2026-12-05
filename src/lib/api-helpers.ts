import { NextResponse } from "next/server";
import { getSessionUserIdFromCookies } from "./auth";
import { getDocumentStore, StoreError } from "./store";

export function isStoreError(
  err: unknown
): err is { message: string; status: number } {
  if (err instanceof StoreError) return true;
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { name?: unknown }).name === "StoreError" &&
    typeof (err as { status?: unknown }).status === "number" &&
    typeof (err as { message?: unknown }).message === "string"
  );
}

export async function requireAuthenticatedUser() {
  const userId = await getSessionUserIdFromCookies();
  if (!userId) {
    throw new StoreError("Authentication required. Please sign in.", 401);
  }
  const store = getDocumentStore();
  const user = await store.getUserById(userId);
  if (!user) {
    throw new StoreError(
      "Session account no longer exists. Please sign in again.",
      401
    );
  }
  return { user, store };
}

export function handleApiError(err: unknown): NextResponse {
  if (isStoreError(err)) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message =
    err instanceof Error ? err.message : "An unexpected server error occurred.";
  return NextResponse.json({ error: message }, { status: 500 });
}
