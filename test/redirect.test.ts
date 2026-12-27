import { beforeEach, describe, expect, it } from "vitest";
import { req, resetRateLimits } from "./helpers";
import { allCatalogs } from "../src/catalogs";
import { resolveTarget, subId } from "../src/redirect";

beforeEach(() => resetRateLimits());

describe("human handoff page", () => {
  it("renders disclosure, summary, sub-ID and an explicit click link without redirecting", async () => {
    const r = await req("/portofcall-scraping/go/apify?src=mcp");
    expect(r.status).toBe(200);
    expect(r.headers.get("location")).toBeNull();
    const body = await r.text();
    expect(body).toContain("Affiliate disclosure");
    expect(body).toContain("Cloud platform for running web scraping");
    expect(body).toContain("portofcall-scraping_apify_mcp");
    expect(body).toContain('href="/portofcall-scraping/go/apify/out?src=mcp"');
    expect(body).not.toMatch(/http-equiv=["']?refresh/i);
    expect(body).not.toContain("<script");
  });

  it("defaults to web sub-ID and treats unknown src values as web", async () => {
    expect(await (await req("/portofcall-devtools/go/n8n")).text()).toContain("portofcall-devtools_n8n_web");
    expect(await (await req("/portofcall-devtools/go/n8n?src=evil")).text()).toContain("portofcall-devtools_n8n_web");
  });

  it("404s unknown providers and verticals", async () => {
    expect((await req("/portofcall-devtools/go/unknown")).status).toBe(404);
    expect((await req("/portofcall-nope/go/nordpass")).status).toBe(404);
    expect((await req("/portofcall-devtools/go/apify")).status).toBe(404); // provider from another vertical
  });
});

describe("allowlist-only redirect", () => {
  it("302s to the official destination resolved from the catalog", async () => {
    const r = await req("/portofcall-scraping/go/apify/out?src=mcp");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("https://apify.com/");
  });

  it("works for every provider in every vertical and only lands on allow-listed hosts", async () => {
    for (const c of allCatalogs()) for (const p of c.providers) {
      const r = await req(`/${c.slug}/go/${p.id}/out?src=web`);
      expect(r.status).toBe(302);
      const expected = p.affiliateConfigured && p.affiliateUrlTemplate ? p.affiliateUrlTemplate.replace("{sub_id}", encodeURIComponent(`${c.slug}_${p.id}_web`)) : p.destinationUrl;
      expect(r.headers.get("location")).toBe(expected);
    }
  });

  it("ignores arbitrary redirect parameters", async () => {
    for (const q of ["url=https://evil.example", "redirect=https://evil.example", "next=//evil.example", "to=javascript:alert(1)", "dest=https://evil.example"]) {
      const r = await req(`/portofcall-hosting/go/liquid-web/out?src=web&${q}`);
      expect(r.status).toBe(302);
      expect(r.headers.get("location")).toBe("https://www.liquidweb.com/");
    }
  });

  it("rejects unknown providers, path traversal and open-redirect shapes", async () => {
    for (const p of [
      "/portofcall-hosting/go/evil/out",
      "/portofcall-hosting/go/https:%2F%2Fevil.example/out",
      "/portofcall-hosting/go/..%2F..%2Fevil/out",
      "/portofcall-unknown/go/liquid-web/out",
      "/portofcall-hosting/go/liquid-web/out/extra",
      "/portofcall-hosting/go/apify/out",
    ]) {
      const r = await req(p);
      expect(r.status, p).toBe(404);
      expect(r.headers.get("location")).toBeNull();
    }
  });

  it("does not redirect on POST", async () => {
    const r = await req("/portofcall-hosting/go/liquid-web/out", { method: "POST" });
    expect(r.status).toBe(405);
  });

  it("does not redirect prefetch requests", async () => {
    const r = await req("/portofcall-hosting/go/liquid-web/out", { headers: { "Sec-Purpose": "prefetch" } });
    expect(r.status).toBe(200);
    expect(r.headers.get("location")).toBeNull();
  });

  it("uses an affiliate template with the sub-ID only when configured", () => {
    const c = structuredClone(allCatalogs()[0]!);
    const p = c.providers[0]!;
    expect(resolveTarget(c, p.id, "mcp")).toEqual({ url: p.destinationUrl, subId: subId(c.slug, p.id, "mcp"), affiliate: false });
    p.affiliateConfigured = true;
    p.affiliateUrlTemplate = "https://aff.example/click?sid={sub_id}";
    expect(resolveTarget(c, p.id, "web")!.url).toBe(`https://aff.example/click?sid=${c.slug}_${p.id}_web`);
    expect(resolveTarget(c, "nope", "web")).toBeUndefined();
    expect(resolveTarget(undefined, p.id, "web")).toBeUndefined();
  });
});

describe.each([
  ["sucuri", "portofcall-hosting", ["/portofcall-hosting"], "https://www.dpbolvw.net/click-101964445-13942194", "dpbolvw", "https://sucuri.net/"],
])("%s CJ affiliate link", (pid, slug, bases, CJ, cjHost, dest) => {
  const base = bases[bases.length - 1]!;

  it("is configured on CJ with a sid-tagged template", () => {
    const p = allCatalogs().find((c) => c.slug === slug)!.providers.find((p) => p.id === pid)!;
    expect(p.network).toBe("cj");
    expect(p.affiliateConfigured).toBe(true);
    expect(p.affiliateUrlTemplate).toBe(`${CJ}?sid={sub_id}`);
    expect(p.destinationUrl).toBe(dest);
  });

  it.each(["web", "mcp"])("redirects the /out click-out for src=%s to the CJ link tagged with the sub-ID", async (src) => {
    for (const b of bases) {
      const r = await req(`${b}/go/${pid}/out?src=${src}`);
      expect(r.status).toBe(302);
      expect(r.headers.get("location")).toBe(`${CJ}?sid=${slug}_${pid}_${src}`);
    }
  });

  it("shows the handoff page with disclosure and never exposes or prefetches the CJ link", async () => {
    for (const src of ["web", "mcp"]) {
      for (const b of bases) {
        const r = await req(`${b}/go/${pid}?src=${src}`);
        expect(r.status).toBe(200);
        expect(r.headers.get("location")).toBeNull();
        const body = await r.text();
        expect(body).toContain("Affiliate disclosure");
        expect(body).toContain(`${slug}_${pid}_${src}`);
        expect(body).toContain(`href="/${slug}/go/${pid}/out?src=${src}"`);
        expect(body).not.toContain(cjHost);
        expect(body).not.toMatch(/http-equiv=["']?refresh/i);
        expect(body).not.toContain("<script");
      }
    }
    const prefetchHeaders: Record<string, string>[] = [{ "Sec-Purpose": "prefetch" }, { Purpose: "prefetch" }];
    for (const h of prefetchHeaders) {
      const pre = await req(`${base}/go/${pid}/out?src=web`, { headers: h });
      expect(pre.status).toBe(200);
      expect(pre.headers.get("location")).toBeNull();
    }
  });

  it("ignores arbitrary redirect parameters on the click-out", async () => {
    const r = await req(`${base}/go/${pid}/out?src=mcp&url=https://evil.example&sid=evil`);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(`${CJ}?sid=${slug}_${pid}_mcp`);
  });

  it("does not expose the CJ template in the public catalog or changes feed", async () => {
    const cat = await (await req(`${base}/catalog.json`)).text();
    expect(cat).toContain(pid);
    expect(cat).not.toContain(cjHost);
    expect(cat).not.toContain("affiliateUrlTemplate");
    const ch = await (await req(`${base}/changes`)).text();
    expect(ch).not.toContain(cjHost);
  });
});
