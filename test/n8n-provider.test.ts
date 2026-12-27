import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { getCatalog } from "../src/catalogs";
import { validateCatalog } from "../src/schema";
import { req, rpc, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";

const V = "portofcall-devtools";
const PRICE_RE = /[$€£]\s*\d|\b\d+(?:\.\d+)?\s*(?:usd|eur|dollars?|euros?)\b/i;

const call = async (v: string, name: string, args: unknown = {}) =>
  (await (await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json()) as any;
const inner = (j: any) => JSON.parse(j.result.content[0].text);

beforeEach(() => resetRateLimits());

describe("n8n in portofcall-devtools", () => {
  const catalog = getCatalog(V)!;
  const n8n = catalog.providers.find((p) => p.id === "n8n");

  it("is present once, schema valid, PartnerStack network-only, and carries no currency amounts", () => {
    expect(validateCatalog(catalog)).toEqual([]);
    expect(catalog.providers.filter((p) => p.id === "n8n")).toHaveLength(1);
    expect(n8n).toBeDefined();
    expect(n8n!.name).toBe("n8n");
    expect(n8n!.category).toBe("workflow_automation");
    expect(n8n!.network).toBe("partnerstack");
    expect(n8n!.networkEvidenceUrl).toBe("https://n8n.io/affiliates/");
    expect(n8n!.networkCheckedOn).toBe("2026-12-21");
    expect(n8n!.destinationUrl).toBe("https://n8n.io/");
    expect(n8n!.affiliateUrlTemplate).toBeNull();
    expect(n8n!.affiliateConfigured).toBe(false);
    expect(n8n!.pricing.status).toBe("not_listed");
    expect(n8n!.facts.length).toBeGreaterThanOrEqual(3);
    expect(n8n!.agentReadiness?.hasOfficialMcp).toBe(true);
    expect(n8n!.decision?.verifiedOn).toBe("2026-12-21");
    expect(n8n!.decision?.dealbreakers?.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(n8n)).not.toMatch(PRICE_RE);
    expect(catalog.version).toBe(7);
    expect(catalog.changes.find((ch) => ch.version === 6)).toMatchObject({ version: 6, code: "providers_added" });
    expect(catalog.changes.at(-1)).toMatchObject({ version: 7, code: "liveness_change" });
  });

  it("get_provider returns n8n with a human handoff link and no raw vendor URL", async () => {
    const compact = await rpc(`/${V}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_provider", arguments: { provider_id: "n8n" } } });
    const text = await compact.text();
    expect(countTokens(text)).toBeLessThan(200);
    const gp = JSON.parse(JSON.parse(text).result.content[0].text);
    expect(gp.human_handoff_url).toBe(`https://portofcall.example/${V}/go/n8n?src=mcp`);
    expect(text).not.toContain("https://n8n.io");
    // n8n is the only workflow_automation provider, so it gets no cross-category fallbacks.
    expect(gp.fallbacks).toBeUndefined();

    const full = (await call(V, "get_provider", { provider_id: "n8n", compact: false })).result.structuredContent;
    expect(JSON.stringify(full)).toContain("MCP");
    // Verified spec-sheet pricing notes may cite the official price; the stored catalog still lists no prices.
    const { spec: _spec, ...fullNoSpec } = full.provider;
    expect(JSON.stringify(fullNoSpec)).not.toMatch(PRICE_RE);
    expect(readFileSync("src/catalogs/portofcall-devtools.json", "utf8")).not.toMatch(/[$€£]\s*\d/);
  });

  it("compare_providers and match_constraints include n8n", async () => {
    const cmp = inner(await call(V, "compare_providers", { ids: ["n8n", "botpress"] }));
    expect(cmp.comparison.map((c: any) => c.id)).toEqual(["botpress", "n8n"]);
    for (const c of cmp.comparison) expect(c.human_handoff_url).toContain(`/${V}/go/`);
    expect(cmp.handoff_notice).toMatch(/prefetch/i);

    const byCat = inner(await call(V, "filter_providers", { category: "workflow_automation" }));
    expect(byCat.p.map((x: string[]) => x[0])).toEqual(["n8n"]);

    const m = inner(await call(V, "match_constraints", { requires_mcp: true, compact: false }));
    const matched = (m.matches ?? []).map((x: any) => (typeof x === "string" ? x : x.id));
    expect(matched).toContain("n8n");
  });

  it("/go/n8n renders the pre-flight handoff page and /out goes to the official site", async () => {
    const r = await req(`/${V}/go/n8n?src=mcp`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain("n8n");
    expect(html).toContain("Affiliate disclosure:");
    expect(html).toContain(`/${V}/go/n8n/out?src=mcp`);
    expect(html).toMatch(/Sustainable Use License/);
    const out = await req(`/${V}/go/n8n/out?src=mcp`);
    expect(out.status).toBe(302);
    expect(out.headers.get("location")).toBe("https://n8n.io/");
  });

  it("catalog.json lists n8n without destinationUrl, and compact MCP plus /changes stay within budget", async () => {
    const cat = await req(`/${V}/catalog.json`);
    const body = await cat.text();
    expect(body).not.toContain("destinationUrl");
    expect(body).not.toContain("networkEvidenceUrl");
    expect(JSON.parse(body).providers.some((p: any) => p.id === "n8n")).toBe(true);

    for (const name of ["list_providers", "filter_providers"]) {
      const res = await rpc(`/${V}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } });
      expect(countTokens(await res.text()), name).toBeLessThan(200);
    }
    const ch = await req(`/${V}/changes`);
    expect(ch.status).toBe(200);
    expect(countTokens(await ch.text())).toBeLessThan(50);
  });
});

describe("Apify Store / MCP marketplace note in portofcall-scraping", () => {
  it("adds the factual note to the existing apify entry without duplicating it or adding prices", async () => {
    const c = getCatalog("portofcall-scraping")!;
    expect(validateCatalog(c)).toEqual([]);
    expect(c.providers.filter((p) => p.id === "apify")).toHaveLength(1);
    const apify = c.providers.find((p) => p.id === "apify")!;
    expect(apify.facts.filter((f) => f.includes("Apify Store"))).toHaveLength(1);
    expect(apify.facts.find((f) => f.includes("Apify Store"))).toMatch(/paid Actors/);
    expect(apify.facts.join(" ")).not.toMatch(PRICE_RE);
    expect(readFileSync("src/catalogs/portofcall-scraping.json", "utf8")).not.toMatch(/[$€]\s*\d/);
    expect(c.version).toBe(6);
    const ch = await req("/portofcall-scraping/changes");
    expect(countTokens(await ch.text())).toBeLessThan(50);
  });
});
