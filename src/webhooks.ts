/**
 * Free change-notification webhook subscriptions.
 *
 * Security model:
 * - POST /<vertical>/webhooks only VALIDATES and STORES a subscription. It never performs any
 *   outbound request, DNS lookup over HTTP, or fetch of the subscriber URL (zero SSRF surface at
 *   request time).
 * - Subscriber URLs must be https, public DNS hostnames (no IP literals), no credentials, default
 *   port only, and not localhost / internal / metadata names.
 * - Delivery happens only in an offline/scheduled helper (dispatchWebhooks) that is NOT wired to any
 *   cron trigger in wrangler.toml. It re-validates every URL, refuses redirects, signs payloads with
 *   HMAC-SHA256, and uses a timeout. Residual risk: DNS rebinding between validation and delivery is
 *   mitigated only by hostname rules; review before enabling a cron trigger.
 * - Management uses a random subscription secret returned once; only its SHA-256 hash is stored.
 */

export interface R2WebhooksLike {
  put(key: string, value: string, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ text(): Promise<string> } | null>;
  delete(key: string): Promise<void>;
  list(opts?: { prefix?: string; limit?: number; cursor?: string }): Promise<{ objects: { key: string }[]; truncated?: boolean; cursor?: string }>;
}

export const MAX_WEBHOOK_BODY_BYTES = 2048;
const MAX_URL_LENGTH = 512;

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".intranet", ".lan", ".home", ".corp", ".localdomain", ".arpa"];
const BLOCKED_HOSTS = new Set(["localhost", "metadata", "metadata.google.internal", "instance-data", "kubernetes", "kubernetes.default", "kubernetes.default.svc"]);

function isIpv4Literal(h: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || /^\d+$/.test(h) || /^0x[0-9a-f]+$/i.test(h);
}

export function validateWebhookUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_URL_LENGTH) return { ok: false, error: "url must be a string of at most 512 characters" };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, error: "url is not a valid URL" };
  }
  if (u.protocol !== "https:") return { ok: false, error: "url must use https" };
  if (u.username || u.password) return { ok: false, error: "url must not contain credentials" };
  if (u.port && u.port !== "443") return { ok: false, error: "url must use the default https port" };
  if (u.hash) return { ok: false, error: "url must not contain a fragment" };
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") || host.includes(":")) return { ok: false, error: "IP literal hosts are not allowed" };
  if (isIpv4Literal(host)) return { ok: false, error: "IP literal hosts are not allowed (including private, loopback, link-local and metadata addresses)" };
  if (!host.includes(".")) return { ok: false, error: "host must be a public fully-qualified domain name" };
  if (BLOCKED_HOSTS.has(host) || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) return { ok: false, error: "localhost, internal and metadata hosts are not allowed" };
  if (!/^[a-z0-9.-]+$/.test(host) || host.split(".").some((l) => l.length === 0 || l.length > 63 || l.startsWith("-") || l.endsWith("-"))) return { ok: false, error: "invalid host" };
  if (!/\.[a-z]{2,}$/.test(host)) return { ok: false, error: "host must end with a public top-level domain" };
  return { ok: true, url: u.toString() };
}

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomSecret(): string {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export interface StoredSubscription {
  id: string;
  vertical: string;
  url: string;
  secret_hash: string;
  created: string;
  since_version: number;
}

export async function createSubscription(bucket: R2WebhooksLike, vertical: string, url: string, sinceVersion: number) {
  const id = crypto.randomUUID();
  const secret = randomSecret();
  const sub: StoredSubscription = { id, vertical, url, secret_hash: await sha256Hex(secret), created: new Date().toISOString(), since_version: sinceVersion };
  await bucket.put(`webhooks/${vertical}/${id}.json`, JSON.stringify(sub), { httpMetadata: { contentType: "application/json" } });
  return { id, secret, sub };
}

export async function deleteSubscription(bucket: R2WebhooksLike, vertical: string, id: string, secret: string): Promise<"deleted" | "not_found" | "forbidden"> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return "not_found";
  const obj = await bucket.get(`webhooks/${vertical}/${id}.json`);
  if (!obj) return "not_found";
  const sub = JSON.parse(await obj.text()) as StoredSubscription;
  if (sub.secret_hash !== (await sha256Hex(secret))) return "forbidden";
  await bucket.delete(`webhooks/${vertical}/${id}.json`);
  return "deleted";
}

export async function signPayload(secret: string, body: string, timestamp: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifySignature(secret: string, body: string, timestamp: string, signature: string): Promise<boolean> {
  const expected = await signPayload(secret, body, timestamp);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

export interface DispatchResult {
  id: string;
  status: "delivered" | "failed" | "skipped_invalid_url" | "skipped_no_change";
  http_status?: number;
}

/**
 * Offline / scheduled dispatch helper. NOT called from request handling and not wired to cron.
 * `fetchImpl` is injectable for tests. Payloads are compact change notices (<50 tokens of feed data).
 */
export async function dispatchWebhooks(
  bucket: R2WebhooksLike,
  signingSecret: string,
  vertical: { slug: string; version: number; feedBody: string },
  fetchImpl: typeof fetch = fetch,
  maxDeliveries = 50,
): Promise<DispatchResult[]> {
  const results: DispatchResult[] = [];
  const listed = await bucket.list({ prefix: `webhooks/${vertical.slug}/`, limit: maxDeliveries });
  for (const o of listed.objects) {
    const obj = await bucket.get(o.key);
    if (!obj) continue;
    const sub = JSON.parse(await obj.text()) as StoredSubscription;
    if (vertical.version <= sub.since_version) {
      results.push({ id: sub.id, status: "skipped_no_change" });
      continue;
    }
    if (!validateWebhookUrl(sub.url).ok) {
      results.push({ id: sub.id, status: "skipped_invalid_url" });
      continue;
    }
    const body = JSON.stringify({ vertical: vertical.slug, subscription: sub.id, feed: JSON.parse(vertical.feedBody) });
    const ts = Math.floor(Date.now() / 1000).toString();
    const sig = await signPayload(signingSecret, body, ts);
    try {
      const res = await fetchImpl(sub.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Port-of-Call-Timestamp": ts, "X-Port-of-Call-Signature": `sha256=${sig}`, "User-Agent": "Port of Call-Webhook/0.1" },
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
      });
      results.push({ id: sub.id, status: res.status >= 200 && res.status < 300 ? "delivered" : "failed", http_status: res.status });
    } catch {
      results.push({ id: sub.id, status: "failed" });
    }
  }
  return results;
}
