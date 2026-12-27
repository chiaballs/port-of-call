import { beforeEach, describe, expect, it } from "vitest";
import { req, rpc, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";
import { allCatalogs, getCatalog } from "../src/catalogs";
import { validateCatalog, VERTICAL_SLUGS } from "../src/schema";
import { CSP } from "../src/security";

beforeEach(() => resetRateLimits());

const RAW_AFFILIATE = /dpbolvw\.net|anrdoezrs\.net|tp\.media|tkqlhce\.com|kqzyfj\.com|jdoqocy\.com|travelpayouts\.com|partnerstack\.com|pxf\.io|sjv\.io|awin1\.com/i;
const PERSONAL = new RegExp(["jon" + "athan", "camp" + "bell", "otter" + "boathouse", "all" + "state", "ivan" + "tage", "paypal"].join("|"), "i");
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const inner = (j: any) => JSON.parse(j.result.content[0].text);

describe("LawDepot CJ affiliate link (portofcall-llc-formation)", () => {
  const slug = "portofcall-llc-formation";
  const pid = "lawdepot";
  const CJ = "https://www.jdoqocy.com/click-101964445-16944777";

  it("is configured on CJ with a sid-tagged template and a neutral factual summary", () => {
    const p = getCatalog(slug)!.providers.find((p) => p.id === pid)!;
    expect(p.name).toBe("LawDepot");
    expect(p.network).toBe("cj");
    expect(p.affiliateConfigured).toBe(true);
    expect(p.affiliateUrlTemplate).toBe(`${CJ}?sid={sub_id}`);
    expect(p.destinationUrl).toBe("https://www.lawdepot.com/");
    expect(p.summary).toMatch(/legal document templates/i);
    expect(p.summary).not.toMatch(/\$|%|commission|best|recommend/i);
    expect(allCatalogs().flatMap((c) => c.providers.filter((x) => x.affiliateConfigured))).toHaveLength(2);
  });

  it.each(["web", "mcp"])("redirects the /out click-out for src=%s to the CJ link tagged with the sub-ID", async (src) => {
    const r = await req(`/${slug}/go/${pid}/out?src=${src}`);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(`${CJ}?sid=${slug}_${pid}_${src}`);
  });

  it("shows the handoff page with disclosure and never exposes or prefetches the CJ link", async () => {
    for (const src of ["web", "mcp"]) {
      const r = await req(`/${slug}/go/${pid}?src=${src}`);
      expect(r.status).toBe(200);
      expect(r.headers.get("location")).toBeNull();
      const body = await r.text();
      expect(body).toContain("Affiliate disclosure");
      expect(body).toContain(`${slug}_${pid}_${src}`);
      expect(body).toContain(`href="/${slug}/go/${pid}/out?src=${src}"`);
      expect(body).not.toContain("jdoqocy");
      expect(body).not.toMatch(/http-equiv=["']?refresh/i);
      expect(body).not.toContain("<script");
    }
    for (const h of [{ "Sec-Purpose": "prefetch" }, { Purpose: "prefetch" }, { "X-Moz": "prefetch" }] as Record<string, string>[]) {
      const pre = await req(`/${slug}/go/${pid}/out?src=web`, { headers: h });
      expect(pre.status).toBe(200);
      expect(pre.headers.get("location")).toBeNull();
    }
  });

  it("ignores arbitrary redirect parameters on the click-out", async () => {
    const r = await req(`/${slug}/go/${pid}/out?src=mcp&url=https://evil.example&sid=evil`);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(`${CJ}?sid=${slug}_${pid}_mcp`);
  });

  it("does not expose the CJ template, commission terms or raw affiliate URLs publicly", async () => {
    for (const p of [`/${slug}`, `/${slug}/catalog.json`, `/${slug}/changes`, `/${slug}/mcp`, "/llms.txt", "/llms-full.txt", "/.well-known/agent-card.json"]) {
      const body = await (await req(p)).text();
      expect(body, p).not.toContain("jdoqocy");
      if (!p.endsWith("catalog.json")) expect(body, p).not.toMatch(RAW_AFFILIATE);
      expect(body, p).not.toContain("affiliateUrlTemplate\":\"http");
      expect(body, p).not.toMatch(/\$6\.50|30% of|120-day/i);
      expect(body, p).not.toMatch(PERSONAL);
    }
    const cat = await (await req(`/${slug}/catalog.json`)).text();
    expect(cat).toContain("lawdepot");
    const mcp = await (await rpc(`/${slug}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_provider", arguments: { provider_id: pid } } })).text();
    expect(mcp).toContain(`/${slug}/go/${pid}?src=mcp`);
    expect(mcp).not.toMatch(RAW_AFFILIATE);
  });

  it("llc-formation changes feed stays under 50 tokens", async () => {
    const t = await (await req(`/${slug}/changes`)).text();
    expect(countTokens(t)).toBeLessThan(50);
  });
});
