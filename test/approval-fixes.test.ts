import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { req, resetRateLimits } from "./helpers";
import { allCatalogs } from "../src/catalogs";
import { allGuides } from "../src/guides";

beforeEach(() => resetRateLimits());

const NEW_GUIDES: Record<string, string> = {
  "web-scraping-and-data-api-buyer-guide": "portofcall-scraping",
  "b2b-commerce-and-ops-saas-buyer-guide": "portofcall-b2b-saas",
  "cloud-and-app-hosting-options-guide": "portofcall-hosting",
};

describe("affiliate approval fixes (local draft)", () => {
  it("home page states the real directory count and has no stale spelled-out count", async () => {
    const body = await (await req("/")).text();
    const n = allCatalogs().length;
    expect(n).toBe(7);
    expect(body).toContain(n + " directories");
    expect(body).not.toMatch(/\b(seven|eight|nine|ten|eleven|twelve|thirteen)\s+(focused\s+)?directories\b/i);
  });

  it("contact keeps the privacy explanation and has no placeholder address, mailto or form", async () => {
    const body = await (await req("/contact")).text();
    expect(body).not.toContain("[PORT OF CALL CONTACT EMAIL]");
    expect(body).not.toContain("not yet published");
    expect(body).not.toContain("Draft contact route");
    expect(body).toContain("does not collect or store email addresses");
    expect(body).not.toMatch(/mailto:/i);
    expect(body).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i);
    expect(body).not.toMatch(/<form/i);
    expect(body).toContain("report_dead_link");
  });

  it.each(Object.entries(NEW_GUIDES))("new guide %s is dated, disclosed, linked from its directory, and in the sitemap", async (slug, vertical) => {
    const g = allGuides().find((x) => x.slug === slug)!;
    expect(g.vertical).toBe(vertical);
    expect(g.updated).toBe("2026-12-24");
    const page = await (await req("/guides/" + slug)).text();
    expect(page).toContain("notice-ftc");
    expect(page).toMatch(/Updated Dec 24, 2026/);
    expect(page).not.toMatch(/\$\s*\d/);
    const dir = await (await req("/" + vertical)).text();
    expect(dir).toContain('href="/guides/' + slug + '"');
    const sitemap = await (await req("/sitemap.xml")).text();
    expect(sitemap).toContain("/guides/" + slug + "</loc>");
    const llms = await (await req("/llms.txt")).text();
    expect(llms).toContain("/guides/" + slug);
    const staticHtml = readFileSync(join(process.cwd(), "public", "guides", slug, "index.html"), "utf8");
    expect(staticHtml).toContain('class="nameplate"');
  });
});
