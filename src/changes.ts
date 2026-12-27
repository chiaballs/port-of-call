import type { Catalog } from "./schema";

/**
 * Compact diff feed, guaranteed < 50 tokens: the body is kept under 50 UTF-8 bytes, and no tokenizer
 * can emit more tokens than there are bytes, so bytes < 50 => tokens < 50.
 */
export const MAX_CHANGES_BYTES = 49;

export type Since =
  | { kind: "none" }
  | { kind: "version"; version: number }
  | { kind: "time"; date: string };

/** Parse ?since= as a catalog version (integer) or an ISO-8601 date/datetime. */
export function parseSince(raw: string | null): Since | undefined {
  if (raw === null || raw === "") return { kind: "none" };
  if (/^\d{1,6}$/.test(raw)) return { kind: "version", version: Number(raw) };
  const m = /^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.exec(raw);
  if (m && !Number.isNaN(Date.parse(raw))) return { kind: "time", date: m[1]! };
  return undefined;
}

export function changesFeed(catalog: Catalog, since: Since | number = { kind: "none" }): { body: string; bytes: number } {
  const s: Since = typeof since === "number" ? { kind: "version", version: since } : since;
  const latest = catalog.changes[catalog.changes.length - 1]!;
  let changed;
  if (s.kind === "version") changed = catalog.changes.filter((c) => c.version > s.version);
  else if (s.kind === "time") changed = catalog.changes.filter((c) => c.date > s.date);
  else changed = catalog.changes.slice(-1);
  const feed = {
    v: catalog.version,
    d: latest.date.replace(/-/g, ""),
    s: changed.length === 0 ? "none" : [...new Set(changed.map((c) => c.summary))].join(";").slice(0, 24),
  };
  let body = JSON.stringify(feed);
  // Hard guarantee: shrink the summary until the body is < 50 bytes (< 50 tokens).
  while (new TextEncoder().encode(body).length > MAX_CHANGES_BYTES && feed.s.length > 0) {
    feed.s = feed.s.slice(0, -1).replace(/[;,]$/, "");
    body = JSON.stringify(feed);
  }
  const bytes = new TextEncoder().encode(body).length;
  return { body, bytes };
}

/** Conservative token upper bound: one token per UTF-8 byte. */
export function tokenUpperBound(body: string): number {
  return new TextEncoder().encode(body).length;
}
