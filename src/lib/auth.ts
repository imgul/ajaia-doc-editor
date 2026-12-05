import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import type { PublicUser, UserRecord } from "./types";

export const SESSION_COOKIE_NAME = "ajaia_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_PASSWORD_BYTES = 256;

// Precomputed dummy scrypt hash used to equalize verification timing when an email does not exist
const DUMMY_PASSWORD_HASH = hashPassword(
  "ajaia-constant-time-dummy-password",
  "0123456789abcdef"
);

const MIN_PRODUCTION_SECRET_LENGTH = 16;

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) {
    if (
      process.env.NODE_ENV === "production" &&
      configured.length < MIN_PRODUCTION_SECRET_LENGTH
    ) {
      throw new Error(
        "SESSION_SECRET must be at least 16 characters in production."
      );
    }
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET environment variable is required in production."
    );
  }

  return "ajaia-docs-default-dev-session-secret-change-in-prod-2026";
}

function constantTimeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  const digestsMatch = crypto.timingSafeEqual(digestA, digestB);
  return digestsMatch && a.length === b.length;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    roleTitle: user.roleTitle,
    avatarColor: user.avatarColor,
    createdAt: user.createdAt,
  };
}

export function hashPassword(
  password: string,
  salt = crypto.randomBytes(8).toString("hex")
): string {
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (
    typeof password !== "string" ||
    Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES
  ) {
    return false;
  }

  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actualBuffer = crypto.scryptSync(password, salt, 32);
  const expectedBuffer = Buffer.from(expectedHex, "hex");
  if (actualBuffer.length !== expectedBuffer.length) return false;

  return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

/**
 * Verifies a password against a candidate hash, or runs a dummy scrypt
 * derivation when no user record exists so unknown-email lookups do not
 * leak account existence through response timing.
 */
export function verifyPasswordTimingSafe(
  password: string,
  candidateHash: string | null | undefined
): boolean {
  const targetHash = candidateHash || DUMMY_PASSWORD_HASH;
  const matched = verifyPassword(password, targetHash);
  return Boolean(candidateHash) && matched;
}

interface SessionPayload {
  sub: string;
  exp: number;
}

export function createSessionToken(userId: string, nowMs = Date.now()): string {
  const payload: SessionPayload = {
    sub: userId,
    exp: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  nowMs = Date.now()
): string | null {
  if (!token || typeof token !== "string" || token.length > 1024) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");

  if (!constantTimeCompareStrings(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.sub || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Math.floor(nowMs / 1000)) return null;
    return parsed.sub;
  } catch {
    return null;
  }
}

export const getSessionUserIdFromCookies = cache(
  async (): Promise<string | null> => {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(raw);
  }
);

export function getSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
