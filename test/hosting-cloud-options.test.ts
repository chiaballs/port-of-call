import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { getCatalog } from "../src/catalogs";
import { validateCatalog } from "../src/schema";
import { req, rpc, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";

const V = "portofcall-hosting";
const ORIGINAL = ["cloudways", "digitalocean", "liquid-web", "siteground", "sucuri"];
const ADDED = ["aws", "fly-io", "google-cloud", "hetzner", "oracle-cloud", "railway", "render", "vultr"];
const ALL = [...ORIGINAL, ...ADDED].sort();

const call = async (name: string, args: unknown = {}) =>
  (await (await rpc(`/${V}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json()) as any;

beforeEach(() => resetRateLimits());

describe("portofcall-hosting cloud and app hosting additions", () => {
  const catalog = getCatalog(V)!;

  it("lists 13 providers alphabetically by id and passes strict schema validation", () => {
    expect(validateCatalog(catalog)).toEqual([]);
    expect(catalog.providers.map((p) => p.id)).toEqual(ALL);
    expect(catalog.version).toBe(6);
  });

  it("keeps the only live hosting referral link (Sucuri, CJ) and leaves every added listing unmonetized", () => {
    const live = catalog.providers.filter((p) => p.affiliateConfigured);
    expect(live.map((p) => p.id)).toEqual(["sucuri"]);
    expect(live[0]!.affiliateUrlTemplate).toBe("https://www.dpbolvw.net/click-101964445-13942194?sid={sub_id}");
    for (const id of [...ADDED, "cloudways", "digitalocean", "liquid-web", "siteground"]) {
      const p = catalog.providers.find((x) => x.id === id)!;
      expect(p.affiliateConfigured, id).toBe(false);
      expect(p.affiliateUrlTemplate, id).toBeNull();
    }
  });

  it("records a network only where verified: Google Cloud on CJ from its own affiliate page", () => {
    const gcp = catalog.providers.find((p) => p.id === "google-cloud")!;
    expect(gcp.network).toBe("cj");
    expect(gcp.networkEvidenceUrl).toBe("https://cloud.google.com/affiliate-program");
    for (const id of ADDED.filter((x) => x !== "google-cloud")) {
      const p = catalog.providers.find((x) => x.id === id)!;
      expect(p.network, id).toBeNull();
    }
  });

  it("stores no dollar prices and verified facts for each added provider", () => {
    const raw = readFileSync("src/catalogs/portofcall-hosting.json", "utf8");
    expect(raw).not.toMatch(/\$\s*\d/);
    for (const id of ADDED) {
      const p = catalog.providers.find((x) => x.id === id)!;
      expect(p.pricing.status).toBe("not_listed");
      expect(p.facts.length).toBeGreaterThanOrEqual(3);
      expect(p.decision?.verifiedOn).toBe("2026-12-22");
    }
  });

  it("handoff pages for added providers show the disclosure and an explicit human click-out", async () => {
    for (const id of ADDED) {
      const r = await req(`/${V}/go/${id}`);
      expect(r.status, id).toBe(200);
      const html = await r.text();
      expect(html).toContain("Affiliate disclosure:");
      expect(html).toContain("No affiliate program is currently configured for this provider");
      expect(html).toContain(`/${V}/go/${id}/out?src=web`);
      expect(html).not.toMatch(/http-equiv=["']?refresh/i);
    }
  });

  it("/out sends added providers only to their allowlisted official site, with sub-ID irrelevant while unmonetized", async () => {
    const expected: Record<string, string> = {
      aws: "https://aws.amazon.com/free/",
      "fly-io": "https://fly.io/",
      "google-cloud": "https://cloud.google.com/free",
      hetzner: "https://www.hetzner.com/cloud/",
      "oracle-cloud": "https://www.oracle.com/cloud/free/",
      railway: "https://railway.com/",
      render: "https://render.com/",
      vultr: "https://www.vultr.com/",
    };
    for (const [id, url] of Object.entries(expected)) {
      const r = await req(`/${V}/go/${id}/out?src=mcp`);
      expect(r.status, id).toBe(302);
      expect(r.headers.get("location"), id).toBe(url);
    }
    const open = await req(`/${V}/go/oracle-cloud/out?src=web&url=https://evil.example/`);
    expect(open.headers.get("location")).toBe("https://www.oracle.com/cloud/free/");
    const pre = await req(`/${V}/go/oracle-cloud/out?src=web`, { headers: { "Sec-Purpose": "prefetch" } });
    expect(pre.status).not.toBe(302);
  });

  it("compact list returns bare provider ids and stays under 200 tokens with scope inputs; /changes under 50", async () => {
    const lpRaw = await rpc(`/${V}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_providers", arguments: {} } });
    const lpText = await lpRaw.text();
    expect(countTokens(lpText)).toBeLessThan(200);
    const lp = JSON.parse(JSON.parse(lpText).result.content[0].text);
    expect(lp.n).toBe(13);
    expect(lp.p).toEqual(ALL);

    const scoped = await rpc(`/${V}/mcp`, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "list_providers", arguments: { intent: "app-hosting-platform", budget_tier: "free" } },
    });
    expect(countTokens(await scoped.text())).toBeLessThan(200);

    const fp = JSON.parse((await call("filter_providers", { category: "cloud-infrastructure" })).result.content[0].text);
    expect([...fp.p].sort()).toEqual(["aws", "digitalocean", "google-cloud", "hetzner", "oracle-cloud", "vultr"]);

    const ch = await req(`/${V}/changes`);
    expect(countTokens(await ch.text())).toBeLessThan(50);
  });

  it("hosting page lists each added provider with the affiliate disclosure", async () => {
    const page = await (await req(`/${V}`)).text();
    expect(page).toContain("Affiliate disclosure:");
    for (const n of ["Oracle Cloud", "Google Cloud", "AWS", "Render", "Fly.io", "Railway", "Hetzner", "Vultr"]) expect(page).toContain(n);
  });
});
