/**
 * Queryable spec sheet for agents.
 *
 * Every provider is exposed with a normalized `spec` object:
 *   startingPriceMonthlyUsd  number | null   lowest verified monthly price in USD (0 when a verified $0 plan exists); null when not verified, quote-only, or priced in another currency
 *   pricingModel             "free" | "freemium" | "subscription" | "usage_based" | "quote_only" | "see_official_pricing"
 *   pricingNotes             short factual note (never invented numbers)
 *   freeTier                 boolean | null  (null = not verified)
 *   freeTierLimits           string | null
 *   apiSupport               boolean | null
 *   mcpSupport               boolean | null
 *   mcpUrl / docsUrl         verified https URLs or null
 *   bestFor                  short descriptive use-case tags (category facts, not recommendations)
 *   verifiedOn               ISO date the spec values were checked, or null
 *
 * Flags are derived from the catalog's verified agentReadiness values ("unknown" -> null).
 * Prices are only filled from VERIFIED_PRICING below, each checked on the provider's official pricing page.
 */
import type { Catalog, Provider, ReadinessFlag } from "./schema";

export const PRICING_MODELS = ["free", "freemium", "subscription", "usage_based", "quote_only", "see_official_pricing"] as const;
export type PricingModel = (typeof PRICING_MODELS)[number];

export interface SpecSheet {
  startingPriceMonthlyUsd: number | null;
  pricingModel: PricingModel;
  pricingNotes: string;
  freeTier: boolean | null;
  freeTierLimits: string | null;
  apiSupport: boolean | null;
  mcpSupport: boolean | null;
  mcpUrl: string | null;
  docsUrl: string | null;
  bestFor: string[];
  verifiedOn: string | null;
}

interface VerifiedPricing {
  startingPriceMonthlyUsd: number | null;
  pricingModel: PricingModel;
  pricingNotes: string;
  verifiedOn: string;
  mcpUrl?: string;
  docsUrl?: string;
  bestFor?: string[];
}

const SEE_OFFICIAL = "Pricing is not stored as a verified number. See the provider's official site for current pricing.";

/**
 * Prices verified on official pricing pages on 2026-12-24. startingPriceMonthlyUsd is the lowest
 * verified monthly USD price, counting a verified $0 plan as 0. Promotional first-month prices are not used.
 */
export const VERIFIED_PRICING: Record<string, VerifiedPricing> = {
  "portofcall-scraping/apify": { startingPriceMonthlyUsd: 0, pricingModel: "freemium", pricingNotes: "Free plan $0 with $5 free usage renewing monthly; Starter $19/month plus pay as you go (apify.com/pricing).", verifiedOn: "2026-12-24" },
  "portofcall-scraping/bright-data": { startingPriceMonthlyUsd: 0, pricingModel: "freemium", pricingNotes: "Free tier $0/month with 5,000 credits every month; paid usage is pay-as-you-go per product (brightdata.com/pricing).", verifiedOn: "2026-12-24" },
  "portofcall-scraping/scrapingbee": { startingPriceMonthlyUsd: 19, pricingModel: "subscription", pricingNotes: "Lowest standard plan Hobby $19/mo; new accounts get 1,000 free API credits with no credit card required (scrapingbee.com/pricing).", verifiedOn: "2026-12-24", mcpUrl: "https://mcp.scrapingbee.com/mcp", docsUrl: "https://www.scrapingbee.com/documentation/" },
  "portofcall-devtools/elevenlabs": { startingPriceMonthlyUsd: 0, pricingModel: "freemium", pricingNotes: "Free plan $0/mo with 10k credits per month; Starter regular price $6 per month after a promotional first month (elevenlabs.io/pricing).", verifiedOn: "2026-12-24" },
  "portofcall-devtools/n8n": { startingPriceMonthlyUsd: null, pricingModel: "subscription", pricingNotes: "n8n Cloud Starter is listed in euros (20 EUR/mo, billed annually), so no USD monthly price is stored. Free self-hosted Community Edition available (n8n.io/pricing).", verifiedOn: "2026-12-24" },
  "portofcall-ai-infra/supabase": { startingPriceMonthlyUsd: 0, pricingModel: "freemium", pricingNotes: "Free plan $0/month (limit of 2 active projects); Pro from $25/month (supabase.com/pricing).", verifiedOn: "2026-12-24" },
  "portofcall-ai-infra/browserbase": { startingPriceMonthlyUsd: 0, pricingModel: "freemium", pricingNotes: "Free Plan $0/mo; Developer Plan $20/mo (browserbase.com/pricing).", verifiedOn: "2026-12-24" },
  "portofcall-ai-infra/e2b": { startingPriceMonthlyUsd: 0, pricingModel: "freemium", pricingNotes: "Hobby tier free with $100 one-time usage credit; Pro $150/month plus usage costs (e2b.dev/pricing).", verifiedOn: "2026-12-24" },
  "portofcall-ai-infra/cloudflare-workers": { startingPriceMonthlyUsd: 0, pricingModel: "freemium", pricingNotes: "Workers Free plan has no charge within daily limits; Workers Paid plan minimum charge $5 USD per month (developers.cloudflare.com Workers pricing).", verifiedOn: "2026-12-24" },
  "portofcall-b2b-saas/quaderno": { startingPriceMonthlyUsd: null, pricingModel: "subscription", pricingNotes: "see_official_pricing: the official pricing page lists monthly plan amounts without a currency symbol, so no USD price is stored (quaderno.io/pricing).", verifiedOn: "2026-12-24", docsUrl: "https://developers.quaderno.io/api/" },
};

const tri = (v: ReadinessFlag | undefined): boolean | null => (v === true ? true : v === false ? false : null);

function tag(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Descriptive use-case tags derived from verified catalog categories (and insurance lines). Not rankings. */
function bestForTags(catalog: Catalog, p: Provider): string[] {
  const tags = new Set<string>();
  if (p.category) tags.add(tag(p.category));
  for (const pc of p.productCategories ?? []) tags.add(tag(pc));
  if (catalog.insuranceDirectory) for (const l of p.linesOfBusiness ?? []) tags.add(tag(l));
  return [...tags].filter(Boolean).slice(0, 8);
}

export function specSheet(catalog: Catalog, p: Provider): SpecSheet {
  const a = p.agentReadiness;
  const v = VERIFIED_PRICING[catalog.slug + "/" + p.id];
  const freeTier = tri(a?.hasFreeTier);
  let model: PricingModel = v?.pricingModel ?? "see_official_pricing";
  if (!v && p.decision?.signupFriction === "sales_or_demo_required") model = "quote_only";
  return {
    startingPriceMonthlyUsd: v ? v.startingPriceMonthlyUsd : null,
    pricingModel: model,
    pricingNotes: v ? v.pricingNotes : model === "quote_only" ? "Quote-only or sales-led pricing; no public monthly price is stored." : SEE_OFFICIAL,
    freeTier,
    freeTierLimits: p.decision?.freeTierLimits ?? null,
    apiSupport: tri(a?.hasRestApi),
    mcpSupport: tri(a?.hasOfficialMcp),
    mcpUrl: v?.mcpUrl ?? null,
    docsUrl: v?.docsUrl ?? null,
    bestFor: v?.bestFor ?? bestForTags(catalog, p),
    verifiedOn: v?.verifiedOn ?? a?.lastVerified ?? null,
  };
}

export interface SpecFilters {
  maxPriceMonthlyUsd?: number;
  freeTierOnly?: boolean;
  apiRequired?: boolean;
  mcpRequired?: boolean;
  bestFor?: string;
}

export const SPEC_FILTER_KEYS = ["maxPriceMonthlyUsd", "freeTierOnly", "apiRequired", "mcpRequired", "bestFor"] as const;

const truthy = (v: unknown): boolean | undefined | "bad" => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v === "boolean") return v;
  if (v === "true") return true;
  if (v === "false") return false;
  return "bad";
};

/** Parse spec-sheet filters from MCP arguments or query strings. Returns an error string when malformed. */
export function parseSpecFilters(o: Record<string, unknown>): { ok: true; filters: SpecFilters } | { ok: false; error: string } {
  const f: SpecFilters = {};
  const mp = o.maxPriceMonthlyUsd;
  if (mp !== undefined && mp !== null && mp !== "") {
    const n = typeof mp === "number" ? mp : typeof mp === "string" && /^\d+(?:\.\d+)?$/.test(mp) ? Number(mp) : NaN;
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return { ok: false, error: "maxPriceMonthlyUsd must be a non-negative number" };
    f.maxPriceMonthlyUsd = n;
  }
  for (const k of ["freeTierOnly", "apiRequired", "mcpRequired"] as const) {
    const t = truthy(o[k]);
    if (t === "bad") return { ok: false, error: `${k} must be a boolean (true or false)` };
    if (t !== undefined) f[k] = t;
  }
  if (o.bestFor !== undefined && o.bestFor !== null && o.bestFor !== "") {
    if (typeof o.bestFor !== "string" || o.bestFor.length > 60) return { ok: false, error: "bestFor must be a string (<=60 chars)" };
    f.bestFor = o.bestFor;
  }
  return { ok: true, filters: f };
}

export function hasSpecFilters(f: SpecFilters): boolean {
  return SPEC_FILTER_KEYS.some((k) => f[k] !== undefined && f[k] !== false);
}

/** Apply spec filters. Unverified (null) values never satisfy a requirement. */
export function applySpecFilters(catalog: Catalog, list: Provider[], f: SpecFilters): { providers: Provider[]; notes: string[] } {
  const notes: string[] = [];
  let out = list;
  if (f.maxPriceMonthlyUsd !== undefined) {
    const before = out.length;
    out = out.filter((p) => {
      const s = specSheet(catalog, p).startingPriceMonthlyUsd;
      return s !== null && s <= f.maxPriceMonthlyUsd!;
    });
    if (before !== out.length) notes.push(`maxPriceMonthlyUsd keeps only providers with a verified monthly USD starting price at or below the limit; ${before - out.length} provider(s) with higher, unverified, quote-only or non-USD pricing were excluded.`);
  }
  const req: [keyof SpecFilters, (s: SpecSheet) => boolean | null][] = [
    ["freeTierOnly", (s) => s.freeTier],
    ["apiRequired", (s) => s.apiSupport],
    ["mcpRequired", (s) => s.mcpSupport],
  ];
  for (const [k, get] of req) {
    if (f[k] === true) {
      const before = out.length;
      out = out.filter((p) => get(specSheet(catalog, p)) === true);
      if (before !== out.length) notes.push(`${k} matches verified values only; ${before - out.length} provider(s) without a verified match were excluded.`);
    }
  }
  if (f.bestFor) {
    const q = tag(f.bestFor);
    const words = f.bestFor.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    out = out.filter((p) => {
      const s = specSheet(catalog, p);
      const hay = [...s.bestFor, tag(p.name), p.summary.toLowerCase()].join(" ");
      return (q.length > 0 && s.bestFor.some((t) => t.includes(q))) || (words.length > 0 && words.every((w) => hay.includes(w)));
    });
  }
  return { providers: out, notes };
}

/** Public spec-sheet row: structured specs plus the clean human handoff URL. Never includes affiliate or destination URLs. */
export function specRow(catalog: Catalog, p: Provider, origin: string) {
  return {
    id: p.id,
    name: p.name,
    vertical: catalog.slug,
    category: p.category,
    summary: p.summary,
    spec: specSheet(catalog, p),
    referral_program_configured: p.affiliateConfigured,
    human_handoff_url: `${origin}/${catalog.slug}/go/${p.id}?src=mcp`,
    human_handoff_url_web: `${origin}/${catalog.slug}/go/${p.id}?src=web`,
  };
}
