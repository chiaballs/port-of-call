/**
 * In-memory fixed-window rate limiter (per isolate). Keys are derived from the client IP but the IP
 * itself is never stored or logged: only a non-reversible hash is kept, and entries expire.
 * Tier 1 verticals get higher limits (repeat-agent incentives); Tier 2 / Extra get lower limits.
 */
export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfter: number;
}

export const LIMITS = {
  tier1: 120,
  other: 60,
  global: 240,
} as const;
export const WINDOW_MS = 60_000;

const buckets = new Map<string, { count: number; reset: number }>();

export function hashKey(input: string): string {
  // FNV-1a 64-bit-ish via two 32-bit hashes; not for security, only to avoid keeping raw IPs.
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return h1.toString(16) + h2.toString(16);
}

export function checkRateLimit(key: string, limit: number, now = Date.now()): RateLimitResult {
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    if (buckets.size > 20_000) buckets.clear();
  }
  let b = buckets.get(key);
  if (!b || b.reset <= now) {
    b = { count: 0, reset: now + WINDOW_MS };
    buckets.set(key, b);
  }
  b.count++;
  const allowed = b.count <= limit;
  return { allowed, limit, remaining: Math.max(0, limit - b.count), retryAfter: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
}

export function resetRateLimits() {
  buckets.clear();
}
