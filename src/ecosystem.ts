/**
 * Related-ecosystem cross-links (portofcall-ai-infra only): factual pointers to separate projects.
 * Pre-launch entries (publicDiscoveryUrl null) expose structured facts only: no URL, no handoff, no redirect.
 * Live entries expose a Port of Call human handoff path only; the destination is resolved from the static
 * catalog after an explicit human click. Nothing here fetches external URLs.
 */
import type { Catalog, RelatedEcosystemEntry } from "./schema";
import { isHttpsUrl } from "./schema";

export const ECOSYSTEM_NOTE =
  "Factual cross-link to a separate project and repository. Not a listed provider, not ranked, no referral.";

export function relatedEcosystem(c: Catalog): RelatedEcosystemEntry[] {
  return c.relatedEcosystem ?? [];
}

export function getRelatedEcosystem(c: Catalog, id: string): RelatedEcosystemEntry | undefined {
  return relatedEcosystem(c).find((r) => r.id === id);
}

/** True only when the entry is live AND has a verified https public URL. */
export function ecosystemLinkable(r: RelatedEcosystemEntry): boolean {
  return r.status === "live" && isHttpsUrl(r.publicDiscoveryUrl);
}

export function ecosystemHandoffPath(c: Catalog, r: RelatedEcosystemEntry, src: "mcp" | "web"): string | null {
  return ecosystemLinkable(r) ? `/${c.slug}/go/${r.id}?src=${src}` : null;
}

/** Structured facts for agents (catalog-relative handoff paths; null while pre-launch). */
export function ecosystemFacts(c: Catalog, origin = "") {
  return relatedEcosystem(c).map((r) => {
    const mcp = ecosystemHandoffPath(c, r, "mcp");
    const web = ecosystemHandoffPath(c, r, "web");
    return {
      id: r.id,
      name: r.name,
      category: r.category,
      summary: r.summary,
      status: r.status,
      public_discovery_url: ecosystemLinkable(r) ? r.publicDiscoveryUrl : null,
      human_handoff_url: mcp ? origin + mcp : null,
      human_handoff_url_web: web ? origin + web : null,
      referral: false,
      separate_project: true,
      note: r.status === "pre_launch" ? "Pre-launch: no public URL is available yet." : ECOSYSTEM_NOTE,
    };
  });
}
