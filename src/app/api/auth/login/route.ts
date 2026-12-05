import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  toPublicUser,
  verifyPasswordTimingSafe,
} from "@/lib/auth";
import {
  assertSameOrigin,
  handleApiError,
  PRIVATE_NO_STORE_HEADERS,
} from "@/lib/api-helpers";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDocumentStore, StoreError } from "@/lib/store";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    enforceRateLimit(request, {
      bucket: "auth:login",
      limit: 25,
      windowMs: 60_000,
    });

    const body = (await request.json().catch(() => null)) as {
      email?: string;
      password?: string;
      demoUserId?: string;
    } | null;

    if (!body) {
      throw new StoreError("Invalid login request payload.", 400);
    }

    const store = getDocumentStore();
    let authenticatedUser = null;

    if (typeof body.demoUserId === "string" && body.demoUserId.trim()) {
      authenticatedUser = await store.getUserById(body.demoUserId.trim());
      if (!authenticatedUser) {
        throw new StoreError("Selected demo account was not found.", 404);
      }
    } else {
      const email = typeof body.email === "string" ? body.email.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";

      if (!email || !password) {
        throw new StoreError("Email and password are required.", 400);
      }

      const candidate = await store.getUserByEmail(email);
      if (
        !verifyPasswordTimingSafe(password, candidate?.passwordHash) ||
        !candidate
      ) {
        throw new StoreError("Invalid email or password.", 401);
      }
      authenticatedUser = candidate;
    }

    const token = createSessionToken(authenticatedUser.id);
    const response = NextResponse.json(
      {
        user: toPublicUser(authenticatedUser),
      },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );

    response.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
