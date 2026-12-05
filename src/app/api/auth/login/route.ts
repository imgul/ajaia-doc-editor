import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { getDocumentStore, StoreError } from "@/lib/store";

export async function POST(request: Request) {
  try {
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
      if (!candidate || !verifyPassword(password, candidate.passwordHash)) {
        throw new StoreError("Invalid email or password.", 401);
      }
      authenticatedUser = candidate;
    }

    const token = createSessionToken(authenticatedUser.id);
    const response = NextResponse.json({
      user: toPublicUser(authenticatedUser),
    });

    response.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
