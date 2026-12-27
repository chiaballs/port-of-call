import { isHttpsUrl, type Catalog, type Provider } from "./schema";
import { getProvider } from "./catalogs";

export type ClickSrc = "mcp" | "web";

export function parseSrc(v: string | null): ClickSrc {
  return v === "mcp" ? "mcp" : "web";
}

/** Sub-ID format: <vertical>_<provider>_<mcp|web> */
export function subId(vertical: string, provider: string, src: ClickSrc): string {
  return `${vertical}_${provider}_${src}`;
}

/**
 * Build the redirect allow-list purely from the static catalogs: key `${vertical}/${provider}`.
 * Nothing from the request other than the path IDs is ever used to choose a destination.
 */
export function buildAllowlist(catalogs: Catalog[]): Map<string, Provider> {
  const m = new Map<string, Provider>();
  for (const c of catalogs) for (const p of c.providers) m.set(`${c.slug}/${p.id}`, p);
  return m;
}

export interface ResolvedTarget {
  url: string;
  subId: string;
  affiliate: boolean;
}

/**
 * Resolve the outbound URL strictly by (vertical, provider) from the catalog allow-list.
 * Returns undefined for unknown pairs. Uses the affiliate template only when configured.
 */
export function resolveTarget(catalog: Catalog | undefined, providerId: string, src: ClickSrc): ResolvedTarget | undefined {
  if (!catalog) return undefined;
  const p = getProvider(catalog, providerId);
  if (!p) return undefined;
  const sid = subId(catalog.slug, p.id, src);
  let url = p.destinationUrl;
  let affiliate = false;
  if (p.affiliateConfigured && p.affiliateUrlTemplate) {
    url = p.affiliateUrlTemplate.split("{sub_id}").join(encodeURIComponent(sid));
    affiliate = true;
  }
  if (!isHttpsUrl(url)) return undefined; // fail closed
  return { url, subId: sid, affiliate };
}

/** Official provider hostnames, used for documentation/tests of the allow-list. */
export function allowedHosts(catalogs: Catalog[]): Set<string> {
  const s = new Set<string>();
  for (const c of catalogs) for (const p of c.providers) {
    s.add(new URL(p.destinationUrl).hostname);
    if (p.affiliateConfigured && p.affiliateUrlTemplate) s.add(new URL(p.affiliateUrlTemplate.replace("{sub_id}", "x")).hostname);
  }
  return s;
}
