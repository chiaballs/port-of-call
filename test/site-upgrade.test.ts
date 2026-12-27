import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { makeEnv, req, resetRateLimits } from "./helpers";
import { VERTICAL_SLUGS } from "../src/schema";
import { allCatalogs } from "../src/catalogs";
import { allGuides } from "../src/guides";

beforeEach(() => resetRateLimits());

const FO = `<meta name="fo-verify" content="3b823167-a1ba-4d26-9389-1139bd822c42" />`;
const IMPACT = `<meta name='impact-site-verification' value='658ad4e3-ba39-40a8-855c-994a026531e2'>`;

function expectSecure(r: Response) {
  const csp = r.headers.get("content-security-policy") ?? "";
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("script-src 'none'");
  expect(csp).toContain("style-src 'self'");
  expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  expect(r.headers.get("x-frame-options")).toBe("DENY");
}

describe("trust & compliance pages", () => {
  it.each(["/about", "/terms", "/contact", "/disclosures", "/privacy", "/status"])("%s renders with nav links, meta tags and security headers", async (p) => {
    const r = await req(p);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/html");
    expectSecure(r);
    const body = await r.text();
    for (const href of ["/about", "/terms", "/contact", "/disclosures", "/privacy", "/status"]) expect(body).toContain(`href="${href}"`);
    expect(body).toContain(FO);
    expect(body).toContain(IMPACT);
    expect(body).toContain('<meta name="description"');
    expect(body).toContain('<meta property="og:title"');
    expect(body).not.toMatch(/<script/i);
    expect(body).not.toMatch(/\sstyle="/i);
  });

  it("about explains methodology and independence from compensation", async () => {
    const body = await (await req("/about")).text();
    expect(body).toContain("Editorial Methodology");
    expect(body).toContain("Compensation never changes which providers are listed or their order");
  });

  it("terms include the formation disclaimer and trademark notice", async () => {
    const body = await (await req("/terms")).text();
    expect(body).not.toMatch(/insurance/i);
    expect(body).toContain("business formation disclaimer");
    expect(body).toContain("Trademarks");
  });

  it("contact documents zero-PII corrections flow", async () => {
    const body = await (await req("/contact")).text();
    expect(body).toContain("report_dead_link");
    expect(body).toContain("request_missing_category");
    expect(body).toContain("weekly");
    expect(body).not.toMatch(/mailto:|@[a-z0-9-]+\.[a-z]{2,}/i);
  });

  it("rejects non-GET methods on new pages", async () => {
    for (const p of ["/about", "/terms", "/contact", "/sitemap.xml"]) expect((await req(p, { method: "POST" })).status).toBe(405);
  });
});

describe("verification meta tags", () => {
  it("keeps both verification tags verbatim on / and every HTML page", async () => {
    const pages = ["/", "/about", ...VERTICAL_SLUGS.map((v) => `/${v}`), "/portofcall-scraping/go/apify"];
    for (const p of pages) {
      const body = await (await req(p)).text();
      expect(body).toContain(FO);
      expect(body).toContain(IMPACT);
      const head = body.slice(0, body.indexOf("</head>"));
      expect(head).toContain(FO);
      expect(head).toContain(IMPACT);
    }
  });
});

describe("sitemap & robots & favicon", () => {
  it("lists static pages, all verticals and all handoff pages", async () => {
    const r = await req("/sitemap.xml");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("xml");
    expectSecure(r);
    const xml = await r.text();
    for (const p of ["/", "/guides", "/about", "/disclosures", "/privacy", "/terms", "/contact", "/status"]) expect(xml).toContain(`<loc>https://portofcall.example${p}</loc>`);
    let n = 13; // static pages incl. /blog, the blog post, /llms.txt and /llms-full.txt
    for (const g of allGuides()) {
      expect(xml).toContain(`<loc>https://portofcall.example/guides/${g.slug}</loc>`);
      n++;
    }
    for (const c of allCatalogs()) {
      expect(xml).toContain(`<loc>https://portofcall.example/${c.slug}</loc>`);
      n++;
      for (const p of c.providers) {
        expect(xml).toContain(`<loc>https://portofcall.example/${c.slug}/go/${p.id}</loc>`);
        n++;
      }
    }
    expect((xml.match(/<loc>/g) ?? []).length).toBe(n);
    expect(xml).not.toContain("/out<");
  });

  it("uses PUBLIC_ORIGIN when configured", async () => {
    const xml = await (await req("/sitemap.xml", {}, makeEnv({ PUBLIC_ORIGIN: "https://portofcall.example.org" }))).text();
    expect(xml).toContain("<loc>https://portofcall.example.org/about</loc>");
  });

  it("robots.txt references the sitemap and public/ has the favicon", () => {
    expect(readFileSync("public/robots.txt", "utf8")).toContain("Sitemap: /sitemap.xml");
    expect(readFileSync("public/favicon.svg", "utf8")).toContain("<svg");
  });
});

describe("homepage", () => {
  it("shows hero, category cards for all 8 verticals, trust strip and developer section", async () => {
    const body = await (await req("/")).text();
    expect(body).toContain("The orbital directory for autonomous agents.");
    expect(body).toContain("Agents query JSON and MCP endpoints");
    expect(body).toContain("Live index status");
    expect(body).toContain("Endpoints");
    expect((body.match(/class="cat-card"/g) ?? []).length).toBe(7);
    for (const v of VERTICAL_SLUGS) expect(body).toContain(`href="/${v}"`);
    expect(body).toContain('rel="icon" href="/favicon.svg"');
  });

  it("supports zero-JS GET search with escaped output", async () => {
    const body = await (await req("/?q=hosting")).text();
    expect(body).toContain("Search results for");
    expect(body).toContain("Liquid Web");
    const xss = await (await req("/?q=%3Cimg%20src%3Dx%3E")).text();
    expect(xss).not.toContain("<img src=x>");
    expect(xss).toContain("&lt;img src=x&gt;");
    expect((await req("/?q=" + "a".repeat(81))).status).toBe(400);
  });
});

describe("vertical directory pages", () => {
  it("show an inline FTC disclosure above listings and an editorial guide on every vertical", async () => {
    for (const v of VERTICAL_SLUGS) {
      const body = await (await req(`/${v}`)).text();
      const ftc = body.indexOf("notice-ftc");
      expect(ftc).toBeGreaterThan(-1);
      expect(ftc).toBeLessThan(body.indexOf('class="spec-table"'));
      expect(body).toContain('class="chips"');
      expect(body).not.toMatch(/<script/i);
    }
  });

  it("provider cards link to the human handoff page, never to provider sites", async () => {
    for (const c of allCatalogs()) {
      const body = await (await req(`/${c.slug}`)).text();
      for (const p of c.providers) {
        expect(body).toContain(`href="/${c.slug}/go/${p.id}?src=web"`);
        expect(body).toContain(`>View provider<`);
        expect(body).not.toContain(`href="${p.destinationUrl}`);
      }
    }
  });

  it("category chips filter results", async () => {
    const r = await req("/portofcall-llc-formation?category=formation-service");
    expect(r.status).toBe(200);
    const body = await r.text();
    expect(body).toContain("ZenBusiness");
    expect(body).not.toContain('id="lawdepot"');
  });

  it("returns 404 for the removed insurance directory", async () => {
    expect((await req("/portofcall-insurance")).status).toBe(404);
    expect((await req("/portofcall-insurance/go/simply-business")).status).toBe(404);
  });
});

describe("handoff pages", () => {
  it("show disclosure, explicit continue button, pre-flight notes, and same-category alternatives", async () => {
    const r = await req("/portofcall-llc-formation/go/zenbusiness?src=web");
    expect(r.status).toBe(200);
    expect(r.headers.get("location")).toBeNull();
    const body = await r.text();
    expect(body).toContain("Affiliate disclosure");
    expect(body).not.toContain("Affiliate disclosure:</strong> Affiliate disclosure");
    expect(body).toContain('href="/portofcall-llc-formation/go/zenbusiness/out?src=web"');
    expect(body).toContain("Verified facts");
    expect(body).toContain("Pre-flight decision notes");
    expect(body).toContain("Same-category alternatives");
    const others = body.slice(body.indexOf("Same-category alternatives"));
    const ids = [...others.matchAll(/href="\/portofcall-llc-formation\/go\/([a-z0-9-]+)\?src=web"/g)].map((m) => m[1]);
    expect(ids).toEqual(["legalzoom", "tailor-brands"]);
  });

});

describe("publisher-review polish: pruned VPN alias, privacy/terms, footer", () => {
  it("no longer serves the pruned /vpn alias or VPN guides", async () => {
    for (const p of ["/vpn", "/vpn/go/nordvpn", "/guides/best-vpn-for-travel-and-remote-work", "/guides/nordvpn-vs-surfshark"]) {
      expect((await req(p)).status, p).toBe(404);
    }
    const home = await (await req("/")).text();
    expect(home).not.toContain('href="/vpn"');
    expect(home).not.toContain("vpn-spotlight");
    expect(home).toContain("orbit-banner");
    expect(home).not.toContain("harbor");
    expect(home).toContain("brand-holly");
  });

  it("privacy and terms are substantive zero-PII policy pages", async () => {
    const privacy = await (await req("/privacy")).text();
    for (const s of ["Privacy Policy", "No user accounts", "No cookies", "without IP addresses", "Outbound provider links", "Affiliate disclosure:"]) expect(privacy).toContain(s);
    const terms = await (await req("/terms")).text();
    for (const s of ["neutral, informational comparison directory", "not professional, legal, tax, financial advice", "terms of use and privacy policy apply", "Affiliate disclosure:"]) expect(terms).toContain(s);
    for (const body of [privacy, terms]) {
      expect(body).not.toMatch(/mailto:|tel:|@[a-z0-9-]+\.[a-z]{2,}/i);
      expect(body.toLowerCase()).not.toContain("haboob");
    }
  });

  it("footer links Privacy Policy, Terms, Disclosures, About, and the spec sheet on every page type", async () => {
    for (const p of ["/", "/portofcall-scraping", "/portofcall-hosting", "/guides", "/guides/managed-web-hosting-buyer-guide", "/privacy", "/terms"]) {
      const body = await (await req(p)).text();
      const footer = body.slice(body.indexOf('<footer class="site-footer"'));
      for (const [href, label] of [["/privacy", "Privacy Policy"], ["/terms", "Terms of Use"], ["/disclosures", "Disclosures"], ["/about", "About"], ["/spec-sheet.json", "Spec Sheet (JSON)"]] as const) {
        expect(footer, `${p} footer ${href}`).toContain(`href="${href}"`);
        expect(footer, `${p} footer label ${label}`).toContain(label);
      }
    }
    for (const slug of allGuides().map((g) => g.slug)) {
      const html = readFileSync(join(process.cwd(), "public", "guides", slug, "index.html"), "utf8");
      for (const href of ["/privacy", "/terms", "/disclosures", "/about", "/spec-sheet.json"]) expect(html).toContain(`href="${href}"`);
    }
  });
});
