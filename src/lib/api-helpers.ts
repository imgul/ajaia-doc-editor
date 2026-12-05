import { NextResponse } from "next/server";
import { getSessionUserIdFromCookies } from "./auth";
import { getDocumentStore, StoreError } from "./store";

export const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
} as const;

export function jsonPrivate<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, {
    status,
    headers: PRIVATE_NO_STORE_HEADERS,
  });
}

export function isStoreError(
  err: unknown
): err is { message: string; status: number; retryAfterSeconds?: number } {
  if (err instanceof StoreError) return true;
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { name?: unknown }).name === "StoreError" &&
    typeof (err as { status?: unknown }).status === "number" &&
    typeof (err as { message?: unknown }).message === "string"
  );
}

/**
 * Defense-in-depth CSRF verification for state-mutating API endpoints.
 * Complements SameSite=Lax HTTP-only session cookies by validating Origin
 * against Host / X-Forwarded-Host whenever an Origin header is supplied.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    throw new StoreError("Malformed Origin header.", 403);
  }

  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const directHost = request.headers.get("host")?.trim().toLowerCase();
  const expectedHosts = new Set(
    [forwardedHost, directHost].filter((h): h is string => Boolean(h))
  );

  if (expectedHosts.size === 0) return;

  if (expectedHosts.has(originHost)) return;

  // Permit local sandbox preview proxy origins during non-production development
  if (
    process.env.NODE_ENV !== "production" &&
    (originHost.endsWith(".e2b.app") ||
      originHost.startsWith("localhost:") ||
      originHost.startsWith("127.0.0.1:"))
  ) {
    return;
  }

  throw new StoreError("Cross-origin state mutation blocked.", 403);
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
    const headers: Record<string, string> = { ...PRIVATE_NO_STORE_HEADERS };
    if (
      err.status === 429 &&
      typeof err.retryAfterSeconds === "number" &&
      err.retryAfterSeconds > 0
    ) {
      headers["Retry-After"] = String(Math.ceil(err.retryAfterSeconds));
    }
    return NextResponse.json({ error: err.message }, { status: err.status, headers });
  }
  console.error("[ajaia-api-error]", err);
  const message =
    process.env.NODE_ENV === "production"
      ? "An unexpected server error occurred."
      : err instanceof Error
        ? err.message
        : "An unexpected server error occurred.";
  return NextResponse.json(
    { error: message },
    { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
  );
}
