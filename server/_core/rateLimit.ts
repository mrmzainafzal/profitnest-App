/**
 * Minimal in-memory sliding-window rate limiter.
 *
 * This is a defense-in-depth layer against runaway/malicious clients on
 * money-sensitive mutations (deposit/withdrawal/investment submissions, proof
 * uploads, admin approvals). It is enforced in production and can be force-
 * enabled locally with ENABLE_RATE_LIMITING=1. Buckets live in the process
 * only, so limits are per-process — deploy a reverse-proxy or Redis-based
 * limiter in front of a multi-instance production deployment.
 */

import { ENV } from "./env";

function isEnabled(): boolean {
  return ENV.isProduction || process.env.ENABLE_RATE_LIMITING === "1";
}

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const DEFAULT_WINDOW_MS = 60_000;

const sweep = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}, DEFAULT_WINDOW_MS);
sweep.unref?.();

/**
 * Record one hit for `key`. Returns true when the caller exceeds `limit`
 * hits within the window. A fresh window always starts at count 1.
 */
export function rateLimitHit(key: string, limit: number, windowMs = DEFAULT_WINDOW_MS): boolean {
  if (!isEnabled()) {
    return false;
  }

  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }

  bucket.count += 1;
  return bucket.count > limit;
}