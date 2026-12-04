import { HttpError } from "./http";

/**
 * In-memory sliding-window rate limiter. Suitable for a single web container.
 * For multiple replicas, replace the store with Redis (see docs/architecture.md).
 */
const buckets = new Map<string, number[]>();

export const RATE_LIMITS = {
  sessionCreate: { limit: 10, windowMs: 10 * 60_000 },
  aiMessage: { limit: 30, windowMs: 60_000 },
  assessment: { limit: 10, windowMs: 10 * 60_000 },
  voice: { limit: 10, windowMs: 10 * 60_000 },
  billing: { limit: 10, windowMs: 10 * 60_000 },
  account: { limit: 20, windowMs: 10 * 60_000 },
  adminLogin: { limit: 5, windowMs: 15 * 60_000 },
} as const;

export type RateLimitBucket = keyof typeof RATE_LIMITS;

export function checkRateLimit(bucket: RateLimitBucket, key: string, now = Date.now()) {
  if (process.env.RATE_LIMIT_DISABLED === "true") return;
  const { limit, windowMs } = RATE_LIMITS[bucket];
  const id = `${bucket}:${key}`;
  const hits = (buckets.get(id) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    const retryAfter = Math.ceil((windowMs - (now - hits[0]!)) / 1000);
    throw new HttpError(
      429,
      "rate_limited",
      "Too many requests. Please wait a moment and try again.",
      {
        retryAfterSeconds: retryAfter,
      },
    );
  }
  hits.push(now);
  buckets.set(id, hits);
  if (buckets.size > 50_000) {
    for (const [k, v] of buckets) if (v.every((t) => now - t >= windowMs)) buckets.delete(k);
  }
}

export function resetRateLimits() {
  buckets.clear();
}
