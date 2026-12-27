/**
 * Build-time static HTML generator for /guides/ and /guides/<slug>/.
 * Reads src/guides.ts + validated catalogs and writes pre-rendered static HTML files
 * into public/guides/ so Cloudflare ASSETS serves them straight from edge cache.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { getCatalog, getProvider } from "../src/catalogs";
import { allGuides } from "../src/guides";
import { guideArticlePage, guidesIndexPage } from "../src/pages";

const DEFAULT_ORIGIN = "https://portofcall.pneumaform.com";
const rawOrigin = (process.env.PUBLIC_ORIGIN ?? DEFAULT_ORIGIN).replace(/\/+$/, "");
const ORIGIN = /^https:\/\/[a-z0-9.-]+$/i.test(rawOrigin) ? rawOrigin : DEFAULT_ORIGIN;

const OUT_DIR = resolve(process.cwd(), "public", "guides");

function main(): void {
  const guides = allGuides();
  if (guides.length === 0) {
    throw new Error("No guides defined in src/guides.ts");
  }

  // Validate every guide's featuredProviders against its catalog allowlist before generating HTML.
  for (const g of guides) {
    const cat = getCatalog(g.vertical);
    if (!cat) {
      throw new Error(`Guide "${g.slug}" references unknown vertical "${g.vertical}"`);
    }
    for (const pid of g.featuredProviders) {
      if (!getProvider(cat, pid)) {
        throw new Error(`Guide "${g.slug}" references unknown provider "${pid}" in "${g.vertical}"`);
      }
    }
  }

  // Clean and recreate public/guides so removed guides never leave stale HTML behind.
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const indexHtml = guidesIndexPage(ORIGIN);
  writeFileSync(join(OUT_DIR, "index.html"), indexHtml, "utf8");

  for (const g of guides) {
    const dir = join(OUT_DIR, g.slug);
    mkdirSync(dir, { recursive: true });
    const articleHtml = guideArticlePage(ORIGIN, g);
    writeFileSync(join(dir, "index.html"), articleHtml, "utf8");
  }

  console.log(`Generated ${guides.length + 1} static guide pages in ${OUT_DIR} (origin: ${ORIGIN})`);
}

main();
