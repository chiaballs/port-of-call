import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { makeEnv, req, resetRateLimits } from "./helpers";
import { allGuides } from "../src/guides";

beforeEach(() => resetRateLimits());

// Mimics the Workers Static Assets binding: directory paths resolve to <dir>/index.html, missing files 404.
function assetsEnv() {
  return makeEnv({
    ASSETS: {
      async fetch(r: Request) {
        let p = new URL(r.url).pathname;
        if (p.endsWith("/")) p += "index.html";
        try {
          const html = readFileSync(join(process.cwd(), "public", p.replace(/^\//, "")), "utf8");
          return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
        } catch {
          return new Response("not found", { status: 404 });
        }
      },
    },
  });
}

const SLUGS = allGuides().map((g) => g.slug);

describe("guide trailing-slash normalization", () => {
  it("does not include the removed password-manager guide", () => {
    expect(SLUGS).not.toContain("password-manager-and-passkey-buyer-guide");
    expect(SLUGS).not.toContain("website-firewall-and-malware-removal-guide");
    expect(SLUGS.length).toBe(5);
  });

  for (const mode of ["worker-rendered", "static-assets"] as const) {
    const env = () => (mode === "static-assets" ? assetsEnv() : makeEnv());

    it(`${mode}: /guides/ returns 200 with the same body as /guides and no redirect`, async () => {
      const a = await req("/guides", {}, env());
      const b = await req("/guides/", {}, env());
      expect(a.status).toBe(200);
      expect(b.status).toBe(200);
      expect(b.headers.get("location")).toBeNull();
      expect(await b.text()).toBe(await a.text());
      expect(b.headers.get("content-security-policy") ?? "").toContain("script-src 'none'");
    });

    it.each(SLUGS)(`${mode}: /guides/%s/ returns 200 with the same body as the canonical URL`, async (slug) => {
      const a = await req(`/guides/${slug}`, {}, env());
      const b = await req(`/guides/${slug}/`, {}, env());
      expect(a.status).toBe(200);
      expect(b.status).toBe(200);
      expect(b.headers.get("location")).toBeNull();
      const body = await b.text();
      expect(body).toBe(await a.text());
      expect(body).toMatch(new RegExp(`rel="canonical" href="https://[^"]+/guides/${slug}"`));
      expect(b.headers.get("content-security-policy") ?? "").toContain("script-src 'none'");
      // HEAD behaves the same.
      expect((await req(`/guides/${slug}/`, { method: "HEAD" }, env())).status).toBe(200);
    });

    it(`${mode}: unknown guide slugs still 404 with a trailing slash`, async () => {
      expect((await req("/guides/does-not-exist/", {}, env())).status).toBe(404);
      expect((await req("/guides/nested/path/", {}, env())).status).toBe(404);
    });
  }
});
