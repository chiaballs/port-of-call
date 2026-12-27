import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { rpc, req, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";
import { getCatalog } from "../src/catalogs";
import { validateCatalog, VERTICAL_SLUGS } from "../src/schema";

beforeEach(() => resetRateLimits());

const catalog = (slug: string) => JSON.parse(readFileSync(`src/catalogs/${slug}.json`, "utf8"));

describe("new PartnerStack / Impact providers", () => {
  it("portofcall-devtools is no longer empty and has a real last_verified timestamp", () => {
    const c = getCatalog("portofcall-devtools")!;
    expect(c.providers.length).toBeGreaterThan(0);
    expect(c.liveness).not.toBe("not_checked");
    expect(c.lastVerified).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  });

  it("lists the new providers with the right subcategory, network and https destination", () => {
    const want: [string, string, string, string][] = [
      ["portofcall-devtools", "elevenlabs", "ai_voice_and_agents", "partnerstack"],
      ["portofcall-devtools", "botpress", "ai_voice_and_agents", "partnerstack"],
      ["portofcall-devtools", "devs-ai", "ai_voice_and_agents", "partnerstack"],
      ["portofcall-devtools", "envato", "digital_assets_and_templates", "impact"],
      ["portofcall-b2b-saas", "freshbooks", "accounting_invoicing_tax", "partnerstack"],
      ["portofcall-b2b-saas", "quickbooks", "accounting_invoicing_tax", "partnerstack"],
    ];
    for (const [v, id, cat, net] of want) {
      const p = getCatalog(v)!.providers.find((x) => x.id === id);
      expect(p, id).toBeDefined();
      expect(p!.category).toBe(cat);
      expect(p!.network).toBe(net);
      expect(p!.destinationUrl.startsWith("https://")).toBe(true);
      expect(p!.networkEvidenceUrl!.startsWith("https://")).toBe(true);
    }
  });

  it("supports category filtering by subcategory through MCP", async () => {
    const r = await rpc("/portofcall-devtools/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "filter_providers", arguments: { category: "ai_voice_and_agents" } } });
    const sc = JSON.parse(((await r.json()) as any).result.content[0].text);
    expect(sc.p.map((x: any) => x[0]).sort()).toEqual(["botpress", "devs-ai", "elevenlabs"]);
  });
});

describe("compact MCP budget with new providers", () => {
  it.each([...VERTICAL_SLUGS])("%s compact list/filter/get stay under 200 tokens", async (v) => {
    for (const name of ["list_providers", "filter_providers"]) {
      const r = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } });
      expect(countTokens(await r.text()), `${v} ${name}`).toBeLessThan(200);
    }
    for (const p of getCatalog(v)!.providers) {
      const r = await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_provider", arguments: { provider_id: p.id } } });
      expect(countTokens(await r.text()), `${v} ${p.id}`).toBeLessThan(200);
    }
  });
});

describe("micropayment schema (Phase 2, non-custodial)", () => {
  const withMp = (mp: unknown) => {
    const c = catalog("portofcall-scraping");
    c.providers[0].micropayment = mp;
    return validateCatalog(c);
  };
  const base = { protocol: "x402", asset: "USDC", unitPriceUsd: 0.01, pricingUnit: "per_request", sellerPaymentEndpoint: "https://pay.seller-example.com/x402", custodial: false };

  it("accepts valid x402, stripe and polar entries", () => {
    expect(withMp(base)).toEqual([]);
    expect(withMp({ ...base, protocol: "stripe", asset: "USD", pricingUnit: "per_lookup" })).toEqual([]);
    expect(withMp({ ...base, protocol: "polar", asset: "USD", pricingUnit: "per_bundle", unitPriceUsd: 2.5 })).toEqual([]);
  });

  it("rejects custodial: true and missing custodial", () => {
    expect(withMp({ ...base, custodial: true }).length).toBeGreaterThan(0);
    const { custodial: _c, ...rest } = base;
    expect(withMp(rest).length).toBeGreaterThan(0);
  });

  it("rejects non-HTTPS, localhost, private/IP literal and internal endpoints", () => {
    for (const u of [
      "http://pay.example.com/x402",
      "https://localhost/pay",
      "https://127.0.0.1/pay",
      "https://10.0.0.5/pay",
      "https://192.168.1.10/pay",
      "https://169.254.169.254/pay",
      "https://[::1]/pay",
      "https://pay.internal/pay",
      "https://seller.local/pay",
      "https://user:pw@pay.example.com/pay",
      "https://pay.example.com:8443/pay",
    ]) expect(withMp({ ...base, sellerPaymentEndpoint: u }).length, u).toBeGreaterThan(0);
  });

  it("rejects bad protocol, asset mismatch, non-positive prices and unknown fields", () => {
    expect(withMp({ ...base, protocol: "paypal" }).length).toBeGreaterThan(0);
    expect(withMp({ ...base, asset: "USD" }).length).toBeGreaterThan(0);
    expect(withMp({ ...base, unitPriceUsd: 0 }).length).toBeGreaterThan(0);
    expect(withMp({ ...base, unitPriceUsd: -1 }).length).toBeGreaterThan(0);
    expect(withMp({ ...base, unitPriceUsd: "0.01" }).length).toBeGreaterThan(0);
    expect(withMp({ ...base, wallet: "abc" }).length).toBeGreaterThan(0);
  });

  it("is optional: existing catalogs without micropayment remain valid", () => {
    for (const v of VERTICAL_SLUGS) expect(validateCatalog(catalog(v))).toEqual([]);
  });
});

describe("micropayment surfacing in MCP", () => {
  it("disclosures mention the non-custodial rail", async () => {
    expect(await (await req("/disclosures")).text()).toContain("never processes, holds, routes or settles payments");
  });
});

import { micropaymentInfo } from "../src/directory";
describe("micropayment info helper", () => {
  it("returns non-custodial seller metadata only", () => {
    const p = { micropayment: { protocol: "x402", asset: "USDC", unitPriceUsd: 0.01, pricingUnit: "per_request", sellerPaymentEndpoint: "https://pay.seller-example.com/x402", custodial: false } } as any;
    const info = micropaymentInfo(p);
    expect(info.custodial).toBe(false);
    expect(info.seller_payment_endpoint).toBe("https://pay.seller-example.com/x402");
  });
});
