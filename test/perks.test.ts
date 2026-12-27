import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { makeEnv, req, rpc, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";
import { VERTICAL_SLUGS } from "../src/schema";
import { allCatalogs } from "../src/catalogs";
import { validateWebhookUrl, signPayload, verifySignature, dispatchWebhooks } from "../src/webhooks";
import { LIMITS } from "../src/ratelimit";

beforeEach(() => resetRateLimits());

const inner = (j: any) => JSON.parse(j.result.content[0].text);
const call = async (v: string, name: string, args: unknown = {}, headers: Record<string, string> = {}, env = makeEnv()) =>
  (await (await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, headers, env)).json()) as any;

describe("compact MCP mode (default, zero-auth, sub-200 tokens)", () => {
  it.each([...VERTICAL_SLUGS])("%s list/filter/get compact responses are < 200 estimated tokens", async (v) => {
    for (const name of ["list_providers", "filter_providers"]) {
      const res = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } });
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(countTokens(text), `${v} ${name}`).toBeLessThan(200);
    }
    const c = allCatalogs().find((x) => x.slug === v)!;
    for (const p of c.providers) {
      const res = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_provider", arguments: { provider_id: p.id } } });
      expect(countTokens(await res.text()), `${v} ${p.id}`).toBeLessThan(200);
    }
  });

  it("requires no auth headers and compact:false returns full structured facts", async () => {
    const j = await call("portofcall-scraping", "list_providers", { compact: false });
    expect(j.result.structuredContent.providers.length).toBe(3);
    const bad = await call("portofcall-scraping", "list_providers", { compact: "yes" });
    expect(bad.error.code).toBe(-32602);
  });
});

describe("liveness timestamps and fallbacks", () => {
  it.each([...VERTICAL_SLUGS])("%s includes last_verified and liveness", async (v) => {
    const sc = inner(await call(v, "list_providers"));
    expect(sc).toHaveProperty("last_verified");
    expect(sc).toHaveProperty("liveness");
    const c = allCatalogs().find((x) => x.slug === v)!;
    if (c.providers.length) {
      // Liveness is the last recorded catalog result, not a wall-clock refresh.
      // Several verticals were recorded as degraded on 2026-12-25.
      expect(sc.liveness).toBe(c.liveness);
      expect(["ok", "degraded"]).toContain(sc.liveness);
      expect(sc.last_verified).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
    }
  });

  it("non-neutral verticals include same-category alphabetical fallback alternatives when peers exist", async () => {
    const vpnGet = inner(await call("portofcall-devtools", "get_provider", { provider_id: "elevenlabs" }));
    expect(vpnGet.fallbacks).toEqual(["botpress", "devs-ai"]);
    expect(vpnGet.fallback_basis).toBe("same_category_alphabetical");
    const dtGet = inner(await call("portofcall-devtools", "get_provider", { provider_id: "botpress" }));
    expect(dtGet.fallbacks).toEqual(["devs-ai", "elevenlabs"]);
    expect(dtGet.fallback_basis).toBe("same_category_alphabetical");
    // Single-provider category omits fallbacks
    const solo = inner(await call("portofcall-hosting", "get_provider", { provider_id: "liquid-web" }));
    expect(solo.fallbacks).toBeUndefined();
    // Neutral tx-grants omits fallbacks
    const tx = inner(await call("portofcall-tx-grants", "get_provider", { provider_id: "grants-gov" }));
    expect(tx.fallbacks).toBeUndefined();
    const full = (await call("portofcall-devtools", "get_provider", { provider_id: "elevenlabs", compact: false })).result.structuredContent;
    expect(full.fallbacks.map((f: any) => f.rank)).toEqual([2, 3]);
    expect(full.fallback_basis).toBe("same_category_alphabetical");
  });

  it("tx-grants never includes fallbacks or ranking, compact or full", async () => {
    for (const compact of [true, false]) {
      for (const [name, args] of [["list_providers", {}], ["filter_providers", {}], ["get_provider", { provider_id: "grants-gov" }]] as const) {
        const j = await call("portofcall-tx-grants", name, { ...args, compact });
        const txt = JSON.stringify(j);
        expect(txt).not.toMatch(/fallback|"rank"|ranked/i);
      }
    }
  });

  it("status page and JSON expose liveness and last_verified per vertical", async () => {
    const j = (await (await req("/status.json")).json()) as any;
    expect(j.verticals).toHaveLength(7);
    for (const v of j.verticals) {
      expect(v).toHaveProperty("last_verified");
      expect(v).toHaveProperty("liveness");
    }
    const h = await req("/status");
    expect(h.headers.get("content-type")).toMatch(/text\/html/);
    const body = await h.text();
    expect(body).toContain("Last verified");
    for (const v of VERTICAL_SLUGS) expect(body).toContain(`/${v}`);
    const vpage = await (await req("/portofcall-hosting")).text();
    expect(vpage).toContain("Last verified:");
  });
});

describe("changes feed ?since=", () => {
  it.each([...VERTICAL_SLUGS])("%s supports version and ISO since, stays < 50 tokens", async (v) => {
    for (const q of ["", "?since=0", "?since=1", "?since=99", "?since=2026-12-18", "?since=2026-12-19", "?since=2026-12-01T00:00:00Z", "?since=2027-01-01T00:00:00%2B00:00"]) {
      const r = await req(`/${v}/changes${q}`);
      expect(r.status, q).toBe(200);
      const body = await r.text();
      expect(new TextEncoder().encode(body).length).toBeLessThan(50);
      expect(countTokens(body)).toBeLessThan(50);
      expect(JSON.parse(body)).toHaveProperty("v");
    }
    expect(JSON.parse(await (await req(`/${v}/changes?since=99`)).text()).s).toBe("none");
    expect(JSON.parse(await (await req(`/${v}/changes?since=2027-01-01`)).text()).s).toBe("none");
    expect(JSON.parse(await (await req(`/${v}/changes?since=2026-12-01`)).text()).s).not.toBe("none");
    for (const bad of ["yesterday", "2026-13-40", "-1", "1.5", "<script>"]) {
      expect((await req(`/${v}/changes?since=${encodeURIComponent(bad)}`)).status, bad).toBe(400);
    }
  });
});

function memBucket() {
  const store = new Map<string, string>();
  return {
    store,
    put: async (k: string, v: string) => void store.set(k, v),
    get: async (k: string) => (store.has(k) ? { text: async () => store.get(k)! } : null),
    delete: async (k: string) => void store.delete(k),
    list: async (o?: { prefix?: string }) => ({ objects: [...store.keys()].filter((k) => k.startsWith(o?.prefix ?? "")).map((key) => ({ key })) }),
  };
}

describe("webhook subscriptions (SSRF-hardened, no outbound fetch)", () => {
  it("rejects unsafe URLs", () => {
    for (const u of [
      "http://example.com/hook",
      "https://localhost/hook",
      "https://localhost./hook",
      "https://foo.localhost/x",
      "https://127.0.0.1/hook",
      "https://10.0.0.1/hook",
      "https://192.168.1.1/hook",
      "https://172.16.0.1/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://0x7f000001/hook",
      "https://2130706433/hook",
      "https://[::1]/hook",
      "https://[fd00::1]/hook",
      "https://metadata.google.internal/",
      "https://service.internal/hook",
      "https://printer.local/hook",
      "https://user:pass@example.com/hook",
      "https://example.com:8443/hook",
      "https://intranet/hook",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "https://example.com/hook#frag",
    ]) expect(validateWebhookUrl(u).ok, u).toBe(false);
    expect(validateWebhookUrl("https://hooks.example.com/portofcall").ok).toBe(true);
  });

  it("stores a valid subscription in R2 without any outbound fetch", async () => {
    const bucket = memBucket();
    const env = makeEnv({ WEBHOOK_BUCKET: bucket as any });
    const origFetch = globalThis.fetch;
    let fetched = 0;
    globalThis.fetch = (async () => {
      fetched++;
      throw new Error("outbound fetch attempted");
    }) as any;
    try {
      const r = await req("/portofcall-hosting/webhooks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://hooks.example.com/portofcall" }) }, env);
      expect(r.status).toBe(201);
      const j = (await r.json()) as any;
      expect(j.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(j.secret).toMatch(/^[0-9a-f]{48}$/);
      expect(bucket.store.size).toBe(1);
      const stored = JSON.parse([...bucket.store.values()][0]!);
      expect(stored.url).toBe("https://hooks.example.com/portofcall");
      expect(JSON.stringify(stored)).not.toContain(j.secret);

      const bad = await req("/portofcall-hosting/webhooks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://169.254.169.254/" }) }, env);
      expect(bad.status).toBe(400);
      expect(bucket.store.size).toBe(1);
      const extra = await req("/portofcall-hosting/webhooks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://hooks.example.com/x", email: "a@b.c" }) }, env);
      expect(extra.status).toBe(400);

      expect((await req(`/portofcall-hosting/webhooks/${j.id}`, { method: "DELETE", headers: { "X-Port-of-Call-Webhook-Secret": "wrong" } }, env)).status).toBe(403);
      expect((await req(`/portofcall-hosting/webhooks/${j.id}`, { method: "DELETE", headers: { "X-Port-of-Call-Webhook-Secret": j.secret } }, env)).status).toBe(204);
      expect(bucket.store.size).toBe(0);
    } finally {
      globalThis.fetch = origFetch;
    }
    expect(fetched).toBe(0);
  });

  it("returns 503 when no bucket is bound", async () => {
    const env = makeEnv({ TRACE_BUCKET: undefined });
    const r = await req("/portofcall-devtools/webhooks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "https://hooks.example.com/x" }) }, env);
    expect(r.status).toBe(503);
  });

  it("dispatch helper signs with HMAC, skips unchanged and invalid URLs", async () => {
    const bucket = memBucket();
    await bucket.put("webhooks/portofcall-devtools/a.json", JSON.stringify({ id: "a", vertical: "portofcall-devtools", url: "https://hooks.example.com/a", secret_hash: "x", created: "", since_version: 1 }));
    await bucket.put("webhooks/portofcall-devtools/b.json", JSON.stringify({ id: "b", vertical: "portofcall-devtools", url: "https://127.0.0.1/b", secret_hash: "x", created: "", since_version: 0 }));
    await bucket.put("webhooks/portofcall-devtools/c.json", JSON.stringify({ id: "c", vertical: "portofcall-devtools", url: "https://hooks.example.com/c", secret_hash: "x", created: "", since_version: 5 }));
    const seen: { url: string; headers: Record<string, string>; body: string }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      seen.push({ url, headers: init.headers as Record<string, string>, body: init.body as string });
      expect(init.redirect).toBe("manual");
      return new Response("ok", { status: 200 });
    }) as any;
    const res = await dispatchWebhooks(bucket as any, "test-signing-secret", { slug: "portofcall-devtools", version: 2, feedBody: '{"v":2,"d":"20261219","s":"x"}' }, fake);
    expect(res.find((r) => r.id === "a")!.status).toBe("delivered");
    expect(res.find((r) => r.id === "b")!.status).toBe("skipped_invalid_url");
    expect(res.find((r) => r.id === "c")!.status).toBe("skipped_no_change");
    expect(seen).toHaveLength(1);
    const sig = seen[0]!.headers["X-Port-of-Call-Signature"]!.replace("sha256=", "");
    expect(await verifySignature("test-signing-secret", seen[0]!.body, seen[0]!.headers["X-Port-of-Call-Timestamp"]!, sig)).toBe(true);
    expect(await verifySignature("other", seen[0]!.body, seen[0]!.headers["X-Port-of-Call-Timestamp"]!, sig)).toBe(false);
    expect(await signPayload("s", "b", "1")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("worker source performs no outbound fetch except static assets", () => {
    const files = ["index", "webhooks", "mcp", "trace", "redirect", "status"];
    for (const f of files) {
      const src = readFileSync(`src/${f}.ts`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\.fetch\(/g, ".assetFetch(");
      const calls = [...src.matchAll(/(?<![\w.])fetch\(/g)];
      if (f === "index") expect(src.replace(/async fetch\(req/, "").replace(/\{ fetch\(req/, "")).not.toMatch(/(?<![\w.])fetch\(/);
      else if (f !== "webhooks") expect(calls.length, f).toBe(0);
    }
    expect(readFileSync("src/index.ts", "utf8")).not.toMatch(/dispatchWebhooks/);
  });
});

describe("opt-in tracing perks", () => {
  const consent = { "X-Port-of-Call-Trace-Consent": "true" };

  it("reflects standard and boosted X-RateLimit-Limit headers (10x for consenting Tier 1)", async () => {
    const env = makeEnv({ TRACING_ENABLED: "true" });
    const std = await rpc("/portofcall-scraping/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, {}, env);
    expect(std.headers.get("x-ratelimit-limit")).toBe(String(LIMITS.tier1));
    expect(std.headers.get("x-ratelimit-tier")).toBe("standard");
    const boosted = await rpc("/portofcall-scraping/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, consent, env);
    expect(Number(boosted.headers.get("x-ratelimit-limit"))).toBe(LIMITS.tier1 * 10);
    expect(boosted.headers.get("x-ratelimit-tier")).toBe("trace-consent");
    const t2 = await rpc("/portofcall-tx-grants/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, consent, env);
    expect(t2.headers.get("x-ratelimit-limit")).toBe(String(LIMITS.other));
    const off = await rpc("/portofcall-scraping/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, consent, makeEnv({ TRACING_ENABLED: "false" }));
    expect(off.headers.get("x-ratelimit-limit")).toBe(String(LIMITS.tier1));
  });

  it("includes non-PII peer_benchmarks only for consenting Tier 1 callers and writes a scrubbed trace", async () => {
    const env = makeEnv({ TRACING_ENABLED: "true" });
    const no = inner(await call("portofcall-scraping", "list_providers", {}, {}, env));
    expect(no.peer_benchmarks).toBeUndefined();
    const yes = inner(await call("portofcall-scraping", "list_providers", {}, consent, env));
    expect(yes.peer_benchmarks.status).toBe("insufficient_data");
    expect(env.puts).toHaveLength(1);
    const t2 = inner(await call("portofcall-tx-grants", "list_providers", {}, consent, env));
    expect(t2.peer_benchmarks).toBeUndefined();
  });

  it("boosted limit allows more than the standard Tier 1 limit", async () => {
    const env = makeEnv({ TRACING_ENABLED: "true" });
    let last = 0;
    for (let i = 0; i < LIMITS.tier1 + 5; i++) {
      last = (await rpc("/portofcall-hosting/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, { ...consent, "CF-Connecting-IP": "perk-client" }, env)).status;
    }
    expect(last).toBe(200);
    resetRateLimits();
    for (let i = 0; i < LIMITS.tier1 + 5; i++) {
      last = (await rpc("/portofcall-hosting/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, { "CF-Connecting-IP": "std-client" }, env)).status;
    }
    expect(last).toBe(429);
  });
});

describe("starter skill templates", () => {
  it("exist and reference Port of Call authless MCP endpoints and handoff rules", () => {
    for (const s of ["llc-startup-launch", "scraping-hosting-compare"]) {
      const p = `templates/skills/${s}/SKILL.md`;
      expect(existsSync(p)).toBe(true);
      const t = readFileSync(p, "utf8");
      expect(t).toMatch(/\/portofcall-[a-z-]+\/mcp/);
      expect(t).toMatch(/src=mcp/);
      expect(t).toMatch(/prefetch/);
    }
  });
});
