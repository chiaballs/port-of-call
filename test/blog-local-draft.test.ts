import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { makeEnv, req, resetRateLimits } from "./helpers";

beforeEach(() => resetRateLimits());

function assetsEnv() {
  return makeEnv({
    ASSETS: {
      async fetch(r: Request) {
        let p = new URL(r.url).pathname;
        if (p.endsWith("/")) p += "index.html";
        try {
          const buf = readFileSync(join(process.cwd(), "public", p.replace(/^\//, "")));
          const type = p.endsWith(".png") ? "image/png" : p.endsWith(".css") ? "text/css" : "text/html; charset=utf-8";
          return new Response(buf, { status: 200, headers: { "Content-Type": type } });
        } catch {
          return new Response("not found", { status: 404 });
        }
      },
    },
  });
}

const PAGES = ["/blog", "/blog/", "/blog/agent-discovery-mcp-directories", "/blog/agent-discovery-mcp-directories/"];

describe("Port of Call Blog", () => {
  it.each(PAGES)("%s serves the published blog with CSP and no scripts, draft ribbon, or noindex", async (p) => {
    const r = await req(p, {}, assetsEnv());
    expect(r.status).toBe(200);
    expect(r.headers.get("location")).toBeNull();
    expect(r.headers.get("x-robots-tag") ?? "").not.toContain("noindex");
    expect(r.headers.get("content-security-policy") ?? "").toContain("script-src 'none'");
    const body = await r.text();
    expect(body).not.toContain("noindex");
    expect(body).not.toContain("LOCAL DRAFT");
    expect(body).not.toContain("local draft");
    expect(body).toContain('<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/blog.css">');
    expect(body).not.toMatch(/<script/i);
    expect(body).not.toMatch(new RegExp(["haboob", "jon" + "athan", "camp" + "bell", "@"].join("|"), "i"));
    expect(body).not.toMatch(/style="/i);
    for (const m of body.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const target = m[1]!.split("#")[0]!.split("?")[0]!;
      if (!target) continue;
      const res = await req(target, {}, assetsEnv());
      expect([200, 301, 302], target + " -> " + res.status).toContain(res.status);
    }
  });

  it("index links to the post and the post links back to the blog and directories", async () => {
    const idx = await (await req("/blog", {}, assetsEnv())).text();
    expect(idx).toContain('href="/blog/agent-discovery-mcp-directories/"');
    const post = await (await req("/blog/agent-discovery-mcp-directories", {}, assetsEnv())).text();
    expect(post).toContain('href="/blog/"');
    expect(post).toContain('href="/#directories"');
    expect(post).toContain("/portofcall-hosting/mcp");
  });

  it.each(["/blog/img/portofcall-directories.png", "/blog/img/portofcall-hosting-directory.png", "/blog/img/portofcall-agent-endpoints.png", "/blog.css"])("%s is served", async (p) => {
    expect((await req(p, {}, assetsEnv())).status).toBe(200);
  });

  it("unknown blog paths 404 and non-GET is rejected", async () => {
    for (const p of [
      "/blog/nope",
      "/blog/img/nope.png",
      "/blog/img/../index.html",
      "/blog/index.html",
      "/blog/img/%2e%2e/index.html",
      "/blog/img/..%2findex.html",
      "/blog/img/%2e%2e%2findex.html",
      "/blog/agent-discovery-mcp-directories/index.html",
      "/blog/agent-discovery-mcp-directories/extra",
    ]) {
      expect((await req(p, {}, assetsEnv())).status, p).toBe(404);
    }
    expect((await req("/blog", { method: "POST" }, assetsEnv())).status).toBe(405);
  });

  it("site nav and footer link to the blog, and the blog is in the sitemap", async () => {
    for (const p of ["/", "/about", "/guides", "/portofcall-hosting"]) {
      const body = await (await req(p, {}, assetsEnv())).text();
      expect(body, p).toContain('<a href="/blog/">Blog</a>');
    }
    const sitemap = await (await req("/sitemap.xml")).text();
    expect(sitemap).toContain("/blog/</loc>");
    expect(sitemap).toContain("/blog/agent-discovery-mcp-directories/</loc>");
  });
});
