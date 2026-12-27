/**
 * Strict catalog schema + validator shared by the Worker (startup check) and tests.
 * No external dependencies; unknown fields are rejected.
 */

/** Active Port of Call verticals (builder / agent focus). Consumer verticals pruned 2026-12-24 are archived under archive/. */
export const VERTICAL_SLUGS = [
  "portofcall-scraping",
  "portofcall-hosting",
  "portofcall-devtools",
  "portofcall-ai-infra",
  "portofcall-b2b-saas",
  "portofcall-llc-formation",
  "portofcall-tx-grants",
] as const;

/** Verticals removed from the active catalog on 2026-12-24 (generic consumer). Their routes return 404. */
export const PRUNED_VERTICAL_SLUGS = [
  "portofcall-vpn",
  "portofcall-travel",
  "portofcall-home-services",
  "portofcall-security",
  "portofcall-3d-printing",
  "portofcall-hardware",
  "portofcall-insurance",
] as const;
export type VerticalSlug = (typeof VERTICAL_SLUGS)[number];

export type Tier = 1 | 2 | 3;
export const NETWORKS = ["impact", "cj", "partnerstack", "flexoffers", "awin", "travelpayouts"] as const;
export type Network = (typeof NETWORKS)[number];

/** true / false when verified; "unknown" when Port of Call has not verified the attribute (never guessed). */
export type ReadinessFlag = boolean | "unknown";
export type TriState = "yes" | "no" | "unknown";
export type SignupFriction = "self_serve" | "sales_or_demo_required" | "unknown";
export const LIVENESS_VALUES = ["not_checked", "ok", "degraded", "down", "unreachable"] as const;
export type LivenessStatus = (typeof LIVENESS_VALUES)[number];

export const EXPANDED_READINESS_FLAGS = ["hasWebhooks", "hasCli", "hasSdk", "soc2", "gdpr"] as const;
export const TRI_STATE_VALUES: readonly TriState[] = ["yes", "no", "unknown"];
export const SIGNUP_FRICTION_VALUES: readonly SignupFriction[] = ["self_serve", "sales_or_demo_required", "unknown"];

/** Structured, agent-oriented readiness metadata. Only verified values are booleans/yes/no. */
export interface AgentReadiness {
  hasOfficialMcp: ReadinessFlag;
  hasRestApi: ReadinessFlag;
  hasFreeTier: ReadinessFlag;
  payAsYouGo: ReadinessFlag;
  selfServeSignup: ReadinessFlag;
  /** Optional expanded readiness & compliance flags ("yes" | "no" | "unknown"). */
  hasWebhooks?: TriState;
  hasCli?: TriState;
  hasSdk?: TriState;
  soc2?: TriState;
  gdpr?: TriState;
  /** ISO date (YYYY-MM-DD) the flags were last checked. */
  lastVerified: string;
}

export interface ContractTerms {
  renewalPriceHigherThanIntro?: TriState;
  refundWindow?: string;
  minTerm?: string;
  minSeats?: string;
}

export interface FallbackReason {
  id: string;
  reasonCode: string;
}

/** Optional cross-vendor decision metadata verified from official public docs. Zero dollar prices. */
export interface DecisionMetadata {
  signupFriction: SignupFriction;
  contractTerms?: ContractTerms;
  freeTierLimits?: string;
  coverage?: string | string[];
  fallbackFor?: FallbackReason[];
  /** Short, verified factual friction points / constraints (1-5 items, zero dollar prices). */
  dealbreakers?: string[];
  verifiedOn: string;
  sourceNote: string;
}

export const AGENT_READINESS_FLAGS = ["hasOfficialMcp", "hasRestApi", "hasFreeTier", "payAsYouGo", "selfServeSignup"] as const;

export type InterfaceType = "mcp" | "web_clickout";

export interface Pricing {
  status: "not_listed";
  note: string;
}

export interface Provider {
  id: string;
  name: string;
  summary: string;
  category: string;
  interfaceType: InterfaceType;
  /** Official provider URL. Must be https. */
  destinationUrl: string;
  /** Optional affiliate URL template containing {sub_id}. null until an approved program supplies one. */
  affiliateUrlTemplate: string | null;
  affiliateConfigured: boolean;
  pricing: Pricing;
  facts: string[];
  factsNote: string;
  /** Established affiliate network the provider's program runs on (network-only policy). */
  /**
   * Established affiliate network the provider's program runs on (network-only policy).
   * null only for unmonetized listings in portofcall-ai-infra, portofcall-tx-grants, portofcall-hardware, portofcall-security and portofcall-hosting (no program recorded yet).
   */
  network: Network | null;
  /** Public page evidencing network participation. Never fetched by the Worker. null when network is null. */
  networkEvidenceUrl: string | null;
  networkCheckedOn: string | null;
  linesOfBusiness?: string[];
  linesOfBusinessNote?: string;
  states?: string[];
  stateAvailability?: "unverified" | "verified";
  stateNote?: string;
  naicsSupported?: string[];
  naicsStatus?: "unverified" | "verified";
  programType?: "carrier" | "comparison-marketplace" | "commercial-marketplace" | "lead-exchange";
  compensation?: "flat_fee_only_when_configured";
  /** Phase 2: optional seller-owned, non-custodial payment rail metadata. Port of Call never fetches or proxies it. */
  micropayment?: Micropayment;
  agentReadiness?: AgentReadiness;
  decision?: DecisionMetadata;
  liveness?: LivenessStatus;
  lastVerifiedAt?: string;
  /**
   * Optional neutral product-type slugs a retailer sells (portofcall-hardware only), e.g. graphics-cards, storage.
   * Used for objective category filtering alongside the primary category. No prices or rankings.
   */
  productCategories?: string[];
}

export interface Micropayment {
  protocol: "x402" | "stripe" | "polar";
  asset: "USDC" | "USD";
  unitPriceUsd: number;
  pricingUnit: string;
  sellerPaymentEndpoint: string;
  custodial: false;
}

export type EcosystemStatus = "pre_launch" | "live";

/**
 * Factual cross-link to a separate, related compute project (portofcall-ai-infra only).
 * Not a provider: never listed, sorted, filtered or counted with providers, never part of the
 * redirect allow-list built from providers, and never checked by provider liveness.
 * publicDiscoveryUrl is null while pre_launch; a live entry routes only through the human handoff page.
 */
export interface RelatedEcosystemEntry {
  id: string;
  name: string;
  category: string;
  summary: string;
  status: EcosystemStatus;
  /** Verified public https discovery URL, or null while pre-launch. */
  publicDiscoveryUrl: string | null;
  /** Always false: Port of Call earns nothing from ecosystem cross-links. */
  referral: false;
  /** Always true: a separate project and repository. */
  separateProject: true;
}

export interface ChangeEntry {
  version: number;
  date: string;
  code: string;
  summary: string;
}

export interface Catalog {
  schemaVersion: "1.0";
  slug: VerticalSlug;
  name: string;
  tier: Tier;
  description: string;
  version: number;
  updated: string;
  changes: ChangeEntry[];
  insuranceDirectory: boolean;
  /** ISO timestamp of the last liveness check, or null if never checked. */
  lastVerified: string | null;
  liveness: LivenessStatus;
  providers: Provider[];
  /** Optional factual cross-links to separate related projects (portofcall-ai-infra only). */
  relatedEcosystem?: RelatedEcosystemEntry[];
  /** Optional neutral compliance notice (portofcall-tx-grants only). */
  complianceNotice?: string;
}

export const INSURANCE_LINES = [
  "general-liability",
  "professional-liability",
  "business-owners-policy",
  "workers-compensation",
  "commercial-auto",
  "commercial-property",
  "cyber-liability",
  "umbrella",
] as const;

/** Personal consumer insurance lines Port of Call no longer lists (removed 2026-12-24; commercial-only directory). */
export const PRUNED_PERSONAL_INSURANCE_LINES = ["personal-auto", "homeowners", "renters", "travel", "pet"] as const;

/** Lines Port of Call will never list (health / Medicare / ACA and related). */
export const EXCLUDED_INSURANCE_PATTERNS = [
  /\bhealth\b/i,
  /medicare/i,
  /\baca\b/i,
  /affordable care/i,
  /obamacare/i,
  /medicaid/i,
  /\bdental\b/i,
  /vision insurance/i,
];

/** Recommendation / advice language banned from insurance catalog text and responses. */
export const RECOMMENDATION_PATTERNS = [
  /\bbest\b/i,
  /\btop[- ]rated\b/i,
  /\brecommend/i,
  /\bour pick/i,
  /\beditor'?s choice\b/i,
  /\bwe suggest/i,
  /\bcheapest\b/i,
  /\byou should\b/i,
  /\bideal for\b/i,
  /\bmost popular\b/i,
  /#1\b/,
];

const CATEGORY_RE = /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/;
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "),
);
export const isUsState = (s: string) => US_STATES.has(s);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function checkKeys(o: Obj, required: string[], optional: string[], path: string, errs: string[]) {
  for (const k of required) if (!(k in o)) errs.push(`${path}: missing required field "${k}"`);
  for (const k of Object.keys(o)) if (!required.includes(k) && !optional.includes(k)) errs.push(`${path}: unknown field "${k}"`);
}

function str(o: Obj, k: string, path: string, errs: string[], max = 500): string | undefined {
  const v = o[k];
  if (typeof v !== "string" || v.length === 0 || v.length > max) {
    errs.push(`${path}.${k}: expected non-empty string (<= ${max} chars)`);
    return undefined;
  }
  return v;
}

export function isHttpsUrl(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 2048) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.username === "" && u.password === "" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

function strArray(v: unknown, path: string, errs: string[], itemRe?: RegExp): string[] | undefined {
  if (!Array.isArray(v) || !v.every((x) => typeof x === "string" && x.length > 0 && x.length <= 300 && (!itemRe || itemRe.test(x)))) {
    errs.push(`${path}: expected array of strings`);
    return undefined;
  }
  return v as string[];
}

const INS_REQUIRED = [
  "linesOfBusiness", "linesOfBusinessNote", "states", "stateAvailability", "stateNote",
  "naicsSupported", "naicsStatus", "programType", "compensation",
];

export const MICROPAYMENT_PROTOCOLS = ["x402", "stripe", "polar"] as const;
const PRICING_UNIT_RE = /^[a-z][a-z0-9_]{0,31}$/;

/** Same SSRF-safe public-HTTPS rules used for webhook URLs (duplicated here to keep schema dependency-free). */
export function isPublicHttpsUrl(raw: unknown): boolean {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 512) return false;
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.hash) return false;
  if (u.port && u.port !== "443") return false;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") || host.includes(":")) return false; // IPv6 literal
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || /^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return false; // IPv4 literal
  if (!host.includes(".")) return false;
  if (["localhost", "metadata", "metadata.google.internal", "instance-data", "kubernetes"].includes(host)) return false;
  if ([".localhost", ".local", ".internal", ".intranet", ".lan", ".home", ".corp", ".localdomain", ".arpa"].some((x) => host.endsWith(x))) return false;
  if (!/^[a-z0-9.-]+$/.test(host) || host.split(".").some((l) => l.length === 0 || l.length > 63 || l.startsWith("-") || l.endsWith("-"))) return false;
  return /\.[a-z]{2,}$/.test(host);
}

function validateMicropayment(m: unknown, path: string, errs: string[]) {
  if (!isObj(m)) { errs.push(`${path}: expected object`); return; }
  checkKeys(m, ["protocol", "asset", "unitPriceUsd", "pricingUnit", "sellerPaymentEndpoint", "custodial"], [], path, errs);
  if (!(MICROPAYMENT_PROTOCOLS as readonly string[]).includes(m.protocol as string)) errs.push(`${path}.protocol: must be x402, stripe or polar`);
  if (m.asset !== "USDC" && m.asset !== "USD") errs.push(`${path}.asset: must be USDC or USD`);
  if (m.protocol === "x402" && m.asset !== "USDC") errs.push(`${path}.asset: x402 requires USDC`);
  if ((m.protocol === "stripe" || m.protocol === "polar") && m.asset !== "USD") errs.push(`${path}.asset: stripe/polar require USD`);
  if (typeof m.unitPriceUsd !== "number" || !Number.isFinite(m.unitPriceUsd) || m.unitPriceUsd <= 0) errs.push(`${path}.unitPriceUsd: must be a positive finite number`);
  if (typeof m.pricingUnit !== "string" || !PRICING_UNIT_RE.test(m.pricingUnit)) errs.push(`${path}.pricingUnit: short lowercase identifier`);
  if (!isPublicHttpsUrl(m.sellerPaymentEndpoint)) errs.push(`${path}.sellerPaymentEndpoint: must be a public https URL (no localhost, IP literals, credentials or non-default ports)`);
  if (m.custodial !== false) errs.push(`${path}.custodial: must be false (Port of Call is strictly non-custodial)`);
}

const ISO_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const DOLLAR_PRICE_RE = /\$\s*\d|\b\d+(?:\.\d+)?\s*(?:usd|dollars?)\b/i;

function validateAgentReadiness(a: unknown, path: string, errs: string[]) {
  if (!isObj(a)) { errs.push(`${path}: expected object`); return; }
  checkKeys(a, [...AGENT_READINESS_FLAGS, "lastVerified"], [...EXPANDED_READINESS_FLAGS], path, errs);
  for (const k of AGENT_READINESS_FLAGS) {
    const v = a[k];
    if (typeof v !== "boolean" && v !== "unknown") errs.push(`${path}.${k}: must be true, false or "unknown"`);
  }
  for (const k of EXPANDED_READINESS_FLAGS) {
    if (k in a && !TRI_STATE_VALUES.includes(a[k] as TriState)) {
      errs.push(`${path}.${k}: must be "yes", "no" or "unknown"`);
    }
  }
  if (typeof a.lastVerified !== "string" || !DATE_RE.test(a.lastVerified)) errs.push(`${path}.lastVerified: must be YYYY-MM-DD`);
}

function validateDecision(d: unknown, path: string, insurance: boolean, catalogSlug: unknown, errs: string[]) {
  if (!isObj(d)) { errs.push(`${path}: expected object`); return; }
  checkKeys(d, ["signupFriction", "verifiedOn", "sourceNote"], ["contractTerms", "freeTierLimits", "coverage", "fallbackFor", "dealbreakers"], path, errs);
  if (!SIGNUP_FRICTION_VALUES.includes(d.signupFriction as SignupFriction)) {
    errs.push(`${path}.signupFriction: must be self_serve, sales_or_demo_required or unknown`);
  }
  if (typeof d.verifiedOn !== "string" || !DATE_RE.test(d.verifiedOn)) errs.push(`${path}.verifiedOn: must be YYYY-MM-DD`);
  str(d, "sourceNote", path, errs, 200);
  if ("contractTerms" in d) {
    const ct = d.contractTerms;
    if (!isObj(ct)) errs.push(`${path}.contractTerms: expected object`);
    else {
      checkKeys(ct, [], ["renewalPriceHigherThanIntro", "refundWindow", "minTerm", "minSeats"], `${path}.contractTerms`, errs);
      if ("renewalPriceHigherThanIntro" in ct && !TRI_STATE_VALUES.includes(ct.renewalPriceHigherThanIntro as TriState)) {
        errs.push(`${path}.contractTerms.renewalPriceHigherThanIntro: must be "yes", "no" or "unknown"`);
      }
      for (const k of ["refundWindow", "minTerm", "minSeats"] as const) {
        if (k in ct) {
          const val = str(ct, k, `${path}.contractTerms`, errs, 120);
          if (val && DOLLAR_PRICE_RE.test(val)) errs.push(`${path}.contractTerms.${k}: dollar amounts are not allowed`);
        }
      }
    }
  }
  if ("freeTierLimits" in d) {
    const val = str(d, "freeTierLimits", path, errs, 200);
    if (val && DOLLAR_PRICE_RE.test(val)) errs.push(`${path}.freeTierLimits: dollar amounts are not allowed`);
  }
  if ("coverage" in d) {
    if (typeof d.coverage === "string") {
      if (d.coverage.length === 0 || d.coverage.length > 200) errs.push(`${path}.coverage: expected non-empty string (<= 200 chars)`);
    } else if (Array.isArray(d.coverage)) {
      strArray(d.coverage, `${path}.coverage`, errs);
      if (d.coverage.length === 0) errs.push(`${path}.coverage: array must not be empty`);
    } else {
      errs.push(`${path}.coverage: must be string or string[]`);
    }
  }
  if ("fallbackFor" in d) {
    if (insurance || catalogSlug === "portofcall-tx-grants") {
      errs.push(`${path}.fallbackFor: not allowed on neutral directories (${String(catalogSlug)})`);
    } else if (!Array.isArray(d.fallbackFor)) {
      errs.push(`${path}.fallbackFor: expected array`);
    } else {
      d.fallbackFor.forEach((fb, i) => {
        const fp = `${path}.fallbackFor[${i}]`;
        if (!isObj(fb)) { errs.push(`${fp}: expected object`); return; }
        checkKeys(fb, ["id", "reasonCode"], [], fp, errs);
        const fid = str(fb, "id", fp, errs, 64);
        if (fid && !ID_RE.test(fid)) errs.push(`${fp}.id: invalid slug`);
        const rc = str(fb, "reasonCode", fp, errs, 40);
        if (rc && !CATEGORY_RE.test(rc)) errs.push(`${fp}.reasonCode: must be lowercase slug`);
      });
    }
  }
  if ("dealbreakers" in d) {
    if (!Array.isArray(d.dealbreakers) || d.dealbreakers.length === 0 || d.dealbreakers.length > 5) {
      errs.push(`${path}.dealbreakers: expected non-empty array of 1-5 strings`);
    } else {
      d.dealbreakers.forEach((item, i) => {
        const dp = `${path}.dealbreakers[${i}]`;
        if (typeof item !== "string" || item.length === 0 || item.length > 200) {
          errs.push(`${dp}: expected non-empty string (<= 200 chars)`);
          return;
        }
        if (DOLLAR_PRICE_RE.test(item)) errs.push(`${dp}: dollar amounts are not allowed`);
        if (insurance || catalogSlug === "portofcall-tx-grants") {
          for (const re of RECOMMENDATION_PATTERNS) if (re.test(item)) errs.push(`${dp}: recommendation language found (${re})`);
        }
        if (insurance) {
          for (const re of EXCLUDED_INSURANCE_PATTERNS) if (re.test(item)) errs.push(`${dp}: excluded insurance line referenced (${re})`);
        }
      });
    }
  }
}

function validateProvider(p: unknown, path: string, insurance: boolean, errs: string[], catalogSlug?: unknown) {
  if (!isObj(p)) { errs.push(`${path}: expected object`); return; }
  const base = ["id", "name", "summary", "category", "interfaceType", "destinationUrl", "affiliateUrlTemplate", "affiliateConfigured", "pricing", "facts", "factsNote", "network", "networkEvidenceUrl", "networkCheckedOn"];
  checkKeys(p, insurance ? [...base, ...INS_REQUIRED] : base, ["micropayment", "agentReadiness", "decision", "liveness", "lastVerifiedAt", "productCategories"], path, errs);
  if ("productCategories" in p) {
    if (catalogSlug !== "portofcall-hardware") errs.push(path + ".productCategories: only allowed in portofcall-hardware");
    if (!Array.isArray(p.productCategories) || p.productCategories.length === 0 || p.productCategories.length > 12) errs.push(path + ".productCategories: expected 1-12 slugs");
    else {
      const seen = new Set<string>();
      for (const pc of p.productCategories) {
        if (typeof pc !== "string" || pc.length > 40 || !CATEGORY_RE.test(pc)) errs.push(path + ".productCategories: must be lowercase kebab-case slugs");
        else if (seen.has(pc)) errs.push(path + ".productCategories: duplicate slug");
        else seen.add(pc);
      }
    }
  }
  if ("micropayment" in p) validateMicropayment(p.micropayment, `${path}.micropayment`, errs);
  if ("agentReadiness" in p) validateAgentReadiness(p.agentReadiness, `${path}.agentReadiness`, errs);
  if ("decision" in p) validateDecision(p.decision, `${path}.decision`, insurance, catalogSlug, errs);
  if ("liveness" in p && !(LIVENESS_VALUES as readonly string[]).includes(p.liveness as string)) errs.push(`${path}.liveness: invalid`);
  if ("lastVerifiedAt" in p && (typeof p.lastVerifiedAt !== "string" || !ISO_UTC_RE.test(p.lastVerifiedAt))) errs.push(`${path}.lastVerifiedAt: must be an ISO UTC timestamp`);

  const id = str(p, "id", path, errs, 64);
  if (id && (!ID_RE.test(id) || ["out", "mcp", "changes", "go"].includes(id))) errs.push(`${path}.id: invalid provider id "${id}"`);
  str(p, "name", path, errs, 100);
  str(p, "summary", path, errs, 400);
  const cat = str(p, "category", path, errs, 64);
  if (cat && !CATEGORY_RE.test(cat)) errs.push(`${path}.category: must be lowercase kebab-case or snake_case`);
  if (p.interfaceType !== "mcp" && p.interfaceType !== "web_clickout") errs.push(`${path}.interfaceType: must be "mcp" or "web_clickout"`);
  if (!isHttpsUrl(p.destinationUrl)) errs.push(`${path}.destinationUrl: must be an https URL without credentials`);

  if (typeof p.affiliateConfigured !== "boolean") errs.push(`${path}.affiliateConfigured: must be boolean`);
  const tpl = p.affiliateUrlTemplate;
  if (tpl !== null) {
    if (!isHttpsUrl(typeof tpl === "string" ? tpl.replace("{sub_id}", "x") : tpl)) errs.push(`${path}.affiliateUrlTemplate: must be null or an https URL template`);
    else if (!(tpl as string).includes("{sub_id}")) errs.push(`${path}.affiliateUrlTemplate: must contain {sub_id}`);
  }
  if (p.affiliateConfigured === true && tpl === null) errs.push(`${path}: affiliateConfigured=true requires affiliateUrlTemplate`);
  if (p.affiliateConfigured === false && tpl !== null) errs.push(`${path}: affiliateUrlTemplate set but affiliateConfigured=false`);

  if (!isObj(p.pricing)) errs.push(`${path}.pricing: expected object`);
  else {
    checkKeys(p.pricing, ["status", "note"], [], `${path}.pricing`, errs);
    if (p.pricing.status !== "not_listed") errs.push(`${path}.pricing.status: only "not_listed" is allowed (no unverified pricing)`);
    str(p.pricing, "note", `${path}.pricing`, errs);
  }
  strArray(p.facts, `${path}.facts`, errs);
  str(p, "factsNote", path, errs);
  // Unmonetized spec-sheet listings (affiliateConfigured=false, no program recorded) may omit the network in any active vertical.
  const noNetworkAllowed = p.affiliateConfigured === false;
  if (p.network === null && noNetworkAllowed) {
    if (p.networkEvidenceUrl !== null) errs.push(`${path}.networkEvidenceUrl: must be null when network is null`);
    if (p.networkCheckedOn !== null) errs.push(`${path}.networkCheckedOn: must be null when network is null`);
  } else {
    if (!(NETWORKS as readonly string[]).includes(p.network as string)) errs.push(`${path}.network: must be one of ${NETWORKS.join(", ")} (network-only providers)`);
    if (!isHttpsUrl(p.networkEvidenceUrl)) errs.push(`${path}.networkEvidenceUrl: must be an https URL`);
    if (typeof p.networkCheckedOn !== "string" || !DATE_RE.test(p.networkCheckedOn)) errs.push(`${path}.networkCheckedOn: must be YYYY-MM-DD`);
  }

  if (insurance) {
    const lobs = strArray(p.linesOfBusiness, `${path}.linesOfBusiness`, errs);
    if (lobs) {
      if (lobs.length === 0) errs.push(`${path}.linesOfBusiness: must not be empty`);
      for (const l of lobs) if (!(INSURANCE_LINES as readonly string[]).includes(l)) errs.push(`${path}.linesOfBusiness: "${l}" is not an allowed line`);
    }
    str(p, "linesOfBusinessNote", path, errs);
    const states = strArray(p.states, `${path}.states`, errs);
    if (states) for (const s of states) if (!US_STATES.has(s)) errs.push(`${path}.states: invalid state code "${s}"`);
    if (p.stateAvailability !== "unverified" && p.stateAvailability !== "verified") errs.push(`${path}.stateAvailability: invalid`);
    if (p.stateAvailability === "verified" && states && states.length === 0) errs.push(`${path}: verified state availability requires states`);
    if (p.stateAvailability === "unverified" && states && states.length > 0) errs.push(`${path}: unverified state availability must have empty states`);
    str(p, "stateNote", path, errs);
    const naics = strArray(p.naicsSupported, `${path}.naicsSupported`, errs, /^\d{2,6}$/);
    if (p.naicsStatus !== "unverified" && p.naicsStatus !== "verified") errs.push(`${path}.naicsStatus: invalid`);
    if (p.naicsStatus === "unverified" && naics && naics.length > 0) errs.push(`${path}: unverified NAICS must be empty`);
    if (!["carrier", "comparison-marketplace", "commercial-marketplace", "lead-exchange"].includes(p.programType as string)) errs.push(`${path}.programType: invalid`);
    if (p.compensation !== "flat_fee_only_when_configured") errs.push(`${path}.compensation: must be "flat_fee_only_when_configured"`);

    const text = JSON.stringify(p);
    for (const re of EXCLUDED_INSURANCE_PATTERNS) if (re.test(text)) errs.push(`${path}: excluded insurance line referenced (${re})`);
    for (const re of RECOMMENDATION_PATTERNS) if (re.test(text)) errs.push(`${path}: recommendation language found (${re})`);
  } else if (catalogSlug === "portofcall-tx-grants") {
    const text = JSON.stringify(p);
    for (const re of RECOMMENDATION_PATTERNS) if (re.test(text)) errs.push(`${path}: recommendation language found (${re})`);
  }
}

const ECOSYSTEM_VERTICAL = "portofcall-ai-infra";
const COMPLIANCE_NOTICE_VERTICAL = "portofcall-tx-grants";
function validateRelatedEcosystem(c: Obj, errs: string[]) {
  const list = c.relatedEcosystem;
  if (!Array.isArray(list) || list.length === 0 || list.length > 10) {
    errs.push("catalog.relatedEcosystem: expected a non-empty array (max 10)");
    return;
  }
  if (c.slug !== ECOSYSTEM_VERTICAL) errs.push("catalog.relatedEcosystem: only allowed on " + ECOSYSTEM_VERTICAL);
  const providerIds = new Set((Array.isArray(c.providers) ? c.providers : []).map((p) => (isObj(p) ? p.id : undefined)));
  const seen = new Set<string>();
  list.forEach((r, i) => {
    const path = "catalog.relatedEcosystem[" + i + "]";
    if (!isObj(r)) { errs.push(path + ": expected object"); return; }
    checkKeys(r, ["id", "name", "category", "summary", "status", "publicDiscoveryUrl", "referral", "separateProject"], [], path, errs);
    const id = str(r, "id", path, errs, 64);
    if (id !== undefined) {
      if (!ID_RE.test(id)) errs.push(path + ".id: invalid slug");
      if (seen.has(id)) errs.push(path + ": duplicate id");
      if (providerIds.has(id)) errs.push(path + ".id: collides with a listed provider id");
      seen.add(id);
    }
    str(r, "name", path, errs, 80);
    str(r, "category", path, errs, 80);
    str(r, "summary", path, errs, 400);
    if (r.referral !== false) errs.push(path + ".referral: must be false");
    if (r.separateProject !== true) errs.push(path + ".separateProject: must be true");
    if (r.status === "pre_launch") {
      if (r.publicDiscoveryUrl !== null) errs.push(path + ".publicDiscoveryUrl: must be null while pre_launch");
    } else if (r.status === "live") {
      if (!isHttpsUrl(r.publicDiscoveryUrl)) errs.push(path + ".publicDiscoveryUrl: live entries require a verified https URL");
    } else {
      errs.push(path + ".status: must be pre_launch or live");
    }
  });
}

export function validateCatalog(c: unknown): string[] {
  const errs: string[] = [];
  if (!isObj(c)) return ["catalog: expected object"];
  checkKeys(c, ["schemaVersion", "slug", "name", "tier", "description", "version", "updated", "changes", "insuranceDirectory", "lastVerified", "liveness", "providers"], ["relatedEcosystem", "complianceNotice"], "catalog", errs);
  if ("complianceNotice" in c) {
    if (c.slug !== COMPLIANCE_NOTICE_VERTICAL) errs.push("catalog.complianceNotice: only allowed on " + COMPLIANCE_NOTICE_VERTICAL);
    str(c, "complianceNotice", "catalog", errs, 500);
  }
  if ("relatedEcosystem" in c) validateRelatedEcosystem(c, errs);
  if (c.schemaVersion !== "1.0") errs.push('catalog.schemaVersion: must be "1.0"');
  const slug = c.slug;
  if (typeof slug !== "string" || !(VERTICAL_SLUGS as readonly string[]).includes(slug)) errs.push(`catalog.slug: unknown vertical "${String(slug)}"`);
  str(c, "name", "catalog", errs, 100);
  str(c, "description", "catalog", errs, 300);
  if (![1, 2, 3].includes(c.tier as number)) errs.push("catalog.tier: must be 1, 2 or 3");
  if (!Number.isInteger(c.version) || (c.version as number) < 1) errs.push("catalog.version: must be positive integer");
  if (typeof c.updated !== "string" || !DATE_RE.test(c.updated)) errs.push("catalog.updated: must be YYYY-MM-DD");
  if (typeof c.insuranceDirectory !== "boolean") errs.push("catalog.insuranceDirectory: must be boolean");
  if ((slug === "portofcall-insurance") !== (c.insuranceDirectory === true)) errs.push("catalog.insuranceDirectory: must be true only for portofcall-insurance");

  if (!Array.isArray(c.changes) || c.changes.length === 0) errs.push("catalog.changes: expected non-empty array");
  else {
    c.changes.forEach((ch, i) => {
      const p = `catalog.changes[${i}]`;
      if (!isObj(ch)) { errs.push(`${p}: expected object`); return; }
      checkKeys(ch, ["version", "date", "code", "summary"], [], p, errs);
      if (!Number.isInteger(ch.version)) errs.push(`${p}.version: must be integer`);
      if (typeof ch.date !== "string" || !DATE_RE.test(ch.date)) errs.push(`${p}.date: must be YYYY-MM-DD`);
      if (typeof ch.code !== "string" || !/^[a-z_]{1,16}$/.test(ch.code)) errs.push(`${p}.code: invalid`);
      if (typeof ch.summary !== "string" || ch.summary.length === 0 || ch.summary.length > 32) errs.push(`${p}.summary: 1-32 chars`);
    });
    const last = c.changes[c.changes.length - 1];
    if (isObj(last) && last.version !== c.version) errs.push("catalog.changes: last entry version must equal catalog.version");
  }

  if (c.lastVerified !== null && (typeof c.lastVerified !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(c.lastVerified))) errs.push("catalog.lastVerified: must be null or an ISO UTC timestamp");
  if (!(LIVENESS_VALUES as readonly string[]).includes(c.liveness as string)) errs.push("catalog.liveness: invalid");
  if (c.liveness !== "not_checked" && c.lastVerified === null) errs.push("catalog: checked liveness requires lastVerified");
  if (c.liveness === "not_checked" && c.lastVerified !== null) errs.push("catalog: not_checked liveness must have null lastVerified");
  if (!Array.isArray(c.providers)) errs.push("catalog.providers: expected array");
  else {
    const seen = new Set<string>();
    const catById = new Map<string, string>();
    c.providers.forEach((p, i) => {
      validateProvider(p, `catalog.providers[${i}]`, c.insuranceDirectory === true, errs, c.slug);
      if (isObj(p) && typeof p.id === "string") {
        if (seen.has(p.id)) errs.push(`catalog.providers[${i}]: duplicate id "${p.id}"`);
        seen.add(p.id);
        if (typeof p.category === "string") catById.set(p.id, p.category);
      }
    });
    // Cross-provider check: decision.fallbackFor must reference an existing same-category peer.
    c.providers.forEach((p, i) => {
      if (!isObj(p) || !isObj(p.decision) || !Array.isArray(p.decision.fallbackFor)) return;
      for (const [j, fb] of p.decision.fallbackFor.entries()) {
        if (!isObj(fb) || typeof fb.id !== "string") continue;
        const fp = `catalog.providers[${i}].decision.fallbackFor[${j}]`;
        if (fb.id === p.id) errs.push(`${fp}.id: cannot reference self`);
        else if (!catById.has(fb.id)) errs.push(`${fp}.id: unknown provider "${fb.id}"`);
        else if (catById.get(fb.id) !== p.category) errs.push(`${fp}.id: must share category "${String(p.category)}"`);
      }
    });
  }
  if (c.insuranceDirectory === true) {
    const text = JSON.stringify({ name: c.name, description: c.description });
    for (const re of RECOMMENDATION_PATTERNS) if (re.test(text)) errs.push(`catalog: recommendation language found (${re})`);
    for (const re of EXCLUDED_INSURANCE_PATTERNS) if (re.test(text)) errs.push(`catalog: excluded insurance line referenced (${re})`);
  }
  return errs;
}

export function assertCatalog(c: unknown): asserts c is Catalog {
  const errs = validateCatalog(c);
  if (errs.length) throw new Error(`Invalid catalog: ${errs.join("; ")}`);
}
