import { AGENT_READINESS_FLAGS, isUsState, type AgentReadiness, type Catalog, type Provider, type ReadinessFlag } from "./schema";
import { applySpecFilters, parseSpecFilters, specSheet, SPEC_FILTER_KEYS, type SpecFilters } from "./spec";

export type { SpecFilters };

export type SortKey = "name" | "id" | "interface_type";
export const SORT_KEYS: SortKey[] = ["name", "id", "interface_type"];

export interface Filters extends SpecFilters {
  state?: string;
  line_of_business?: string;
  naics?: string;
  interface_type?: "mcp" | "web_clickout";
  category?: string;
  query?: string;
  sort?: SortKey;
  hasOfficialMcp?: boolean;
  hasRestApi?: boolean;
  hasFreeTier?: boolean;
  payAsYouGo?: boolean;
  selfServeSignup?: boolean;
}

/** Agent-readiness filters (booleans). Match only providers whose verified flag equals the requested value. */
export const READINESS_FILTER_KEYS = AGENT_READINESS_FLAGS;
export type ReadinessFilterKey = (typeof READINESS_FILTER_KEYS)[number];

const FILTER_KEYS: string[] = ["state", "line_of_business", "naics", "interface_type", "category", "query", "sort", ...READINESS_FILTER_KEYS, ...SPEC_FILTER_KEYS];

/** Strict validation of filter input. Unknown keys or malformed values produce an error. */
export function validateFilters(input: unknown, insurance: boolean): { ok: true; filters: Filters } | { ok: false; error: string } {
  if (input === undefined || input === null) return { ok: true, filters: {} };
  if (typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "filters must be an object" };
  const o = input as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!FILTER_KEYS.includes(k)) return { ok: false, error: `unknown filter "${k.slice(0, 40)}"` };
  const f: Filters = {};
  for (const k of FILTER_KEYS) {
    if ((SPEC_FILTER_KEYS as readonly string[]).includes(k)) continue;
    const v = o[k];
    if (v === undefined || v === null || v === "") continue;
    if ((READINESS_FILTER_KEYS as readonly string[]).includes(k)) {
      // Accept JSON booleans (MCP) and "true"/"false" strings (query strings).
      if (typeof v === "boolean") (f as Record<string, unknown>)[k] = v;
      else if (v === "true" || v === "false") (f as Record<string, unknown>)[k] = v === "true";
      else return { ok: false, error: `filter "${k}" must be a boolean (true or false)` };
      continue;
    }
    if (typeof v !== "string" || v.length > 100) return { ok: false, error: `filter "${k}" must be a string (<=100 chars)` };
    (f as Record<string, string>)[k] = v;
  }
  const sf = parseSpecFilters(o);
  if (!sf.ok) return { ok: false, error: sf.error };
  Object.assign(f, sf.filters);
  if (!insurance) {
    for (const k of ["state", "line_of_business", "naics", "interface_type"] as const) {
      if (f[k] !== undefined && k !== "interface_type") return { ok: false, error: `filter "${k}" is not supported` };
    }
  }
  if (f.state !== undefined) {
    f.state = f.state.toUpperCase();
    if (!isUsState(f.state)) return { ok: false, error: "state must be a 2-letter US state or DC code" };
  }
  if (f.line_of_business !== undefined && !/^[a-z-]{1,40}$/.test(f.line_of_business)) return { ok: false, error: "invalid line_of_business" };
  if (f.naics !== undefined && !/^\d{2,6}$/.test(f.naics)) return { ok: false, error: "naics must be 2-6 digits" };
  if (f.interface_type !== undefined && f.interface_type !== "mcp" && f.interface_type !== "web_clickout") return { ok: false, error: "interface_type must be mcp or web_clickout" };
  if (f.category !== undefined && !/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/.test(f.category)) return { ok: false, error: "invalid category" };
  if (f.sort !== undefined && !SORT_KEYS.includes(f.sort)) return { ok: false, error: `sort must be one of ${SORT_KEYS.join(", ")} (objective sorting only)` };
  return { ok: true, filters: f };
}

export interface FilterOutcome {
  providers: Provider[];
  notes: string[];
}

/** Apply filters and objective sorting. Never ranks by quality, price or preference. */
export function applyFilters(catalog: Catalog, f: Filters): FilterOutcome {
  const notes: string[] = [];
  let list = [...catalog.providers];
  if (f.interface_type) list = list.filter((p) => p.interfaceType === f.interface_type);
  const rKeys = READINESS_FILTER_KEYS.filter((k) => f[k] !== undefined);
  if (rKeys.length) {
    const before = list.length;
    // "unknown" flags never match true or false: unverified attributes are not asserted either way.
    list = list.filter((p) => rKeys.every((k) => p.agentReadiness !== undefined && p.agentReadiness[k] === f[k]));
    const unknown = before - list.length;
    if (unknown > 0) notes.push(`Agent-readiness filters match verified values only; providers with "unknown" or non-matching values are excluded.`);
  }
  if (f.category) list = list.filter((p) => p.category === f.category || (p.productCategories ?? []).includes(f.category!));
  if (f.query) {
    const q = f.query.toLowerCase();
    list = list.filter((p) => p.name.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q) || p.id.includes(q) || (p.productCategories ?? []).some((pc) => pc.includes(q) || pc.replace(/-/g, " ").includes(q)));
  }
  if (catalog.insuranceDirectory) {
    if (f.line_of_business) list = list.filter((p) => (p.linesOfBusiness ?? []).includes(f.line_of_business!));
    if (f.state) {
      const unverified = list.filter((p) => p.stateAvailability !== "verified");
      list = list.filter((p) => p.stateAvailability === "verified" && (p.states ?? []).includes(f.state!));
      if (unverified.length) notes.push(`State availability is unverified for ${unverified.length} provider(s); they are excluded from state-filtered results. Check each provider's official site.`);
    }
    if (f.naics) {
      const unverified = list.filter((p) => p.naicsStatus !== "verified");
      list = list.filter((p) => p.naicsStatus === "verified" && (p.naicsSupported ?? []).some((n) => f.naics!.startsWith(n) || n.startsWith(f.naics!)));
      if (unverified.length) notes.push(`NAICS support is unverified for ${unverified.length} provider(s); they are excluded from NAICS-filtered results.`);
    }
  }
  const spec = applySpecFilters(catalog, list, f);
  list = spec.providers;
  notes.push(...spec.notes);
  const sort = f.sort ?? "name";
  list.sort((a, b) => {
    if (sort === "interface_type") {
      const c = a.interfaceType.localeCompare(b.interfaceType);
      if (c !== 0) return c;
    }
    if (sort === "id") return a.id.localeCompare(b.id);
    return a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id);
  });
  return { providers: list, notes };
}

/** Seller-owned payment rail metadata, passed through as data only. Port of Call never fetches, proxies or settles it. */
export function micropaymentInfo(p: Provider) {
  const m = p.micropayment!;
  return {
    protocol: m.protocol,
    asset: m.asset,
    unit_price_usd: m.unitPriceUsd,
    pricing_unit: m.pricingUnit,
    seller_payment_endpoint: m.sellerPaymentEndpoint,
    custodial: false,
    note: "Seller-owned payment endpoint. Port of Call does not process, hold or route payments.",
  };
}

/** Agent-readiness metadata for public responses (null when a provider has none recorded). */
export function readinessOf(p: Provider): AgentReadiness | null {
  return p.agentReadiness ?? null;
}

const flagChar = (v: ReadinessFlag | undefined) => (v === true ? "1" : v === false ? "0" : "u");

/**
 * Compact readiness encoding: 5 chars in order mcp, api, free, payg, signup; 1 = yes, 0 = no, u = unknown.
 * Keeps compact MCP responses small.
 */
export const READINESS_LEGEND = "chars: mcp,api,free,payg,signup; 1=yes 0=no u=unknown";
export function compactReadiness(p: Provider): string {
  const a = p.agentReadiness;
  return AGENT_READINESS_FLAGS.map((k) => flagChar(a?.[k])).join("");
}

/** Same-category peers sorted alphabetically by name then id (excluding p itself). */
export function sameCategoryPeers(catalog: Catalog, p: Provider): Provider[] {
  return catalog.providers
    .filter((o) => o.id !== p.id && o.category === p.category)
    .sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id));
}

/** Compact decision highlights for comparison matrices and handoff cards (zero dollar prices). */
export function decisionHighlights(p: Provider): Record<string, unknown> | undefined {
  const d = p.decision;
  if (!d) return undefined;
  const out: Record<string, unknown> = { signup_friction: d.signupFriction };
  if (d.contractTerms?.renewalPriceHigherThanIntro !== undefined) out.renewal_jump = d.contractTerms.renewalPriceHigherThanIntro;
  if (d.contractTerms?.refundWindow) out.refund_window = d.contractTerms.refundWindow;
  if (d.contractTerms?.minTerm) out.min_term = d.contractTerms.minTerm;
  if (d.contractTerms?.minSeats) out.min_seats = d.contractTerms.minSeats;
  if (d.freeTierLimits) out.free_tier_limits = d.freeTierLimits;
  if (d.coverage) out.coverage = d.coverage;
  if (d.dealbreakers?.length) out.dealbreakers = d.dealbreakers;
  out.verified_on = d.verifiedOn;
  return out;
}

/** Public facts returned to agents. Deliberately excludes destination and affiliate URLs. */
export function providerFacts(catalog: Catalog, p: Provider, origin: string) {
  const base: Record<string, unknown> = {
    id: p.id,
    name: p.name,
    vertical: catalog.slug,
    summary: p.summary,
    category: p.category,
    interface_type: p.interfaceType,
    official_site_host: new URL(p.destinationUrl).hostname,
    pricing: p.pricing,
    spec: specSheet(catalog, p),
    facts: p.facts,
    facts_note: p.factsNote,
    ...(p.productCategories ? { product_categories: p.productCategories } : {}),
    affiliate_program_configured: p.affiliateConfigured,
    affiliate_network: p.network,
    agent_readiness: readinessOf(p),
    human_handoff_url: `${origin}/${catalog.slug}/go/${p.id}?src=mcp`,
    sub_id_template: `${catalog.slug}_${p.id}_<mcp|web>`,
  };
  if (p.micropayment) {
    base.micropayment = micropaymentInfo(p);
  }
  if (p.decision) {
    base.decision = p.decision;
  }
  base.liveness = p.liveness ?? catalog.liveness;
  base.last_verified_at = p.lastVerifiedAt ?? catalog.lastVerified;
  if (catalog.insuranceDirectory) {
    base.lines_of_business = p.linesOfBusiness;
    base.lines_of_business_note = p.linesOfBusinessNote;
    base.states = p.states;
    base.state_availability = p.stateAvailability;
    base.state_note = p.stateNote;
    base.naics_supported = p.naicsSupported;
    base.naics_status = p.naicsStatus;
    base.program_type = p.programType;
    base.compensation = "flat-fee click/lead/quote arrangements only; none configured";
  }
  return base;
}

export const HANDOFF_NOTICE =
  "Human handoff: present human_handoff_url to the user to open in their own browser. Do not prefetch, open, or follow it automatically.";

export const COMPACT_HANDOFF_NOTICE = "No prefetch.";

export const INSURANCE_NOTICE =
  "Port of Call is a neutral, unlicensed insurance directory. It does not sell, solicit, or negotiate insurance and does not provide advice or recommendations. Listing order is objective (alphabetical or by interface type). Health, Medicare and ACA plans are not listed.";

export interface Constraints {
  category?: string;
  interface_type?: "mcp" | "web_clickout";
  requires_mcp?: boolean;
  requires_rest_api?: boolean;
  requires_free_tier?: boolean;
  requires_pay_as_you_go?: boolean;
  requires_self_serve?: boolean;
  requires_webhooks?: boolean;
  requires_cli?: boolean;
  requires_sdk?: boolean;
  requires_soc2?: boolean;
  requires_gdpr?: boolean;
  exclude_renewal_jump?: boolean;
  coverage_includes?: string;
  state?: string;
  line_of_business?: string;
}

const CONSTRAINT_BOOL_KEYS = [
  "requires_mcp",
  "requires_rest_api",
  "requires_free_tier",
  "requires_pay_as_you_go",
  "requires_self_serve",
  "requires_webhooks",
  "requires_cli",
  "requires_sdk",
  "requires_soc2",
  "requires_gdpr",
  "exclude_renewal_jump",
] as const;

const CONSTRAINT_KEYS: readonly string[] = [
  "category",
  "interface_type",
  "coverage_includes",
  "state",
  "line_of_business",
  ...CONSTRAINT_BOOL_KEYS,
];

/** Strict validation for match_constraints inputs. */
export function validateConstraints(input: unknown, insurance: boolean): { ok: true; constraints: Constraints } | { ok: false; error: string } {
  if (input === undefined || input === null) return { ok: true, constraints: {} };
  if (typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "constraints must be an object" };
  const o = input as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!CONSTRAINT_KEYS.includes(k)) return { ok: false, error: `unknown constraint "${k.slice(0, 40)}"` };
  const c: Constraints = {};
  for (const k of CONSTRAINT_KEYS) {
    const v = o[k];
    if (v === undefined || v === null || v === "") continue;
    if ((CONSTRAINT_BOOL_KEYS as readonly string[]).includes(k)) {
      if (typeof v !== "boolean") return { ok: false, error: `constraint "${k}" must be a boolean` };
      (c as Record<string, unknown>)[k] = v;
      continue;
    }
    if (typeof v !== "string" || v.length > 100) return { ok: false, error: `constraint "${k}" must be a string (<=100 chars)` };
    (c as Record<string, string>)[k] = v;
  }
  if (!insurance) {
    for (const k of ["state", "line_of_business"] as const) {
      if (c[k] !== undefined) return { ok: false, error: `constraint "${k}" is not supported` };
    }
  }
  if (c.state !== undefined) {
    c.state = c.state.toUpperCase();
    if (!isUsState(c.state)) return { ok: false, error: "state must be a 2-letter US state or DC code" };
  }
  if (c.line_of_business !== undefined && !/^[a-z-]{1,40}$/.test(c.line_of_business)) return { ok: false, error: "invalid line_of_business" };
  if (c.interface_type !== undefined && c.interface_type !== "mcp" && c.interface_type !== "web_clickout") return { ok: false, error: "interface_type must be mcp or web_clickout" };
  if (c.category !== undefined && !/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/.test(c.category)) return { ok: false, error: "invalid category" };
  return { ok: true, constraints: c };
}

export interface ExcludedProvider {
  provider: Provider;
  disqualifiers: string[];
}

/** Evaluate structured constraints against all providers, returning alphabetical matches and disqualified peers with machine-readable reasons. */
export function matchConstraints(catalog: Catalog, c: Constraints): { matches: Provider[]; excluded: ExcludedProvider[] } {
  const sorted = [...catalog.providers].sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id));
  const matches: Provider[] = [];
  const excluded: ExcludedProvider[] = [];

  for (const p of sorted) {
    const reasons: string[] = [];
    const ar = p.agentReadiness;

    if (c.category !== undefined && p.category !== c.category) {
      reasons.push(`category: ${p.category}`);
    }
    if (c.interface_type !== undefined && p.interfaceType !== c.interface_type) {
      reasons.push(`interface_type: ${p.interfaceType}`);
    }
    if (c.requires_mcp === true && ar?.hasOfficialMcp !== true) {
      reasons.push(`requires_mcp: ${ar?.hasOfficialMcp === false ? "no" : "unknown"}`);
    }
    if (c.requires_rest_api === true && ar?.hasRestApi !== true) {
      reasons.push(`requires_rest_api: ${ar?.hasRestApi === false ? "no" : "unknown"}`);
    }
    if (c.requires_free_tier === true && ar?.hasFreeTier !== true) {
      reasons.push(`requires_free_tier: ${ar?.hasFreeTier === false ? "no" : "unknown"}`);
    }
    if (c.requires_pay_as_you_go === true && ar?.payAsYouGo !== true) {
      reasons.push(`requires_pay_as_you_go: ${ar?.payAsYouGo === false ? "no" : "unknown"}`);
    }
    if (c.requires_self_serve === true) {
      const sf = p.decision?.signupFriction;
      const isSelfServe = ar?.selfServeSignup === true || sf === "self_serve";
      if (!isSelfServe) {
        if (sf === "sales_or_demo_required") reasons.push("requires_self_serve: sales_or_demo_required");
        else if (ar?.selfServeSignup === false) reasons.push("requires_self_serve: no");
        else reasons.push("requires_self_serve: unknown");
      }
    }
    if (c.requires_webhooks === true && ar?.hasWebhooks !== "yes") {
      reasons.push(`requires_webhooks: ${ar?.hasWebhooks === "no" ? "no" : "unknown"}`);
    }
    if (c.requires_cli === true && ar?.hasCli !== "yes") {
      reasons.push(`requires_cli: ${ar?.hasCli === "no" ? "no" : "unknown"}`);
    }
    if (c.requires_sdk === true && ar?.hasSdk !== "yes") {
      reasons.push(`requires_sdk: ${ar?.hasSdk === "no" ? "no" : "unknown"}`);
    }
    if (c.requires_soc2 === true && ar?.soc2 !== "yes") {
      reasons.push(`requires_soc2: ${ar?.soc2 === "no" ? "no" : "unknown"}`);
    }
    if (c.requires_gdpr === true && ar?.gdpr !== "yes") {
      reasons.push(`requires_gdpr: ${ar?.gdpr === "no" ? "no" : "unknown"}`);
    }
    if (c.exclude_renewal_jump === true) {
      const rj = p.decision?.contractTerms?.renewalPriceHigherThanIntro;
      if (rj === "yes") reasons.push("exclude_renewal_jump: renewal_price_higher_than_intro");
      else if (rj !== "no") reasons.push("exclude_renewal_jump: unknown");
    }
    if (c.coverage_includes !== undefined) {
      const needle = c.coverage_includes.toLowerCase();
      const cov = p.decision?.coverage;
      const covText = Array.isArray(cov) ? cov.join(" ").toLowerCase() : typeof cov === "string" ? cov.toLowerCase() : "";
      const statesText = (p.states ?? []).join(" ").toLowerCase();
      if (!covText && !statesText) {
        reasons.push("coverage_includes: unknown");
      } else if (!covText.includes(needle) && !statesText.includes(needle)) {
        reasons.push("coverage_includes: not_covered");
      }
    }
    if (catalog.insuranceDirectory) {
      if (c.state !== undefined) {
        if (p.stateAvailability !== "verified") reasons.push("state: unverified");
        else if (!(p.states ?? []).includes(c.state)) reasons.push(`state: not_licensed_in_${c.state}`);
      }
      if (c.line_of_business !== undefined) {
        if (!(p.linesOfBusiness ?? []).includes(c.line_of_business)) reasons.push("line_of_business: not_offered");
      }
    }

    if (reasons.length === 0) matches.push(p);
    else excluded.push({ provider: p, disqualifiers: reasons });
  }

  return { matches, excluded };
}
