import { assertCatalog, VERTICAL_SLUGS, type Catalog, type Provider, type VerticalSlug } from "./schema";
import scraping from "./catalogs/portofcall-scraping.json";
import hosting from "./catalogs/portofcall-hosting.json";
import devtools from "./catalogs/portofcall-devtools.json";
import b2b from "./catalogs/portofcall-b2b-saas.json";
import llc from "./catalogs/portofcall-llc-formation.json";
import aiInfra from "./catalogs/portofcall-ai-infra.json";
import txGrants from "./catalogs/portofcall-tx-grants.json";

const RAW: unknown[] = [scraping, hosting, devtools, aiInfra, b2b, llc, txGrants];

function load(): Map<VerticalSlug, Catalog> {
  const m = new Map<VerticalSlug, Catalog>();
  for (const raw of RAW) {
    assertCatalog(raw);
    if (m.has(raw.slug)) throw new Error(`duplicate catalog ${raw.slug}`);
    m.set(raw.slug, raw);
  }
  for (const s of VERTICAL_SLUGS) if (!m.has(s)) throw new Error(`missing catalog ${s}`);
  return m;
}

/** Validated at module load; an invalid catalog fails the deploy/startup rather than serving bad data. */
export const CATALOGS = load();

export function getCatalog(slug: string): Catalog | undefined {
  return (VERTICAL_SLUGS as readonly string[]).includes(slug) ? CATALOGS.get(slug as VerticalSlug) : undefined;
}

export function getProvider(catalog: Catalog, id: string): Provider | undefined {
  return catalog.providers.find((p) => p.id === id);
}

export function allCatalogs(): Catalog[] {
  return VERTICAL_SLUGS.map((s) => CATALOGS.get(s)!).filter(Boolean) as Catalog[];
}

export function tierLabel(c: Catalog): string {
  return c.tier === 1 ? "Tier 1" : c.tier === 2 ? "Tier 2" : "Extra";
}
