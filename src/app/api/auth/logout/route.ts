import { NextResponse } from "next/server";
import {
  assertSameOrigin,
  handleApiError,
  PRIVATE_NO_STORE_HEADERS,
} from "@/lib/api-helpers";
import { SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const response = NextResponse.json(
      { ok: true },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: "",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
