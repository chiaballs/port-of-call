import { beforeEach, describe, expect, it } from "vitest";
import { req, rpc, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";
import { VERTICAL_SLUGS, validateCatalog } from "../src/schema";
import { getCatalog } from "../src/catalogs";

beforeEach(() => resetRateLimits());

const call = async (v: string, name: string, args: unknown = {}) =>
  (await (await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json()) as any;

describe("Phase 1: catalog.json URL hygiene", () => {
  it.each([...VERTICAL_SLUGS])("/%s/catalog.json strips destinationUrl and exposes official_site_host", async (v) => {
    const r = await req(`/${v}/catalog.json`);
    expect(r.status).toBe(200);
    const body = await r.text();
    expect(body).not.toContain("destinationUrl");
    expect(body).not.toContain("affiliateUrlTemplate");
    const j = JSON.parse(body) as any;
    expect(j.providers.length).toBeGreaterThan(0);
    for (const p of j.providers) {
      expect(p).not.toHaveProperty("destinationUrl");
      expect(typeof p.official_site_host).toBe("string");
      expect(p.official_site_host).toContain(".");
      expect(p.official_site_host).not.toMatch(/^https?:\/\//);
    }
  });
});

describe("Phase 1: MCP handoff notices, inputSchema & same-category fallbacks", () => {
  it("filter_providers and compare_providers include no-prefetch handoff notice and expose compact in inputSchema", async () => {
    const tl = (await (await rpc("/portofcall-llc-formation/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" })).json()) as any;
    const byName = Object.fromEntries(tl.result.tools.map((t: any) => [t.name, t]));
    for (const name of ["list_providers", "get_provider", "filter_providers", "compare_providers"]) {
      expect(byName[name].description, name).toMatch(/do not prefetch/i);
      expect(byName[name].inputSchema.properties.compact?.type, name).toBe("boolean");
    }
    expect(byName.list_providers.inputSchema.properties.readiness?.type).toBe("boolean");
    expect(byName.filter_providers.inputSchema.properties.readiness?.type).toBe("boolean");
  });

  it("compact responses include handoff_notice and human_handoff_url", async () => {
    const lp = JSON.parse((await call("portofcall-llc-formation", "list_providers")).result.content[0].text);
    expect(lp.handoff_notice).toMatch(/no prefetch/i);
    const gp = JSON.parse((await call("portofcall-llc-formation", "get_provider", { provider_id: "zenbusiness" })).result.content[0].text);
    expect(gp.human_handoff_url).toBe("https://portofcall.example/portofcall-llc-formation/go/zenbusiness?src=mcp");
    expect(gp.handoff_notice).toMatch(/no prefetch/i);
    expect(gp.fallbacks).toEqual(["legalzoom", "tailor-brands"]);
    expect(gp.fallback_basis).toBe("same_category_alphabetical");
  });

  it("fallbacks never cross categories and are disabled on insurance and tx-grants", async () => {
    const zen = JSON.parse((await call("portofcall-llc-formation", "get_provider", { provider_id: "zenbusiness" })).result.content[0].text);
    expect(zen.fallbacks).toEqual(["legalzoom", "tailor-brands"]);
    const lawdepot = JSON.parse((await call("portofcall-llc-formation", "get_provider", { provider_id: "lawdepot" })).result.content[0].text);
    expect(lawdepot.fallbacks).toBeUndefined();
    const sucuri = JSON.parse((await call("portofcall-hosting", "get_provider", { provider_id: "sucuri" })).result.content[0].text);
    expect(sucuri.fallbacks).toBeUndefined();
    const tx = JSON.parse((await call("portofcall-tx-grants", "get_provider", { provider_id: "grants-gov" })).result.content[0].text);
    expect(tx.fallbacks).toBeUndefined();
  });
});

describe("Phase 1: compare_providers MCP tool", () => {
  it("compares explicit ids alphabetically with readiness flags, decision highlights, and human_handoff_url", async () => {
    const res = await call("portofcall-llc-formation", "compare_providers", { ids: ["zenbusiness", "legalzoom"] });
    expect(res.result.isError).toBe(false);
    const payload = JSON.parse(res.result.content[0].text);
    expect(payload.sort).toBe("objective (alphabetical)");
    expect(payload.comparison.map((r: any) => r.id)).toEqual(["legalzoom", "zenbusiness"]);
    expect(payload.handoff_notice).toMatch(/prefetch/i);
    for (const row of payload.comparison) {
      expect(row.human_handoff_url).toMatch(/^https:\/\/portofcall\.example\/portofcall-llc-formation\/go\/[a-z-]+\?src=mcp$/);
      expect(row.decision).toBeDefined();
    }
  });

  it("compares by category and caps at 6 with a note when a category exceeds 6 providers", async () => {
    const res = await call("portofcall-hosting", "compare_providers", { category: "cloud-infrastructure" });
    const payload = JSON.parse(res.result.content[0].text);
    expect(payload.count).toBe(6);
    expect(payload.comparison.map((r: any) => r.id)).toEqual(["aws", "digitalocean", "google-cloud", "hetzner", "oracle-cloud", "vultr"]);
  });


  it("validates compare_providers arguments strictly", async () => {
    expect((await call("portofcall-llc-formation", "compare_providers", {})).error.code).toBe(-32602);
    expect((await call("portofcall-llc-formation", "compare_providers", { ids: ["zenbusiness"] })).error.code).toBe(-32602);
    expect((await call("portofcall-llc-formation", "compare_providers", { ids: ["zenbusiness", "zenbusiness"] })).error.code).toBe(-32602);
    expect((await call("portofcall-llc-formation", "compare_providers", { ids: ["zenbusiness", "nope"] })).result.isError).toBe(true);
  });
});

describe("Phase 2: schema validation & enriched catalog decision data", () => {
  it("rejects dollar amounts in decision fields and fallbackFor on neutral directories", () => {
    const vpn = structuredClone(getCatalog("portofcall-llc-formation")!) as any;
    vpn.providers[0].decision.freeTierLimits = "Free up to $10/month";
    expect(validateCatalog(vpn).join(" ")).toMatch(/dollar amounts are not allowed/);

    const txg = structuredClone(getCatalog("portofcall-tx-grants")!) as any;
    txg.providers[0].decision ??= {};
    txg.providers[0].decision.fallbackFor = [{ id: txg.providers[1].id, reasonCode: "alt" }];
    expect(validateCatalog(txg).length).toBeGreaterThan(0);

    const vpn2 = structuredClone(getCatalog("portofcall-llc-formation")!) as any;
    vpn2.providers[0].decision ??= {};
    vpn2.providers[0].decision.fallbackFor = [{ id: "lawdepot", reasonCode: "cross_cat" }];
    expect(validateCatalog(vpn2).join(" ")).toMatch(/must share category/);
  });

  it("populates verified facts and decision metadata across Tier 1 and monetized verticals with zero dollar prices", () => {
    for (const slug of ["portofcall-llc-formation", "portofcall-scraping", "portofcall-hosting", "portofcall-devtools", "portofcall-b2b-saas"]) {
      const c = getCatalog(slug)!;
      for (const p of c.providers) {
        expect(p.facts.length, `${slug}/${p.id}`).toBeGreaterThan(0);
        expect(["2026-12-21", "2026-12-22", "2026-12-24"], `${slug}/${p.id}`).toContain(p.decision?.verifiedOn);
        expect(p.pricing.status).toBe("not_listed");
      }
    }
    const ai = getCatalog("portofcall-ai-infra")!;
    const enrichedAi = ai.providers.filter((p) => p.decision && p.facts.length > 0);
    expect(enrichedAi.length).toBeGreaterThanOrEqual(8);
  });

  it("renders upgraded pre-flight handoff page with FTC disclosure, facts, readiness, and same-category alternatives", async () => {
    const r = await req("/portofcall-llc-formation/go/zenbusiness?src=mcp");
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain("Affiliate disclosure");
    expect(html).toContain("Verified facts");
    expect(html).toContain("Pre-flight decision notes");
    expect(html).toContain("Agent &amp; automation readiness");
    expect(html).toContain("60-day service-fee guarantee");
    expect(html).toContain("Same-category alternatives");
    expect(html).toContain("/portofcall-llc-formation/go/legalzoom?src=web");
    expect(html).not.toContain("/portofcall-llc-formation/go/lawdepot?src=web");
  });

  it("keeps compact MCP list_providers within established token budgets", async () => {
    for (const slug of VERTICAL_SLUGS) {
      const r = await rpc(`/${slug}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_providers", arguments: {} } });
      const txt = await r.text();
      const limit = 200;
      expect(countTokens(txt), slug).toBeLessThan(limit);
    }
  });
});
