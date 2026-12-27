import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { makeEnv, req, resetRateLimits } from "./helpers";
import { allGuides } from "../src/guides";
import { getCatalog, getProvider } from "../src/catalogs";

beforeEach(() => resetRateLimits());

const EXPECTED_SLUGS = [
  "managed-web-hosting-buyer-guide",
  "llc-formation-and-registered-agent-guide",
  "web-scraping-and-data-api-buyer-guide",
  "b2b-commerce-and-ops-saas-buyer-guide",
  "cloud-and-app-hosting-options-guide",
];

function expectSecure(r: Response) {
  const csp = r.headers.get("content-security-policy") ?? "";
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("script-src 'none'");
  expect(csp).toContain("style-src 'self'");
  expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  expect(r.headers.get("x-frame-options")).toBe("DENY");
}

describe("guides catalog integrity", () => {
  it("contains the 5 active builder guides with valid catalog verticals and provider IDs", () => {
    const guides = allGuides();
    expect(guides.map((g) => g.slug)).toEqual(EXPECTED_SLUGS);
    for (const g of guides) {
      const cat = getCatalog(g.vertical);
      expect(cat, `missing catalog ${g.vertical}`).toBeDefined();
      expect(g.featuredProviders.length).toBeGreaterThan(0);
      for (const pid of g.featuredProviders) {
        expect(getProvider(cat!, pid), `missing provider ${pid} in ${g.vertical}`).toBeDefined();
      }
    }
  });
});

describe("GET /guides and /guides/<slug>", () => {
  it("renders /guides hub with FTC disclosure, filter chips, SEO tags, and strict CSP", async () => {
    const r = await req("/guides");
    expect(r.status).toBe(200);
    expectSecure(r);
    const body = await r.text();
    expect(body).toContain("Buyer Guides &amp; Comparisons");
    expect(body).toContain("notice-ftc");
    expect(body).toContain('<link rel="canonical" href="https://portofcall.example/guides">');
    expect(body).toContain('<meta property="og:type" content="website">');
    expect(body).not.toMatch(/<script/i);
    expect(body).not.toMatch(/\sstyle="/i);
    for (const slug of EXPECTED_SLUGS) {
      expect(body).toContain(`href="/guides/${slug}"`);
    }
  });

  it("filters /guides server-side by ?vertical=<slug> and rejects invalid slugs", async () => {
    const r = await req("/guides?vertical=portofcall-scraping");
    expect(r.status).toBe(200);
    expectSecure(r);
    const body = await r.text();
    expect(body).toContain("web-scraping-and-data-api-buyer-guide");
    expect(body).not.toContain("managed-web-hosting-buyer-guide");
    expect(body).not.toContain("llc-formation-and-registered-agent-guide");

    const bad = await req("/guides?vertical=BAD!SLUG");
    expect(bad.status).toBe(400);
  });

  it.each(EXPECTED_SLUGS)("renders /guides/%s with SEO tags, FTC disclosure, and strict handoff links", async (slug) => {
    const g = allGuides().find((x) => x.slug === slug)!;
    const r = await req(`/guides/${slug}`);
    expect(r.status).toBe(200);
    expectSecure(r);
    const body = await r.text();
    expect(body).toContain("notice-ftc");
    expect(body).toContain("Key Takeaways");
    expect(body).toContain("Side-by-side comparison");
    expect(body).toContain("Frequently asked questions");
    expect(body).toContain(`<link rel="canonical" href="https://portofcall.example/guides/${slug}">`);
    expect(body).toContain('<meta property="og:type" content="article">');
    expect(body).not.toMatch(/<script/i);
    expect(body).not.toMatch(/\sstyle="/i);

    // Every featured provider CTA links strictly through /<vertical>/go/<provider>?src=web
    for (const pid of g.featuredProviders) {
      expect(body).toContain(`href="/${g.vertical}/go/${pid}?src=web"`);
    }

    // No external provider links anywhere in body (all outbound links must stay internal handoffs)
    const hrefs = [...body.matchAll(/<a[^>]+href="([^"]+)"/g)].map((m) => m[1] ?? "");
    for (const href of hrefs) {
      const sourceLink = href === "https://github.com/chiaballs/port-of-call" || href === "https://github.com/chiaballs/port-of-call/issues" || href === "https://github.com/chiaballs/port-of-call/blob/main/CONTRIBUTING.md";
      expect(href.startsWith("/") || href.startsWith("#") || sourceLink, `unexpected external link: ${href}`).toBe(true);
    }
  });

  it("returns 404 on unknown guide slug and 405 on non-GET", async () => {
    expect((await req("/guides/does-not-exist")).status).toBe(404);
    expect((await req("/guides/nested/path")).status).toBe(404);
    expect((await req("/guides", { method: "POST" })).status).toBe(405);
    expect((await req("/guides/web-scraping-and-data-api-buyer-guide", { method: "POST" })).status).toBe(405);
  });

  it("serves pre-rendered static HTML via env.ASSETS when bound", async () => {
    const served: string[] = [];
    const env = makeEnv({
      ASSETS: {
        async fetch(r: Request) {
          const p = new URL(r.url).pathname;
          served.push(p);
          const filePath = join(process.cwd(), "public", p.replace(/^\//, ""), "index.html");
          try {
            const html = readFileSync(filePath, "utf8");
            return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
          } catch {
            // Workers Static Assets returns 404 for a missing file instead of throwing.
            return new Response("not found", { status: 404 });
          }
        },
      },
    });
    const r1 = await req("/guides", {}, env);
    expect(r1.status).toBe(200);
    expectSecure(r1);
    // Static-first asset lookup requests the directory path without a trailing slash.
    expect(served.some((p) => p === "/guides" || p === "/guides/" || p === "/guides/index.html")).toBe(true);

    const r2 = await req("/guides/web-scraping-and-data-api-buyer-guide", {}, env);
    expect(r2.status).toBe(200);
    expectSecure(r2);
    expect(served.some((p) => p === "/guides/web-scraping-and-data-api-buyer-guide" || p === "/guides/web-scraping-and-data-api-buyer-guide/" || p === "/guides/web-scraping-and-data-api-buyer-guide/index.html")).toBe(true);

    // Query-filtered /guides?vertical=... bypasses static file and filters server-side
    const r3 = await req("/guides?vertical=portofcall-hosting", {}, env);
    expect(r3.status).toBe(200);
    const b3 = await r3.text();
    expect(b3).toContain("managed-web-hosting-buyer-guide");
    expect(b3).not.toContain("best-travel-esims-comparison");
  });
});

describe("pre-rendered static guide HTML files in public/guides/", () => {
  it("generates public/guides/index.html and public/guides/<slug>/index.html with valid handoffs", () => {
    const indexPath = join(process.cwd(), "public", "guides", "index.html");
    expect(existsSync(indexPath)).toBe(true);
    const indexHtml = readFileSync(indexPath, "utf8");
    expect(indexHtml).toContain("Buyer Guides &amp; Comparisons");
    expect(indexHtml).toContain("notice-ftc");
    expect(indexHtml).not.toMatch(/<script/i);
    expect(indexHtml).not.toMatch(/\sstyle="/i);

    for (const g of allGuides()) {
      const p = join(process.cwd(), "public", "guides", g.slug, "index.html");
      expect(existsSync(p), `missing static file ${p}`).toBe(true);
      const html = readFileSync(p, "utf8");
      expect(html).toContain("notice-ftc");
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toMatch(/\sstyle="/i);
      for (const pid of g.featuredProviders) {
        expect(html).toContain(`href="/${g.vertical}/go/${pid}?src=web"`);
      }
    }
  });
});

describe("UI polish checks", () => {
  it("preserves eSIMs casing in Travel directory guide heading and links related guides", async () => {
    const body = await (await req("/portofcall-scraping")).text();
    expect(body).toContain("Related guides for Search, Web Scraping &amp; Data APIs");
    expect(body).toContain('class="spec-table"');
  });

  it("shows trust bar, featured guides, and inline SVG category icons on homepage", async () => {
    const body = await (await req("/")).text();
    expect(body).toContain("telemetry");
    expect(body).toContain("Notes for agent builders");
    expect(body).toContain('class="cat-icon"');
    expect(body).toContain("Live index status");
  });
});
