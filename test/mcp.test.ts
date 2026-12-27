import { beforeEach, describe, expect, it } from "vitest";
import { req, rpc, resetRateLimits, makeEnv } from "./helpers";
import { VERTICAL_SLUGS } from "../src/schema";

beforeEach(() => resetRateLimits());

const O = "https://portofcall.example";

describe("MCP endpoints for all 9 verticals", () => {
  it.each([...VERTICAL_SLUGS])("GET /%s/mcp returns endpoint info", async (v) => {
    const r = await req(`/${v}/mcp`);
    expect(r.status).toBe(200);
    const j = (await r.json()) as Record<string, unknown>;
    expect(j.name).toBe(v);
    expect(j.transport).toBe("streamable-http");
    expect(j).toHaveProperty("last_verified");
  });

  it.each([...VERTICAL_SLUGS])("POST /%s/mcp initialize, tools/list, tools/call", async (v) => {
    const init = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    expect(init.status).toBe(200);
    const ij = (await init.json()) as any;
    expect(ij.result.protocolVersion).toBe("2025-03-26");
    expect(ij.result.serverInfo.name).toBe(v);

    const list = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 2, method: "tools/list" });
    const lj = (await list.json()) as any;
    expect(lj.result.tools.map((t: any) => t.name).sort()).toEqual(["compare_providers", "filter_providers", "get_changes", "get_provider", "list_providers", "match_constraints", "report_dead_link", "request_missing_category"]);

    const call = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_providers", arguments: {} } });
    const cj = (await call.json()) as any;
    expect(cj.result.isError).toBe(false);
    const sc = JSON.parse(cj.result.content[0].text);
    expect(sc.v).toBe(v);
    expect(typeof sc.handoff_summary).toBe("string");
    expect(cj.result.structuredContent).toBeUndefined(); // compact default: payload sent once
    const full = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "list_providers", arguments: { compact: false } } });
    const fs = ((await full.json()) as any).result.structuredContent;
    for (const p of fs.providers) {
      expect(p.human_handoff_url).toBe(`${O}/${v}/go/${p.id}?src=mcp`);
      expect(p).not.toHaveProperty("destinationUrl");
      expect(JSON.stringify(p)).not.toMatch(/affiliateUrlTemplate/);
    }
    const text = JSON.stringify(cj);
    expect(text).not.toMatch(/affiliateUrlTemplate/);

    const ch = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "get_changes", arguments: {} } });
    expect(JSON.parse(((await ch.json()) as any).result.content[0].text).feed.v).toBeGreaterThan(0);
  });

  it("handles notifications with 202 and unknown methods with -32601", async () => {
    const n = await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", method: "notifications/initialized" });
    expect(n.status).toBe(202);
    const u = await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 9, method: "no_such/method" });
    expect(((await u.json()) as any).error.code).toBe(-32601);
  });

  it("rejects non-JSON content types and malformed JSON", async () => {
    expect((await req("/portofcall-devtools/mcp", { method: "POST", body: "x" })).status).toBe(415);
    const bad = await req("/portofcall-devtools/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
    expect(bad.status).toBe(400);
  });

  it("get_provider returns facts + handoff; unknown provider is a tool error", async () => {
    const r = await rpc("/portofcall-scraping/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_provider", arguments: { provider_id: "apify" } } });
    const sc = JSON.parse(((await r.json()) as any).result.content[0].text);
    expect(sc.id).toBe("apify");
    expect(sc.human_handoff_url).toBe(`${O}/portofcall-scraping/go/apify?src=mcp`);
    const full = await rpc("/portofcall-scraping/mcp", { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_provider", arguments: { provider_id: "apify", compact: false } } });
    const fsc = ((await full.json()) as any).result.structuredContent;
    expect(fsc.provider.human_handoff_url).toBe(`${O}/portofcall-scraping/go/apify?src=mcp`);
    expect(fsc.handoff_summary).toContain(`${O}/portofcall-scraping/go/apify?src=mcp`);
    const u = await rpc("/portofcall-scraping/mcp", { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "get_provider", arguments: { provider_id: "nope" } } });
    expect(((await u.json()) as any).result.isError).toBe(true);
  });
});

describe("handoff_summary", () => {
  it("compact: lists provider names (in p) and the handoff path pattern", async () => {
    const r = await rpc("/portofcall-hosting/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_providers", arguments: {} } });
    const sc = JSON.parse(((await r.json()) as any).result.content[0].text);
    expect(sc.p.length).toBe(13); // 5 original listings + 8 cloud/app hosts added 2026-12-22
    // Compact portofcall-hosting entries are bare provider ids, to stay within the 200-token budget.
    for (const entry of sc.p) {
      expect(typeof entry).toBe("string");
      expect(entry).toMatch(/^[a-z0-9-]+$/);
    }
    expect(sc.handoff_summary).toContain("/portofcall-hosting/go/<id>?src=mcp");
  });

  it("full mode: pre-formatted markdown with one clickable handoff link per provider, no affiliate URLs", async () => {
    const r = await rpc("/portofcall-hosting/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_providers", arguments: { compact: false } } });
    const sc = ((await r.json()) as any).result.structuredContent;
    const links = [...sc.handoff_summary.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map((m: any) => m[1]);
    expect(links).toHaveLength(sc.providers.length);
    for (const l of links) expect(l).toMatch(/^https:\/\/portofcall\.example\/portofcall-hosting\/go\/[a-z0-9-]+\?src=mcp$/);
    expect(sc.handoff_summary).not.toMatch(/liquidweb\.com|cloudways\.com/);
  });

  it("is present for filter_providers and states when nothing is listed", async () => {
    const f = await rpc("/portofcall-llc-formation/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "filter_providers", arguments: { category: "formation-service", compact: false } } });
    const sc = ((await f.json()) as any).result.structuredContent;
    expect(sc.count).toBe(3);
    expect(sc.handoff_summary).toContain("/portofcall-llc-formation/go/zenbusiness?src=mcp");
    const d = await rpc("/portofcall-llc-formation/mcp", { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "filter_providers", arguments: { category: "no-such-category" } } });
    const ds = JSON.parse(((await d.json()) as any).result.content[0].text);
    expect(ds.n).toBe(0);
    expect(ds.handoff_summary).toMatch(/No providers listed/);
  });
});


describe("demand-signal tools (zero PII)", () => {
  it("report_dead_link accepts a listed provider + reason enum and logs to Analytics Engine", async () => {
    const env = makeEnv();
    const r = await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "report_dead_link", arguments: { provider_id: "n8n", reason: "not_found" } } }, {}, env);
    const sc = JSON.parse(((await r.json()) as any).result.content[0].text);
    expect(sc.accepted).toBe(true);
    const sig = env.points.filter((p: any) => p.blobs[0] === "signal_dead_link") as any[];
    expect(sig).toHaveLength(1);
    expect(sig[0].blobs[2]).toBe("n8n:not_found");
    expect(JSON.stringify(env.points)).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });

  it("report_dead_link rejects unknown providers, invalid reasons and free text", async () => {
    const env = makeEnv();
    const bad = [
      { provider_id: "nope", reason: "not_found" },
      { provider_id: "n8n", reason: "because" },
      { provider_id: "n8n", reason: "not_found", comment: "call me at 555" },
      { provider_id: "n8n" },
    ];
    for (const arguments_ of bad) {
      const r = await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "report_dead_link", arguments: arguments_ } }, {}, env);
      const j = (await r.json()) as any;
      expect(j.error || j.result.isError).toBeTruthy();
    }
    expect(env.points.filter((p: any) => p.blobs[0] === "signal_dead_link")).toHaveLength(0);
  });

  it("request_missing_category accepts short slugs and rejects PII-like or free-text input", async () => {
    const env = makeEnv();
    const ok = await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "request_missing_category", arguments: { category_slug: "observability", kind: "category" } } }, {}, env);
    expect(JSON.parse(((await ok.json()) as any).result.content[0].text).accepted).toBe(true);
    expect((env.points.filter((p: any) => p.blobs[0] === "signal_missing_category") as any[])[0].blobs[2]).toBe("observability:category");
    for (const a of [
      { category_slug: "jane@example.com" },
      { category_slug: "call 555 123 4567" },
      { category_slug: "5551234567" },
      { category_slug: "a".repeat(41) },
      { category_slug: "CRM Tools" },
      { category_slug: "crm", note: "my email is x" },
      { category_slug: "crm", kind: "other" },
    ]) {
      const r = await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "request_missing_category", arguments: a } }, {}, env);
      expect(((await r.json()) as any).error?.code, JSON.stringify(a)).toBe(-32602);
    }
    expect(env.points.filter((p: any) => p.blobs[0] === "signal_missing_category")).toHaveLength(1);
  });
});

describe("insurance directory is removed", () => {
  it("returns 404 for insurance MCP and pages", async () => {
    for (const p of ["/portofcall-insurance", "/portofcall-insurance/mcp", "/portofcall-insurance/catalog.json"]) {
      expect((await req(p)).status, p).toBe(404);
    }
  });

  it("rejects state filters on active verticals without naming a removed directory", async () => {
    const o = await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "filter_providers", arguments: { state: "TX" } } });
    const t = await o.text();
    expect(t).toContain("-32602");
    expect(t).not.toMatch(/insurance/i);
  });
});
