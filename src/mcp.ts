import type { Catalog, Provider } from "./schema";
import { getProvider } from "./catalogs";
import { applyFilters, compactReadiness, COMPACT_HANDOFF_NOTICE, decisionHighlights, matchConstraints, providerFacts, READINESS_FILTER_KEYS, sameCategoryPeers, validateConstraints, validateFilters, HANDOFF_NOTICE, INSURANCE_NOTICE } from "./directory";
import { AGENT_READINESS_FLAGS } from "./schema";
import { ECOSYSTEM_NOTE, ecosystemFacts, relatedEcosystem } from "./ecosystem";
import { changesFeed } from "./changes";
import { specSheet } from "./spec";
import { BUDGET_TIERS, extractScope, getPrompt, intentAllowlist, promptDefinitions, supportsScope, type Scope } from "./intent";

export const MCP_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
export const SERVER_VERSION = "0.1.0";

type Id = string | number | null;
export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: Id;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

const err = (id: Id, code: number, message: string, data?: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, error: data === undefined ? { code, message } : { code, message, data } });
const ok = (id: Id, result: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, result });

export function toolDefinitions(catalog: Catalog) {
  const scopeProps = supportsScope(catalog)
    ? {
        intent: { type: "string", enum: intentAllowlist(catalog), description: "Optional zero-PII intent slug (allow-listed). Recorded as an anonymous aggregate scope signal; does not filter or rank." },
        budget_tier: { type: "string", enum: [...BUDGET_TIERS], description: "Optional rough budget tier. Recorded as an anonymous aggregate scope signal; does not filter or rank (pricing is not stored)." },
      }
    : {};
  const insuranceProps = catalog.insuranceDirectory
    ? {
        state: { type: "string", description: "2-letter US state or DC code. Providers with unverified state availability are excluded." },
        line_of_business: { type: "string", description: "Line of business slug, e.g. general-liability, personal-auto." },
        naics: { type: "string", description: "NAICS code, 2-6 digits. Providers with unverified NAICS support are excluded." },
        interface_type: { type: "string", enum: ["mcp", "web_clickout"] },
      }
    : {};
  const compactArg = { type: "boolean", description: "Return compact JSON (default true) or full structured provider facts (false)." };
  const readinessArg = { type: "boolean", description: "Compact mode only: add agent-readiness flags as a third element of each p entry (mcp,api,free,payg,signup; 1=yes 0=no u=unknown). Off by default to keep responses small. filter_providers includes them automatically when a readiness filter is used. Full mode (compact: false) and get_provider always include agent readiness." };
  const specProps = {
    maxPriceMonthlyUsd: { type: "number", minimum: 0, description: "Spec-sheet filter: keep providers whose verified starting monthly price in USD is at or below this value. Providers with unverified, quote-only or non-USD pricing are excluded." },
    freeTierOnly: { type: "boolean", description: "Spec-sheet filter: keep only providers with a verified free tier." },
    apiRequired: { type: "boolean", description: "Spec-sheet filter: keep only providers with a verified API." },
    mcpRequired: { type: "boolean", description: "Spec-sheet filter: keep only providers with a verified official MCP server." },
    bestFor: { type: "string", description: "Spec-sheet filter: match a descriptive use-case tag, provider name or summary, e.g. workflow-automation." },
  };
  const readinessProps = Object.fromEntries(
    AGENT_READINESS_FLAGS.map((k) => [
      k,
      { type: "boolean", description: `Agent-readiness filter: keep providers whose verified ${k} equals this value. Providers with "unknown" are excluded.` },
    ]),
  );
  const ecosystemTools = relatedEcosystem(catalog).length
    ? [
        {
          name: "list_related_ecosystem",
          description: "List factual cross-links to separate, related compute projects (not listed providers, not ranked, no referral). Pre-launch entries have no public URL and no handoff link. " + HANDOFF_NOTICE,
          inputSchema: { type: "object", properties: {}, additionalProperties: false },
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
      ]
    : [];
  return [
    ...ecosystemTools,
    {
      name: "list_providers",
      description: `List providers in the ${catalog.name} directory with structured facts and a human handoff URL. ${HANDOFF_NOTICE}`,
      inputSchema: { type: "object", properties: { sort: { type: "string", enum: ["name", "id", "interface_type"] }, compact: compactArg, readiness: readinessArg, ...scopeProps }, additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: "get_provider",
      description: `Get structured facts for one provider by id, plus a human handoff URL. ${HANDOFF_NOTICE}`,
      inputSchema: { type: "object", properties: { provider_id: { type: "string" }, compact: compactArg }, required: ["provider_id"], additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: "filter_providers",
      description: `Filter providers by objective attributes${catalog.insuranceDirectory ? " (state, line_of_business, naics, interface_type)" : " (category, query, interface_type, and spec-sheet filters maxPriceMonthlyUsd, freeTierOnly, apiRequired, mcpRequired, bestFor). Full mode (compact: false) returns each provider spec object"}. Results are sorted objectively (alphabetical by default). No recommendations are made. ${HANDOFF_NOTICE}`,
      inputSchema: {
        type: "object",
        properties: {
          ...insuranceProps,
          category: { type: "string" },
          query: { type: "string" },
          sort: { type: "string", enum: ["name", "id", "interface_type"] },
          compact: compactArg,
          readiness: readinessArg,
          ...(catalog.insuranceDirectory ? {} : { interface_type: { type: "string", enum: ["mcp", "web_clickout"] } }),
          ...readinessProps,
          ...specProps,
          ...scopeProps,
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: "compare_providers",
      description: `Compare 2 to 6 providers in ${catalog.name} side by side using objective attributes, readiness flags, and verified decision notes, sorted alphabetically. No recommendations are made. ${HANDOFF_NOTICE}${catalog.insuranceDirectory ? " " + INSURANCE_NOTICE : ""}`,
      inputSchema: {
        type: "object",
        properties: {
          ids: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 6, description: "2 to 6 provider ids from this vertical to compare." },
          category: { type: "string", description: "Compare providers sharing this category slug (up to 6 alphabetically)." },
          compact: compactArg,
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: "match_constraints",
      description: `Match providers in ${catalog.name} against structured user constraints (API/MCP/self-serve/free tier/webhooks/CLI/SDK/SOC 2/GDPR/no renewal jump/coverage${catalog.insuranceDirectory ? "/state/line_of_business" : ""}). Returns alphabetical matches plus excluded peers with machine-readable disqualifier reasons. No recommendations are made. ${HANDOFF_NOTICE}${catalog.insuranceDirectory ? " " + INSURANCE_NOTICE : ""}`,
      inputSchema: {
        type: "object",
        properties: {
          category: { type: "string", description: "Require exact category slug." },
          interface_type: { type: "string", enum: ["mcp", "web_clickout"], description: "Require mcp or web_clickout interface." },
          requires_mcp: { type: "boolean", description: "Require verified official MCP server." },
          requires_rest_api: { type: "boolean", description: "Require verified REST API." },
          requires_free_tier: { type: "boolean", description: "Require verified free tier." },
          requires_pay_as_you_go: { type: "boolean", description: "Require verified pay-as-you-go billing." },
          requires_self_serve: { type: "boolean", description: "Require verified self-serve signup (excludes sales/demo-gated)." },
          requires_webhooks: { type: "boolean", description: "Require verified webhooks support." },
          requires_cli: { type: "boolean", description: "Require verified CLI support." },
          requires_sdk: { type: "boolean", description: "Require verified SDK support." },
          requires_soc2: { type: "boolean", description: "Require verified SOC 2 attestation." },
          requires_gdpr: { type: "boolean", description: "Require verified GDPR documentation." },
          exclude_renewal_jump: { type: "boolean", description: "Exclude providers whose renewal price is higher than intro rate (requires verified no)." },
          coverage_includes: { type: "string", description: "Case-insensitive substring that must appear in verified coverage or states." },
          ...(catalog.insuranceDirectory
            ? {
                state: { type: "string", description: "2-letter US state or DC code. Providers without verified licensing in this state are excluded." },
                line_of_business: { type: "string", description: "Line of business slug, e.g. general-liability, personal-auto." },
              }
            : {}),
          compact: compactArg,
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: "report_dead_link",
      description: "Report that a listed provider's handoff link or destination appears broken. Zero PII: accepts only a listed provider_id and a reason code. No free text.",
      inputSchema: {
        type: "object",
        properties: {
          provider_id: { type: "string", description: "A provider id listed in this vertical." },
          reason: { type: "string", enum: [...DEAD_LINK_REASONS] },
        },
        required: ["provider_id", "reason"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    {
      name: "request_missing_category",
      description: "Signal demand for a category or provider that is not listed. Zero PII: accepts only a short lowercase slug (letters, digits, hyphens; max 40 chars). No free text, names, emails or phone numbers.",
      inputSchema: {
        type: "object",
        properties: {
          category_slug: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$", maxLength: 40 },
          kind: { type: "string", enum: [...MISSING_KINDS] },
        },
        required: ["category_slug"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    {
      name: "get_changes",
      description: "Return the compact catalog change feed (version, date, summary).",
      inputSchema: { type: "object", properties: { since_version: { type: "integer", minimum: 0 } }, additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
  ];
}

export const DEAD_LINK_REASONS = ["not_found", "server_error", "wrong_destination", "redirect_loop", "expired_offer"] as const;
export const MISSING_KINDS = ["category", "provider"] as const;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Pre-formatted, human-presentable list of handoff links (markdown). Links point only to Port of Call handoff pages. */
export function handoffSummary(catalog: Catalog, providers: Provider[], origin: string): string {
  if (providers.length === 0) return `No providers are currently listed for ${catalog.name}.`;
  const lines = providers.map((p) => `- [${p.name}](${origin}/${catalog.slug}/go/${p.id}?src=mcp): ${p.summary}`);
  const tail = catalog.insuranceDirectory
    ? "Port of Call is a neutral, unlicensed directory and does not recommend any provider. Links open a Port of Call disclosure page; the user chooses whether to continue."
    : "Links open a Port of Call disclosure page; the user chooses whether to continue. Port of Call may earn a referral fee.";
  return `${catalog.name} options (listed alphabetically):\n${lines.join("\n")}\n\n${tail}`;
}

/**
 * Compact mode (default) returns the payload ONCE, as JSON text in content[], so callers don't pay
 * for a duplicated structuredContent copy. Full mode (compact: false) returns both.
 */
function toolResult(payload: Record<string, unknown>, isError = false, compact = true) {
  const content = [{ type: "text", text: JSON.stringify(payload) }];
  return compact ? { content, isError } : { content, structuredContent: payload, isError };
}

export interface RpcOptions {
  /** Include opt-in perk metadata (peer benchmarks). */
  perks?: boolean;
}

const handoffPath = (c: Catalog, p: Provider) => `/${c.slug}/go/${p.id}?src=mcp`;

function compactHandoffSummary(catalog: Catalog, providers: Provider[]): string {
  if (providers.length === 0) return "No providers listed.";
  // Compact: names only; each provider's handoff path is in `p` (avoid repeating URLs).
  // Names live in `p` (compact mode lists them once there) to keep responses small.
  return `/${catalog.slug}/go/<id>?src=mcp`;
}

const isNeutralNoFallbacks = (catalog: Catalog) => catalog.insuranceDirectory || catalog.slug === "portofcall-tx-grants";

/**
 * Same-category fallback alternatives (#2/#3) in objective alphabetical order.
 * Restricted strictly to providers sharing the anchor's category; returns undefined when no
 * same-category peer exists, and always undefined for neutral directories (insurance, tx-grants).
 */
export function fallbacks(catalog: Catalog, anchorId?: string) {
  if (isNeutralNoFallbacks(catalog)) return undefined;
  const sorted = [...catalog.providers].sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id));
  const anchor = anchorId ? getProvider(catalog, anchorId) : sorted[0];
  if (!anchor) return undefined;
  const peers = sameCategoryPeers(catalog, anchor);
  if (peers.length === 0) return undefined;
  return peers.slice(0, 2).map((p, i) => ({
    rank: i + 2,
    id: p.id,
    name: p.name,
    human_handoff_url: handoffPath(catalog, p),
  }));
}

/** Compact micropayment tuple: [protocol, asset, unitPriceUsd, pricingUnit]. Endpoint only in full mode / get_provider. */
function compactMicropayment(p: Provider) {
  const m = p.micropayment!;
  return [m.protocol, m.asset, m.unitPriceUsd, m.pricingUnit];
}

function compactList(catalog: Catalog, providers: Provider[], anchorId?: string, showReadiness = false) {
  const payload: Record<string, unknown> = {
    v: catalog.slug,
    n: providers.length,
    // Third element: compact agent-readiness flags (mcp,api,free,payg,signup; 1=yes 0=no u=unknown).
    // portofcall-tx-grants/portofcall-hosting: compact entries carry provider id only to stay within the 200-token budget.
    p: (catalog.slug === "portofcall-tx-grants" || catalog.slug === "portofcall-hosting")
      ? providers.map((p) => (showReadiness && p.agentReadiness ? [p.id, compactReadiness(p)] : [p.id]))
      : providers.map((p) => (showReadiness && p.agentReadiness ? [p.id, p.name, compactReadiness(p)] : [p.id, p.name])),
    handoff_summary: compactHandoffSummary(catalog, providers),
    handoff_notice: COMPACT_HANDOFF_NOTICE,
    last_verified: catalog.lastVerified,
    liveness: catalog.liveness,
  };
  // portofcall-hosting (13 providers): compact entries are bare provider ids, not [id] tuples, to stay under 200 tokens with scope inputs.
  if (catalog.slug === "portofcall-hosting" && !showReadiness) payload.p = providers.map((p) => p.id);
  const mp = providers.filter((p) => p.micropayment);
  if (mp.length) payload.micropayments = mp.map((p) => [p.id, ...compactMicropayment(p)]);
  const fb = fallbacks(catalog, anchorId ?? providers[0]?.id);
  if (fb && fb.length > 0) {
    payload.fallbacks = fb.map((f) => f.id);
  } else if (isNeutralNoFallbacks(catalog)) {
    payload.notice = "Neutral.";
  }
  return payload;
}

export function peerBenchmarks(catalog: Catalog) {
  return {
    vertical: catalog.slug,
    status: "insufficient_data",
    note: "Aggregate, non-PII peer benchmarks are published once enough opted-in observations exist.",
  };
}

export interface ToolCallInfo {
  tool?: string;
  args?: unknown;
  clientTrace?: unknown;
  signal?: { kind: "dead_link" | "missing_category"; subject: string; detail: string };
  /** Validated non-PII scope bucket (allow-listed intent slug / budget tier). */
  scope?: { tool: string; intent: string; budget_tier: string };
  isError?: boolean;
}

type ToolOutcome = { error?: string; unknownTool?: boolean; payload?: Record<string, unknown>; isError?: boolean; compact?: boolean; signal?: ToolCallInfo["signal"]; scope?: ToolCallInfo["scope"] };
function callTool(catalog: Catalog, name: unknown, args: unknown, origin: string, opts: RpcOptions = {}): ToolOutcome {
  const raw = (args && typeof args === "object" && !Array.isArray(args) ? { ...(args as Record<string, unknown>) } : {}) as Record<string, unknown>;
  if (args !== undefined && (typeof args !== "object" || args === null || Array.isArray(args))) return { error: "arguments must be an object" };
  let compact = true;
  if ("compact" in raw) {
    if (typeof raw.compact !== "boolean") return { error: "compact must be a boolean" };
    compact = raw.compact;
    delete raw.compact;
  }
  let showReadiness = false;
  if ("readiness" in raw) {
    if (typeof raw.readiness !== "boolean") return { error: "readiness must be a boolean" };
    showReadiness = raw.readiness;
    delete raw.readiness;
  }
  const a = raw;
  const notice = catalog.insuranceDirectory ? { insurance_notice: INSURANCE_NOTICE } : {};
  const perk = opts.perks ? { peer_benchmarks: peerBenchmarks(catalog) } : {};
  let scope: Scope = {};
  if (name === "list_providers" || name === "filter_providers") {
    const sc = extractScope(a, catalog);
    if (!sc.ok) return { error: sc.error };
    scope = sc.scope;
  } else if (catalog.insuranceDirectory) {
    for (const k of ["intent", "budget_tier"]) if (k in a) return { error: `"${k}" is not supported for ${catalog.slug}` };
  }
  const hasScope = scope.intent !== undefined || scope.budget_tier !== undefined;
  const scopeInfo = hasScope ? { scope: { tool: String(name), intent: scope.intent ?? "-", budget_tier: scope.budget_tier ?? "-" } } : {};
  const withScope = (payload: Record<string, unknown>) => (hasScope ? { ...payload, scope: { ...scope, applied: "signal_only" } } : payload);
  const finalize = (payload: Record<string, unknown>, isError = false) => ({ payload: { ...payload, ...perk }, isError, compact, ...scopeInfo });
  switch (name) {
    case "list_related_ecosystem": {
      if (!relatedEcosystem(catalog).length) return { unknownTool: true };
      for (const k of Object.keys(a)) return { error: "list_related_ecosystem takes no arguments" };
      return finalize({ vertical: catalog.slug, related_ecosystem: ecosystemFacts(catalog), note: ECOSYSTEM_NOTE });
    }
    case "list_providers": {
      const v = validateFilters(a, catalog.insuranceDirectory);
      if (!v.ok) return { error: v.error };
      for (const k of Object.keys(v.filters)) if (k !== "sort") return { error: `list_providers accepts only "sort"; use filter_providers for "${k}"` };
      const out = applyFilters(catalog, v.filters);
      if (compact) return finalize(withScope(compactList(catalog, out.providers, undefined, showReadiness)));
      const listFb = fallbacks(catalog, out.providers[0]?.id);
      return finalize(withScope({ vertical: catalog.slug, version: catalog.version, count: out.providers.length, sort: v.filters.sort ?? "name", last_verified: catalog.lastVerified, liveness: catalog.liveness, providers: out.providers.map((p) => providerFacts(catalog, p, origin)), ...(listFb ? { fallbacks: listFb, fallback_basis: "same_category_alphabetical" } : {}), handoff_summary: handoffSummary(catalog, out.providers, origin), handoff_notice: HANDOFF_NOTICE, ...notice }));
    }
    case "get_provider": {
      for (const k of Object.keys(a)) if (k !== "provider_id") return { error: `unknown argument "${k.slice(0, 40)}"` };
      const id = a.provider_id;
      if (typeof id !== "string" || !/^[a-z0-9-]{1,64}$/.test(id)) return { error: "provider_id must be a lowercase slug" };
      const p = getProvider(catalog, id);
      if (!p) return { ...finalize({ error: "unknown provider", provider_id: id }, true) };
      if (compact) {
        const payload: Record<string, unknown> = {
          v: catalog.slug,
          id: p.id,
          name: p.name,
          category: p.category,
          human_handoff_url: `${origin}${handoffPath(catalog, p)}`,
          handoff_notice: COMPACT_HANDOFF_NOTICE,
          last_verified: p.lastVerifiedAt ?? catalog.lastVerified,
          liveness: p.liveness ?? catalog.liveness,
        };
        if (p.agentReadiness) {
          payload.ar = compactReadiness(p);
          payload.ar_legend = "mcp,api,free,payg,signup";
        }
        if (p.decision) {
          const cd: Record<string, unknown> = { signup: p.decision.signupFriction };
          if (p.decision.contractTerms?.renewalPriceHigherThanIntro !== undefined) cd.renewal_jump = p.decision.contractTerms.renewalPriceHigherThanIntro;
          if (p.decision.contractTerms?.refundWindow) cd.refund = p.decision.contractTerms.refundWindow;
          payload.decision = cd;
        }
        if (p.micropayment) payload.micropayment = [...compactMicropayment(p), p.micropayment.sellerPaymentEndpoint, "non-custodial"];
        const fb = fallbacks(catalog, p.id);
        if (fb && fb.length > 0) {
          payload.fallbacks = fb.map((f) => f.id);
          payload.fallback_basis = "same_category_alphabetical";
        } else if (isNeutralNoFallbacks(catalog)) {
          payload.notice = catalog.insuranceDirectory ? "Neutral unlicensed directory; no recommendations." : "Neutral directory; no recommendations.";
        }
        return finalize(payload);
      }
      const getFb = fallbacks(catalog, p.id);
      return finalize({ vertical: catalog.slug, last_verified: p.lastVerifiedAt ?? catalog.lastVerified, liveness: p.liveness ?? catalog.liveness, provider: providerFacts(catalog, p, origin), ...(getFb ? { fallbacks: getFb, fallback_basis: "same_category_alphabetical" } : {}), handoff_summary: handoffSummary(catalog, [p], origin), handoff_notice: HANDOFF_NOTICE, ...notice });
    }
    case "filter_providers": {
      const v = validateFilters(a, catalog.insuranceDirectory);
      if (!v.ok) return { error: v.error };
      const out = applyFilters(catalog, v.filters);
      if (compact) {
        // Readiness flags are included when explicitly requested, or whenever a readiness filter was applied.
        const readinessFiltered = READINESS_FILTER_KEYS.some((k) => v.filters[k] !== undefined);
        const payload = compactList(catalog, out.providers, undefined, showReadiness || readinessFiltered);
        if (out.notes.length) payload.notes = out.notes;
        return finalize(withScope(payload));
      }
      const filterFb = fallbacks(catalog, out.providers[0]?.id);
      return finalize(withScope({ vertical: catalog.slug, filters: v.filters, count: out.providers.length, sort: v.filters.sort ?? "name", last_verified: catalog.lastVerified, liveness: catalog.liveness, providers: out.providers.map((p) => providerFacts(catalog, p, origin)), notes: out.notes, ...(filterFb ? { fallbacks: filterFb, fallback_basis: "same_category_alphabetical" } : {}), handoff_summary: handoffSummary(catalog, out.providers, origin), handoff_notice: HANDOFF_NOTICE, ...notice }));
    }
    case "compare_providers": {
      for (const k of Object.keys(a)) if (k !== "ids" && k !== "category") return { error: `unknown argument "${k.slice(0, 40)}"` };
      const hasIds = a.ids !== undefined;
      const hasCat = a.category !== undefined;
      if (!hasIds && !hasCat) return { error: "provide either ids (2-6 provider ids) or category" };
      if (hasIds && hasCat) return { error: "provide either ids or category, not both" };
      let selected: Provider[] = [];
      const notes: string[] = [];
      if (hasIds) {
        if (!Array.isArray(a.ids) || a.ids.length < 2 || a.ids.length > 6) return { error: "ids must be an array of 2 to 6 provider ids" };
        const seen = new Set<string>();
        for (const rawId of a.ids) {
          if (typeof rawId !== "string" || !/^[a-z0-9-]{1,64}$/.test(rawId)) return { error: "each id must be a lowercase slug" };
          if (seen.has(rawId)) return { error: `duplicate provider id "${rawId}"` };
          seen.add(rawId);
          const found = getProvider(catalog, rawId);
          if (!found) return finalize({ error: "unknown provider", provider_id: rawId }, true);
          selected.push(found);
        }
      } else {
        if (typeof a.category !== "string" || !/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/.test(a.category)) return { error: "invalid category" };
        selected = catalog.providers.filter((p) => p.category === a.category || (p.productCategories ?? []).includes(a.category as string));
        if (selected.length === 0) return finalize({ error: "no providers matched category", category: a.category }, true);
      }
      selected.sort((x, y) => x.name.localeCompare(y.name, "en") || x.id.localeCompare(y.id));
      if (selected.length > 6) {
        notes.push(`Showing first 6 of ${selected.length} providers alphabetically; pass explicit ids to compare others.`);
        selected = selected.slice(0, 6);
      }
      const rows = selected.map((p) => {
        const ar = p.agentReadiness;
        const row: Record<string, unknown> = {
          id: p.id,
          name: p.name,
          category: p.category,
          interface: p.interfaceType,
          mcp: ar?.hasOfficialMcp ?? "unknown",
          api: ar?.hasRestApi ?? "unknown",
          free: ar?.hasFreeTier ?? "unknown",
          payg: ar?.payAsYouGo ?? "unknown",
          signup: ar?.selfServeSignup ?? "unknown",
          readiness_last_verified: ar?.lastVerified ?? null,
          liveness: p.liveness ?? catalog.liveness,
          last_verified: p.lastVerifiedAt ?? catalog.lastVerified,
          human_handoff_url: `${origin}${handoffPath(catalog, p)}`,
        };
        const dh = decisionHighlights(p);
        if (dh) row.decision = dh;
        if (p.decision?.dealbreakers?.length) row.dealbreakers = p.decision.dealbreakers;
        if (!compact) {
          row.summary = p.summary;
          row.official_site_host = new URL(p.destinationUrl).hostname;
          row.facts = p.facts;
          if (ar) {
            const expanded: Record<string, unknown> = {};
            for (const ek of ["hasWebhooks", "hasCli", "hasSdk", "soc2", "gdpr"] as const) {
              if (ar[ek] !== undefined) expanded[ek] = ar[ek];
            }
            if (Object.keys(expanded).length) row.expanded_readiness = expanded;
          }
        }
        if (catalog.insuranceDirectory) {
          row.lines_of_business = p.linesOfBusiness;
          row.state_availability = p.stateAvailability;
          row.states_count = (p.states ?? []).length;
          row.program_type = p.programType;
        }
        return row;
      });
      return finalize({
        vertical: catalog.slug,
        sort: "objective (alphabetical)",
        count: rows.length,
        last_verified: catalog.lastVerified,
        liveness: catalog.liveness,
        comparison: rows,
        ...(notes.length ? { notes } : {}),
        handoff_notice: compact ? COMPACT_HANDOFF_NOTICE : HANDOFF_NOTICE,
        ...notice,
        ...(catalog.complianceNotice ? { compliance_notice: catalog.complianceNotice } : {}),
      });
    }
    case "match_constraints": {
      const v = validateConstraints(a, catalog.insuranceDirectory);
      if (!v.ok) return { error: v.error };
      const { matches, excluded } = matchConstraints(catalog, v.constraints);
      const matchRows = matches.map((p) => {
        const row: Record<string, unknown> = {
          id: p.id,
          name: p.name,
          category: p.category,
          human_handoff_url: `${origin}${handoffPath(catalog, p)}`,
          liveness: p.liveness ?? catalog.liveness,
          last_verified: p.lastVerifiedAt ?? catalog.lastVerified,
        };
        const dh = decisionHighlights(p);
        if (dh) row.decision = dh;
        if (p.decision?.dealbreakers?.length) row.dealbreakers = p.decision.dealbreakers;
        if (catalog.insuranceDirectory) {
          row.lines_of_business = p.linesOfBusiness;
          row.state_availability = p.stateAvailability;
          row.program_type = p.programType;
        }
        return row;
      });
      const excludedRows = excluded.map(({ provider: p, disqualifiers }) => ({
        id: p.id,
        name: p.name,
        disqualifiers,
      }));
      return finalize({
        vertical: catalog.slug,
        sort: "objective (alphabetical)",
        constraints: v.constraints,
        match_count: matchRows.length,
        excluded_count: excludedRows.length,
        last_verified: catalog.lastVerified,
        liveness: catalog.liveness,
        matches: matchRows,
        excluded: excludedRows,
        handoff_notice: compact ? COMPACT_HANDOFF_NOTICE : HANDOFF_NOTICE,
        ...notice,
        ...(catalog.complianceNotice ? { compliance_notice: catalog.complianceNotice } : {}),
      });
    }
    case "report_dead_link": {
      for (const k of Object.keys(a)) if (k !== "provider_id" && k !== "reason") return { error: `unknown argument "${k.slice(0, 40)}" (free text is not accepted)` };
      const id = a.provider_id;
      if (typeof id !== "string" || !/^[a-z0-9-]{1,64}$/.test(id)) return { error: "provider_id must be a lowercase slug" };
      if (!getProvider(catalog, id)) return finalize({ error: "unknown provider" }, true);
      const reason = a.reason;
      if (typeof reason !== "string" || !(DEAD_LINK_REASONS as readonly string[]).includes(reason)) return { error: `reason must be one of ${DEAD_LINK_REASONS.join(", ")}` };
      return { ...finalize({ accepted: true, vertical: catalog.slug, provider_id: id, reason, note: "Recorded as an anonymous aggregate demand signal. No personal data is collected or stored." }), signal: { kind: "dead_link", subject: id, detail: reason } };
    }
    case "request_missing_category": {
      for (const k of Object.keys(a)) if (k !== "category_slug" && k !== "kind") return { error: `unknown argument "${k.slice(0, 40)}" (free text is not accepted)` };
      const slug = a.category_slug;
      if (typeof slug !== "string" || slug.length > 40 || !SLUG_RE.test(slug)) return { error: "category_slug must be a lowercase slug of at most 40 characters (letters, digits, hyphens)" };
      if (/\d{7,}/.test(slug)) return { error: "category_slug must not contain long digit sequences" };
      const kind = a.kind ?? "category";
      if (typeof kind !== "string" || !(MISSING_KINDS as readonly string[]).includes(kind)) return { error: `kind must be one of ${MISSING_KINDS.join(", ")}` };
      return { ...finalize({ accepted: true, vertical: catalog.slug, category_slug: slug, kind, note: "Recorded as an anonymous aggregate demand signal. No personal data is collected or stored." }), signal: { kind: "missing_category", subject: slug, detail: kind } };
    }
    case "get_changes": {
      for (const k of Object.keys(a)) if (k !== "since_version") return { error: `unknown argument "${k.slice(0, 40)}"` };
      const sv = a.since_version;
      if (sv !== undefined && (!Number.isInteger(sv) || (sv as number) < 0)) return { error: "since_version must be a non-negative integer" };
      return finalize({ vertical: catalog.slug, feed: JSON.parse(changesFeed(catalog, sv as number | undefined).body) });
    }
    default:
      return { unknownTool: true };
  }
}

export function resourceDefinitions(catalog: Catalog) {
  return [
    {
      uri: `portofcall://${catalog.slug}/matrix`,
      name: `${catalog.slug}-matrix`,
      title: `${catalog.name} Comparison Matrix`,
      description: `Complete alphabetical comparison matrix of all ${catalog.providers.length} providers in ${catalog.name}, including readiness flags, verified decision highlights, dealbreakers, liveness, and human handoff URLs. ${HANDOFF_NOTICE}`,
      mimeType: "application/json",
    },
  ];
}

export function readResource(catalog: Catalog, params: unknown, origin: string): { ok: true; result: unknown } | { ok: false; code: number; error: string } {
  if (typeof params !== "object" || params === null || Array.isArray(params)) {
    return { ok: false, code: -32602, error: "Invalid params" };
  }
  const uri = (params as Record<string, unknown>).uri;
  const expected = `portofcall://${catalog.slug}/matrix`;
  if (typeof uri !== "string" || uri !== expected) {
    return { ok: false, code: -32602, error: `Unknown resource URI (expected ${expected})` };
  }
  const sorted = [...catalog.providers].sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id));
  const providers = sorted.map((p) => {
    const ar = p.agentReadiness;
    const row: Record<string, unknown> = {
      id: p.id,
      name: p.name,
      category: p.category,
      interface: p.interfaceType,
      official_site_host: new URL(p.destinationUrl).hostname,
      mcp: ar?.hasOfficialMcp ?? "unknown",
      api: ar?.hasRestApi ?? "unknown",
      free: ar?.hasFreeTier ?? "unknown",
      payg: ar?.payAsYouGo ?? "unknown",
      signup: ar?.selfServeSignup ?? "unknown",
      readiness_last_verified: ar?.lastVerified ?? null,
      liveness: p.liveness ?? catalog.liveness,
      last_verified: p.lastVerifiedAt ?? catalog.lastVerified,
      human_handoff_url: `${origin}${handoffPath(catalog, p)}`,
    };
    if (ar) {
      const expanded: Record<string, unknown> = {};
      for (const ek of ["hasWebhooks", "hasCli", "hasSdk", "soc2", "gdpr"] as const) {
        if (ar[ek] !== undefined) expanded[ek] = ar[ek];
      }
      if (Object.keys(expanded).length) row.expanded_readiness = expanded;
    }
    const dh = decisionHighlights(p);
    if (dh) row.decision = dh;
    if (p.decision?.dealbreakers?.length) row.dealbreakers = p.decision.dealbreakers;
    if (catalog.insuranceDirectory) {
      row.lines_of_business = p.linesOfBusiness;
      row.state_availability = p.stateAvailability;
      row.states_count = (p.states ?? []).length;
      row.program_type = p.programType;
    }
    return row;
  });
  const payload: Record<string, unknown> = {
    vertical: catalog.slug,
    name: catalog.name,
    version: catalog.version,
    sort: "objective (alphabetical)",
    count: providers.length,
    last_verified: catalog.lastVerified,
    liveness: catalog.liveness,
    providers,
    handoff_notice: HANDOFF_NOTICE,
  };
  if (catalog.insuranceDirectory) payload.insurance_notice = INSURANCE_NOTICE;
  if (catalog.complianceNotice) payload.compliance_notice = catalog.complianceNotice;
  return {
    ok: true,
    result: {
      contents: [
        {
          uri: expected,
          mimeType: "application/json",
          text: JSON.stringify(payload),
        },
      ],
    },
  };
}

/**
 * Handle one JSON-RPC message. Returns undefined for notifications (no response).
 */
export function handleRpc(catalog: Catalog, msg: unknown, origin: string, info: ToolCallInfo, opts: RpcOptions = {}): JsonRpcResponse | undefined {
  if (typeof msg !== "object" || msg === null || Array.isArray(msg)) return err(null, -32600, "Invalid Request");
  const m = msg as Record<string, unknown>;
  const hasId = "id" in m;
  const id: Id = hasId && (typeof m.id === "string" || typeof m.id === "number" || m.id === null) ? (m.id as Id) : null;
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return err(id, -32600, "Invalid Request");
  if (hasId && id === null && m.id !== null) return err(null, -32600, "Invalid Request: id must be string, number or null");
  if (!hasId || m.method.startsWith("notifications/")) return undefined; // notification

  switch (m.method) {
    case "initialize": {
      const params = (m.params && typeof m.params === "object" ? m.params : {}) as Record<string, unknown>;
      const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      const protocolVersion = MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0]!;
      return ok(id, {
        protocolVersion,
        capabilities: supportsScope(catalog) ? { tools: { listChanged: false }, prompts: {}, resources: {} } : { tools: { listChanged: false }, resources: {} },
        serverInfo: { name: catalog.slug, title: `Port of Call ${catalog.name}`, version: SERVER_VERSION },
        instructions: `${catalog.description} Returns structured facts and human handoff links only. ${HANDOFF_NOTICE}${catalog.insuranceDirectory ? " " + INSURANCE_NOTICE : ""}${catalog.complianceNotice ? " " + catalog.complianceNotice : ""}`,
      });
    }
    case "ping":
      return ok(id, {});
    case "prompts/list":
      return ok(id, { prompts: promptDefinitions(catalog) });
    case "prompts/get": {
      const r = getPrompt(catalog, m.params);
      if (!r.ok) return err(id, r.code, r.error);
      return ok(id, r.result);
    }
    case "resources/list":
      return ok(id, { resources: resourceDefinitions(catalog) });
    case "resources/read": {
      const r = readResource(catalog, m.params, origin);
      if (!r.ok) return err(id, r.code, r.error);
      return ok(id, r.result);
    }
    case "tools/list":
      return ok(id, { tools: toolDefinitions(catalog) });
    case "tools/call": {
      const params = m.params;
      if (typeof params !== "object" || params === null || Array.isArray(params)) return err(id, -32602, "Invalid params");
      const p = params as Record<string, unknown>;
      info.tool = typeof p.name === "string" ? p.name : undefined;
      info.args = p.arguments;
      if (p._meta && typeof p._meta === "object") info.clientTrace = (p._meta as Record<string, unknown>)["portofcall/trace"];
      const r = callTool(catalog, p.name, p.arguments, origin, opts);
      if (r.unknownTool) return err(id, -32602, `Unknown tool: ${String(p.name).slice(0, 40)}`);
      if (r.error) return err(id, -32602, `Invalid params: ${r.error}`);
      if ("signal" in r && r.signal) info.signal = r.signal as ToolCallInfo["signal"];
      if ("scope" in r && r.scope) info.scope = r.scope;
      info.isError = r.isError;
      return ok(id, toolResult(r.payload!, r.isError, r.compact));
    }
    default:
      return err(id, -32601, "Method not found");
  }
}

export const MAX_RPC_BODY_BYTES = 16_384;
