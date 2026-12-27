#!/usr/bin/env node
/**
 * Update per-provider liveness & lastVerifiedAt across Port of Call catalogs,
 * appending a compact (<50-token) diff entry to catalog.changes[] ONLY when
 * a provider's or catalog's liveness status actually changes.
 *
 * Usage:
 *   node scripts/update-liveness.mjs [--report path/to/report.json] [--vertical slug] [--date YYYY-MM-DD] [--dry-run]
 *
 * Report JSON format (optional; when omitted, performs live HEAD/GET checks):
 *   {
 *     "portofcall-vpn": { "nordvpn": "ok", "surfshark": "degraded" }
 *   }
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CATALOG_DIR = path.resolve(__dirname, "../src/catalogs");
const VALID_STATUSES = new Set(["ok", "degraded", "unreachable"]);

function parseArgs(argv) {
  const opts = { report: null, vertical: null, date: null, dryRun: false, timeoutMs: 8000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--report") opts.report = argv[++i];
    else if (a === "--vertical") opts.vertical = argv[++i];
    else if (a === "--date") opts.date = argv[++i];
    else if (a === "--timeout-ms") opts.timeoutMs = Number(argv[++i]) || 8000;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--help" || a === "-h") {
      console.log("Usage: node scripts/update-liveness.mjs [--report report.json] [--vertical slug] [--date YYYY-MM-DD] [--dry-run]");
      process.exit(0);
    }
  }
  return opts;
}

async function probeUrl(url, timeoutMs) {
  for (const method of ["HEAD", "GET"]) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        redirect: "follow",
        signal: ctrl.signal,
        headers: { "User-Agent": "Port of CallLivenessCheck/1.0 (+https://portofcall.pneumaform.com)" },
      });
      clearTimeout(timer);
      if (res.status >= 200 && res.status < 400) return "ok";
      if (res.status === 405 && method === "HEAD") continue;
      if (res.status === 403 || res.status === 429 || res.status >= 500) return "degraded";
      return "unreachable";
    } catch {
      clearTimeout(timer);
      if (method === "HEAD") continue;
      return "unreachable";
    }
  }
  return "unreachable";
}

function summarizeCatalogLiveness(statuses) {
  if (statuses.length === 0) return "not_checked";
  if (statuses.every((s) => s === "ok")) return "ok";
  if (statuses.every((s) => s === "unreachable")) return "unreachable";
  return "degraded";
}

function shortChangeSummary(changedCount, overall) {
  const s = changedCount === 1 ? `1 liveness -> ${overall}` : `${changedCount} liveness -> ${overall}`;
  return s.slice(0, 32);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const now = opts.date ? new Date(`${opts.date}T00:00:00.000Z`) : new Date();
  const isoTimestamp = now.toISOString();
  const isoDate = isoTimestamp.slice(0, 10);

  let report = null;
  if (opts.report) {
    report = JSON.parse(fs.readFileSync(path.resolve(opts.report), "utf8"));
  }

  const files = fs
    .readdirSync(CATALOG_DIR)
    .filter((f) => f.endsWith(".json") && (!opts.vertical || f === `${opts.vertical}.json`))
    .sort();

  const summary = [];

  for (const file of files) {
    const fullPath = path.join(CATALOG_DIR, file);
    const catalog = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    const reportForCat = report ? report[catalog.slug] : null;
    if (report && !reportForCat) continue;

    let providerStatusChanged = 0;
    const statuses = [];

    for (const p of catalog.providers) {
      let nextStatus;
      if (reportForCat) {
        if (!(p.id in reportForCat)) {
          statuses.push(p.liveness ?? catalog.liveness ?? "not_checked");
          continue;
        }
        nextStatus = reportForCat[p.id];
        if (!VALID_STATUSES.has(nextStatus)) {
          throw new Error(`Invalid status "${nextStatus}" for ${catalog.slug}/${p.id}`);
        }
      } else {
        nextStatus = await probeUrl(p.destinationUrl, opts.timeoutMs);
      }

      const prevStatus = p.liveness ?? catalog.liveness;
      if (prevStatus !== nextStatus) providerStatusChanged++;
      p.liveness = nextStatus;
      p.lastVerifiedAt = isoTimestamp;
      statuses.push(nextStatus);
    }

    const prevCatalogLiveness = catalog.liveness;
    const nextCatalogLiveness = summarizeCatalogLiveness(statuses.filter((s) => s !== "not_checked"));
    catalog.liveness = nextCatalogLiveness;
    catalog.lastVerified = isoTimestamp;

    const statusChanged = providerStatusChanged > 0 || prevCatalogLiveness !== nextCatalogLiveness;
    if (statusChanged) {
      catalog.version += 1;
      catalog.updated = isoDate;
      catalog.changes.push({
        version: catalog.version,
        date: isoDate,
        code: "liveness_change",
        summary: shortChangeSummary(Math.max(1, providerStatusChanged), nextCatalogLiveness),
      });
    }

    if (!opts.dryRun) {
      fs.writeFileSync(fullPath, JSON.stringify(catalog, null, 2) + "\n", "utf8");
    }

    summary.push({
      slug: catalog.slug,
      liveness: nextCatalogLiveness,
      providerStatusChanged,
      version: catalog.version,
      diffAppended: statusChanged,
    });
  }

  console.log(JSON.stringify({ dryRun: opts.dryRun, date: isoDate, updated: summary }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
