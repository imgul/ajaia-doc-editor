import { StoreError } from "./store/types";

export interface RateLimitConfig {
  /** Logical bucket namespace (e.g. "auth:login", "documents:upload") */
  bucket: string;
  /** Maximum allowed requests within windowMs */
  limit: number;
  /** Sliding window duration in milliseconds */
  windowMs: number;
}

interface WindowEntry {
  timestamps: number[];
}

const MAX_TRACKED_KEYS = 4096;
const rateBuckets = new Map<string, WindowEntry>();

export class RateLimitError extends StoreError {
  readonly retryAfterSeconds: number;

  constructor(message: string, retryAfterSeconds: number) {
    super(message, 429);
    this.name = "StoreError";
    this.retryAfterSeconds = Math.max(1, Math.ceil(retryAfterSeconds));
  }
}

export function extractClientIdentifier(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp.slice(0, 128);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 128);
  return "local-client";
}

function pruneExpiredKeys(nowMs: number, maxWindowMs: number): void {
  if (rateBuckets.size <= MAX_TRACKED_KEYS) return;
  const cutoff = nowMs - maxWindowMs;
  for (const [key, entry] of rateBuckets.entries()) {
    const active = entry.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      rateBuckets.delete(key);
    } else {
      entry.timestamps = active;
    }
  }
}

/**
 * Enforces an in-memory sliding-window rate limit per client IP + bucket.
 * Throws a 429 RateLimitError (compatible with StoreError / handleApiError) when exceeded.
 */
export function enforceRateLimit(
  request: Request,
  config: RateLimitConfig,
  nowMs = Date.now()
): void {
  const clientId = extractClientIdentifier(request);
  const compositeKey = `${config.bucket}:${clientId}`;
  const cutoff = nowMs - config.windowMs;

  pruneExpiredKeys(nowMs, config.windowMs);

  const existing = rateBuckets.get(compositeKey);
  const activeTimestamps = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (activeTimestamps.length >= config.limit) {
    const oldestInWindow = activeTimestamps[0] ?? nowMs;
    const retryAfterMs = Math.max(1000, oldestInWindow + config.windowMs - nowMs);
    throw new RateLimitError(
      "Too many requests. Please wait a moment and try again.",
      retryAfterMs / 1000
    );
  }

  activeTimestamps.push(nowMs);
  rateBuckets.set(compositeKey, { timestamps: activeTimestamps });
}

export function resetRateLimitsForTesting(): void {
  rateBuckets.clear();
}
