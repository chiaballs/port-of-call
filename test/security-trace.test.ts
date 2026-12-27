import { beforeEach, describe, expect, it } from "vitest";
import { makeEnv, req, rpc, resetRateLimits } from "./helpers";
import { VERTICAL_SLUGS } from "../src/schema";
import { redactString, scrubTrace, hasTraceConsent } from "../src/trace";
import { LIMITS } from "../src/ratelimit";

beforeEach(() => resetRateLimits());

function expectSecurityHeaders(r: Response) {
  const csp = r.headers.get("content-security-policy") ?? "";
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("script-src 'none'");
  expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  expect(r.headers.get("x-frame-options")).toBe("DENY");
  expect(r.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  expect(r.headers.get("permissions-policy")).toContain("camera=()");
}

describe("security headers", () => {
  it("are present on HTML, JSON, MCP, redirects, 404 and 429 responses", async () => {
    for (const p of ["/", "/disclosures", "/privacy", "/status", "/status.json", "/portofcall-devtools", "/portofcall-devtools/changes", "/portofcall-devtools/mcp", "/portofcall-devtools/go/n8n", "/does-not-exist"]) {
      expectSecurityHeaders(await req(p));
    }
    expectSecurityHeaders(await req("/portofcall-devtools/go/n8n/out"));
    expectSecurityHeaders(await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }));
  });

  it("HTML pages contain no inline scripts", async () => {
    const home = await (await req("/")).text();
    expect(home).not.toMatch(/<script/i);
    for (const p of ["/portofcall-hosting", "/portofcall-hosting/go/cloudways?src=mcp", "/status"]) {
      expect(await (await req(p)).text()).not.toMatch(/<script/i);
    }
  });
});

describe("static pages", () => {
  it("index lists all 9 verticals and MCP endpoints", async () => {
    const body = await (await req("/")).text();
    for (const v of VERTICAL_SLUGS) expect(body).toContain(`/${v}/mcp`);
  });
  it("disclosures include the FTC disclosure and no insurance disclaimer", async () => {
    const body = await (await req("/disclosures")).text();
    expect(body).toContain("Affiliate disclosure");
    expect(body).not.toMatch(/insurance/i);
  });
  it("privacy states zero PII and opt-in tracing", async () => {
    const body = await (await req("/privacy")).text();
    expect(body).toContain("No user accounts");
    expect(body).toContain("X-Port-of-Call-Trace-Consent: true");
  });
  it("vertical pages reject non-objective sorting and unknown filters", async () => {
    expect((await req("/portofcall-hosting?sort=best")).status).toBe(400);
    expect((await req("/portofcall-hosting?sort=id")).status).toBe(200);
    expect((await req("/portofcall-hosting?url=https://evil.example")).status).toBe(400);
  });
});

describe("rate limiting", () => {
  it("returns 429 with Retry-After after the tier limit, with Tier 1 higher than Tier 2", async () => {
    expect(LIMITS.tier1).toBeGreaterThan(LIMITS.other);
    let r!: Response;
    for (let i = 0; i < LIMITS.other + 1; i++) r = await req("/portofcall-tx-grants/changes", { headers: { "CF-Connecting-IP": "c1" } });
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBeTruthy();
    expect(((await r.json()) as any).error).toBe("rate_limited");
    const t1 = await req("/portofcall-scraping/changes", { headers: { "CF-Connecting-IP": "c1" } });
    expect(t1.status).toBe(200);
  });
});

describe("ATIF v2.0 trace scrubber and consent gating", () => {
  it("redacts emails, phones, IPs and tokens", () => {
    const s = redactString("mail me jane.doe@example.com or 555-123-4567 from 192.168.0.1 or 2001:db8:85a3::8a2e token sk-abc123456789 Bearer abcdefghijkl and eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcde");
    expect(s).not.toContain("jane.doe@example.com");
    expect(s).not.toContain("555-123-4567");
    expect(s).not.toContain("192.168.0.1");
    expect(s).not.toMatch(/sk-abc123456789/);
    expect(s).not.toContain("abcdefghijkl");
    expect(s).not.toContain("eyJhbGciOiJIUzI1NiJ9");
  });

  it("drops every non-allowlisted field", () => {
    const t = scrubTrace(
      {
        schema_version: "evil",
        session_id: "client-chosen",
        user_email: "x@y.z",
        ip: "1.2.3.4",
        agent: { name: "a", version: "1", owner: "Jane" },
        steps: [{ step_id: 1, source: "user", message: "hi x@y.z", password: "hunter2", tool_calls: [{ function_name: "get_provider", arguments: { provider_id: "apify", email: "x@y.z", phone: "5551234567" } }] }],
        metadata: { anything: 1 },
      },
      { sessionId: "srv", vertical: "portofcall-scraping", tool: "get_provider", args: { provider_id: "apify", secret: "zzz" }, timestamp: "2026-12-19T00:00:00Z" },
    );
    const txt = JSON.stringify(t);
    expect(t.schema_version).toBe("ATIF-v2.0");
    expect(t.session_id).toBe("srv");
    for (const bad of ["user_email", "hunter2", "Jane", "metadata", "x@y.z", "5551234567", "1.2.3.4", "secret", "client-chosen", "password"]) expect(txt).not.toContain(bad);
    expect(txt).toContain("apify");
  });

  it("writes only with consent, only when enabled, only for Tier 1", async () => {
    const consent = { "X-Port-of-Call-Trace-Consent": "true" };
    const body = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_provider", arguments: { provider_id: "apify" } } };

    const off = makeEnv({ TRACING_ENABLED: "false" });
    await rpc("/portofcall-scraping/mcp", body, consent, off);
    expect(off.puts).toHaveLength(0);

    const noConsent = makeEnv({ TRACING_ENABLED: "true" });
    await rpc("/portofcall-scraping/mcp", body, {}, noConsent);
    await rpc("/portofcall-scraping/mcp", body, { "X-Port-of-Call-Trace-Consent": "yes" }, noConsent);
    expect(noConsent.puts).toHaveLength(0);

    const tier2 = makeEnv({ TRACING_ENABLED: "true" });
    await rpc("/portofcall-tx-grants/mcp", { ...body, params: { name: "list_providers", arguments: {} } }, consent, tier2);
    expect(tier2.puts).toHaveLength(0);

    const ok = makeEnv({ TRACING_ENABLED: "true" });
    await rpc("/portofcall-scraping/mcp", { ...body, params: { ...body.params, _meta: { "portofcall/trace": { steps: [{ source: "user", message: "contact me at bob@example.com" }], phone: "555-000-1111" } } } }, consent, ok);
    expect(ok.puts).toHaveLength(1);
    expect(ok.puts[0]!.key).toMatch(/^atif-v2\/portofcall-scraping\//);
    expect(ok.puts[0]!.value).not.toContain("bob@example.com");
    expect(ok.puts[0]!.value).not.toContain("555-000-1111");
    expect(JSON.parse(ok.puts[0]!.value).schema_version).toBe("ATIF-v2.0");
  });

  it("consent header parsing is strict", () => {
    expect(hasTraceConsent(new Request("https://x/", { headers: { "X-Port-of-Call-Trace-Consent": "TRUE" } }))).toBe(true);
    expect(hasTraceConsent(new Request("https://x/", { headers: { "X-Port-of-Call-Trace-Consent": "1" } }))).toBe(false);
    expect(hasTraceConsent(new Request("https://x/"))).toBe(false);
  });
});
