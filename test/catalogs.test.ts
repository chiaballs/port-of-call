import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { allCatalogs, getCatalog } from "../src/catalogs";
import { EXCLUDED_INSURANCE_PATTERNS, RECOMMENDATION_PATTERNS, validateCatalog, VERTICAL_SLUGS } from "../src/schema";

const dir = "src/catalogs/";

describe("catalog schema", () => {
  it("has exactly the 7 active vertical catalogs", () => {
    const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
    expect(files).toEqual([...VERTICAL_SLUGS].map((s) => `${s}.json`).sort());
    expect(allCatalogs()).toHaveLength(7);
  });

  it.each([...VERTICAL_SLUGS])("%s validates strictly", (slug) => {
    const raw = JSON.parse(readFileSync(`${dir}${slug}.json`, "utf8"));
    expect(validateCatalog(raw)).toEqual([]);
    expect(raw.slug).toBe(slug);
  });

  it("assigns tiers correctly", () => {
    expect(allCatalogs().map((c) => c.tier)).toEqual(VERTICAL_SLUGS.map((s) => (s === "portofcall-tx-grants" ? 2 : 1)));
  });

  it("contains the requested providers", () => {
    const ids = (s: string) => getCatalog(s)!.providers.map((p) => p.id).sort();
    expect(ids("portofcall-scraping")).toEqual(["apify", "bright-data", "scrapingbee"]);
    expect(ids("portofcall-hosting")).toEqual(["aws", "cloudways", "digitalocean", "fly-io", "google-cloud", "hetzner", "liquid-web", "oracle-cloud", "railway", "render", "siteground", "sucuri", "vultr"]);
    expect(ids("portofcall-devtools")).toEqual(["botpress", "devs-ai", "elevenlabs", "envato", "n8n"]);
    expect(ids("portofcall-b2b-saas")).toEqual(["deel", "freshbooks", "quaderno", "quickbooks", "rippling", "shopify-partners"]);
    expect(ids("portofcall-llc-formation")).toEqual(["lawdepot", "legalzoom", "tailor-brands", "zenbusiness"]);
  });

  it("uses valid https affiliate templates when configured and only official https destinations", () => {
    for (const c of allCatalogs()) for (const p of c.providers) {
      if (p.affiliateConfigured) {
        expect(p.affiliateUrlTemplate).toBeTruthy();
        expect(p.affiliateUrlTemplate!.startsWith("https://")).toBe(true);
        expect(p.affiliateUrlTemplate!).toContain("{sub_id}");
      } else {
        expect(p.affiliateUrlTemplate).toBeNull();
      }
      expect(p.destinationUrl.startsWith("https://")).toBe(true);
      expect(p.pricing.status).toBe("not_listed");
    }
  });

  it("rejects unknown fields, bad URLs and inconsistent affiliate config", () => {
    const base = JSON.parse(readFileSync(`${dir}portofcall-hosting.json`, "utf8"));
    expect(validateCatalog({ ...base, extra: 1 }).length).toBeGreaterThan(0);
    const bad = structuredClone(base);
    bad.providers[0].destinationUrl = "http://example.com/";
    expect(validateCatalog(bad).length).toBeGreaterThan(0);
    // Use an unconfigured provider so the inconsistency checks hold once NordVPN (providers[0]) is live.
    const unconfigured = base.providers.findIndex((p: any) => !p.affiliateConfigured);
    expect(unconfigured).toBeGreaterThanOrEqual(0);
    const bad2 = structuredClone(base);
    bad2.providers[unconfigured].affiliateConfigured = true;
    expect(validateCatalog(bad2).length).toBeGreaterThan(0);
    const bad3 = structuredClone(base);
    bad3.providers[unconfigured].affiliateUrlTemplate = "https://aff.example/?sub={sub_id}";
    expect(validateCatalog(bad3).length).toBeGreaterThan(0);
    const configured = base.providers.findIndex((p: any) => p.affiliateConfigured);
    expect(configured).toBeGreaterThanOrEqual(0);
    const badNord = structuredClone(base);
    badNord.providers[configured].affiliateConfigured = false;
    expect(validateCatalog(badNord).length).toBeGreaterThan(0);
    for (const badNet of [undefined, "direct", "shareasale", "Impact", ""]) {
      const bn = structuredClone(base);
      if (badNet === undefined) delete bn.providers[0].network; else bn.providers[0].network = badNet;
      expect(validateCatalog(bn).length, String(badNet)).toBeGreaterThan(0);
    }
    const bad4 = structuredClone(base);
    bad4.providers[0].pricing = { status: "not_listed", note: "x", amount: 9 };
    expect(validateCatalog(bad4).length).toBeGreaterThan(0);
  });

  it("network-only: every listed provider is on impact, cj, partnerstack, flexoffers or awin", async () => {
    const { NETWORKS } = await import("../src/schema");
    expect([...NETWORKS].sort()).toEqual(["awin", "cj", "flexoffers", "impact", "partnerstack", "travelpayouts"]);
    for (const c of allCatalogs()) for (const p of c.providers) {
      if (p.network === null) {
        expect(p.affiliateConfigured).toBe(false);
      } else expect(NETWORKS).toContain(p.network);
      if (p.network === null) expect(p.networkEvidenceUrl).toBeNull();
      else expect(p.networkEvidenceUrl!.startsWith("https://")).toBe(true);
    }
    // Supabase is listed (unmonetized) in the approved portofcall-ai-infra vertical only.
    // ScrapingBee is now listed as an unmonetized spec-sheet entry (no affiliate link).
    const removed = ["vori", "vercel", "posthog", "sentry", "jerry", "the-zebra", "sigo", "hiscox", "everquote", "tivly", "insurify"];
    const ids = allCatalogs().flatMap((c) => c.providers.map((p) => p.id));
    for (const r of removed) expect(ids).not.toContain(r);
  });
});


describe("insurance removed from the active catalog", () => {
  it("has no insurance catalog file, slug, or provider", () => {
    expect(readdirSync(dir).some((f) => /insurance/i.test(f))).toBe(false);
    expect((VERTICAL_SLUGS as readonly string[]).includes("portofcall-insurance")).toBe(false);
    for (const c of allCatalogs()) { const { insuranceDirectory: _f, ...pub } = c as any; expect(JSON.stringify(pub)).not.toMatch(/insurance/i); }
  });
});
