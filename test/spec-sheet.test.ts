import { beforeEach, describe, expect, it } from "vitest";
import { req, rpc, resetRateLimits } from "./helpers";
import { allCatalogs } from "../src/catalogs";
import { specSheet, PRICING_MODELS } from "../src/spec";

beforeEach(() => resetRateLimits());
const inner = (j: any) => JSON.parse(j.result.content[0].text);
const call = async (v: string, name: string, args: unknown = {}) =>
  inner((await (await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json()) as any);

describe("queryable spec sheet", () => {
  it("every kept provider exposes normalized spec fields", () => {
    for (const c of allCatalogs()) for (const p of c.providers) {
      const s = specSheet(c, p);
      expect(s.startingPriceMonthlyUsd === null || (typeof s.startingPriceMonthlyUsd === "number" && s.startingPriceMonthlyUsd >= 0), `${c.slug}/${p.id}`).toBe(true);
      expect(PRICING_MODELS).toContain(s.pricingModel);
      for (const k of ["freeTier", "apiSupport", "mcpSupport"] as const) expect([true, false, null]).toContain(s[k]);
      expect(Array.isArray(s.bestFor)).toBe(true);
    }
  });

  it("catalog.json includes the spec object and no destination or affiliate URLs", async () => {
    const body = await (await req("/portofcall-scraping/catalog.json")).text();
    const j = JSON.parse(body);
    for (const p of j.providers) expect(p.spec).toBeDefined();
    expect(body).not.toContain("destinationUrl");
    expect(body).not.toContain("affiliateUrlTemplate\":\"http");
  });

  it("cross-vertical /spec-sheet.json answers 'scraping API under $50/mo with a free tier' with handoff URLs", async () => {
    const r = await req("/spec-sheet.json?vertical=portofcall-scraping&maxPriceMonthlyUsd=50&freeTierOnly=true");
    expect(r.status).toBe(200);
    const j = (await r.json()) as any;
    expect(j.providers.map((p: any) => p.id).sort()).toEqual(["apify", "bright-data", "scrapingbee"]);
    for (const p of j.providers) {
      expect(p.human_handoff_url).toBe(`https://portofcall.example/portofcall-scraping/go/${p.id}?src=mcp`);
      expect(p.spec.freeTier).toBe(true);
      expect(p.spec.startingPriceMonthlyUsd).toBeLessThanOrEqual(50);
    }
    expect(JSON.stringify(j)).not.toMatch(/affiliateUrlTemplate|destinationUrl/);
  });

  it("maxPriceMonthlyUsd excludes unverified prices instead of guessing", async () => {
    const j = (await (await req("/spec-sheet.json?maxPriceMonthlyUsd=0")).json()) as any;
    for (const p of j.providers) expect(p.spec.startingPriceMonthlyUsd).toBe(0);
    const ids = j.providers.map((p: any) => p.id);
    expect(ids).not.toContain("n8n"); // priced in EUR, no USD price stored
    expect(ids).not.toContain("quaderno"); // currency not shown on official page
  });

  it("rejects malformed spec filters", async () => {
    expect((await req("/spec-sheet.json?maxPriceMonthlyUsd=cheap")).status).toBe(400);
    expect((await req("/spec-sheet.json?freeTierOnly=maybe")).status).toBe(400);
    expect((await req("/spec-sheet.json?vertical=portofcall-vpn")).status).toBe(400);
    const bad = (await (await rpc("/portofcall-scraping/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "filter_providers", arguments: { maxPriceMonthlyUsd: -1 } } })).json()) as any;
    expect(bad.error.code).toBe(-32602);
  });

  it("filter_providers supports spec-sheet filters and advertises them", async () => {
    const tl = (await (await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" })).json()) as any;
    const props = tl.result.tools.find((t: any) => t.name === "filter_providers").inputSchema.properties;
    for (const k of ["maxPriceMonthlyUsd", "freeTierOnly", "apiRequired", "mcpRequired", "bestFor"]) expect(props[k], k).toBeDefined();
    const r = await call("portofcall-devtools", "filter_providers", { mcpRequired: true, freeTierOnly: true, compact: false });
    const ids = r.providers.map((p: any) => p.id);
    expect(ids).toContain("elevenlabs");
    expect(ids).toContain("n8n");
    for (const p of r.providers) {
      expect(p.spec.mcpSupport).toBe(true);
      expect(p.spec.freeTier).toBe(true);
      expect(p.human_handoff_url).toMatch(/^https:\/\/portofcall\.example\/portofcall-devtools\/go\/[a-z0-9-]+\?src=mcp$/);
    }
    const wf = await call("portofcall-devtools", "filter_providers", { bestFor: "workflow automation", compact: false });
    expect(wf.providers.map((p: any) => p.id)).toEqual(["n8n"]);
  });

  it("full get_provider returns the spec object", async () => {
    const gp = await call("portofcall-scraping", "get_provider", { provider_id: "scrapingbee", compact: false });
    expect(gp.provider.spec.startingPriceMonthlyUsd).toBe(19);
    expect(gp.provider.spec.mcpUrl).toBe("https://mcp.scrapingbee.com/mcp");
    expect(gp.provider.human_handoff_url).toBe("https://portofcall.example/portofcall-scraping/go/scrapingbee?src=mcp");
  });

  it("new unmonetized entries are labeled honestly and carry no affiliate link", async () => {
    for (const [v, id] of [["portofcall-scraping", "scrapingbee"], ["portofcall-b2b-saas", "quaderno"]]) {
      const p = allCatalogs().find((c) => c.slug === v)!.providers.find((x) => x.id === id)!;
      expect(p.affiliateConfigured).toBe(false);
      expect(p.affiliateUrlTemplate).toBeNull();
      expect(p.factsNote).toContain("Port of Call earns no referral fee from this listing.");
      const out = await req(`/${v}/go/${id}/out?src=web`);
      expect(out.status).toBe(302);
      expect(out.headers.get("location")).toBe(p.destinationUrl);
    }
  });

  it("llms.txt and the agent card document the spec sheet", async () => {
    expect(await (await req("/llms.txt")).text()).toContain("/spec-sheet.json");
    const card = (await (await req("/.well-known/agent-card.json")).json()) as any;
    expect(card.skills.map((s: any) => s.id)).toContain("portofcall-spec-sheet");
    expect(card["x-portofcall"].spec_sheet).toBe("https://portofcall.example/spec-sheet.json");
  });
});
