import worker, { type Env } from "../src/index";
import { resetRateLimits } from "../src/ratelimit";

export const UA = "Mozilla/5.0 (X11; Linux x86_64) TestBrowser/1.0";

export function makeEnv(extra: Partial<Env> = {}): Env & { points: unknown[]; puts: { key: string; value: string }[] } {
  const points: unknown[] = [];
  const puts: { key: string; value: string }[] = [];
  return {
    ANALYTICS: { writeDataPoint: (p) => void points.push(p) },
    TRACE_BUCKET: { put: async (key: string, value: string) => void puts.push({ key, value }) },
    ...extra,
    points,
    puts,
  };
}

export async function req(path: string, init: RequestInit = {}, env: Env = makeEnv()): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("User-Agent")) headers.set("User-Agent", UA);
  return worker.fetch(new Request(`https://portofcall.example${path}`, { ...init, headers }), env);
}

export function rpc(path: string, body: unknown, headers: Record<string, string> = {}, env?: Env) {
  return req(path, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify(body) }, env);
}

export { resetRateLimits };

export const SECURITY = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
};
