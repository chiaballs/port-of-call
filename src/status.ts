import { allCatalogs, tierLabel } from "./catalogs";
import { SERVER_VERSION } from "./mcp";

/**
 * Public status snapshot built only from static catalog metadata. No outbound checks are made at
 * request time (zero server-side fetching). last_verified stays null until a liveness check has run
 * and its result has been written into the catalog.
 */
export function statusSnapshot(now = new Date()) {
  const verticals = allCatalogs().map((c) => ({
    vertical: c.slug,
    name: c.name,
    tier: tierLabel(c),
    catalog_version: c.version,
    catalog_updated: c.updated,
    provider_count: c.providers.length,
    liveness: c.liveness,
    last_verified: c.lastVerified,
    mcp_endpoint: `/${c.slug}/mcp`,
    changes_feed: `/${c.slug}/changes`,
  }));
  const checked = verticals.filter((v) => v.last_verified !== null).length;
  return {
    service: "portofcall",
    version: SERVER_VERSION,
    generated_at: now.toISOString(),
    overall: checked === 0 ? "not_checked" : verticals.every((v) => v.liveness === "ok") ? "ok" : "degraded",
    verticals_checked: checked,
    verticals_total: verticals.length,
    note: "liveness/last_verified reflect the last recorded liveness check. 'not_checked' means no check has been recorded yet.",
    verticals,
  };
}
