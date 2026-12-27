import type { Catalog } from "./schema";

/**
 * Zero-PII intent / budget scoping for the 8 NON-insurance verticals.
 * - `intent` is an allow-listed slug only (the vertical's own catalog categories, plus "any").
 *   Free text, names, emails, phone numbers etc. can never pass the allow-list.
 * - `budget_tier` is one of free | low | mid | enterprise | any.
 * Neither value filters, ranks or recommends providers: catalog pricing is "not_listed",
 * so they are recorded only as anonymous aggregate scope signals.
 * portofcall-insurance is excluded entirely (neutral, unlicensed directory; no intent/budget scoping).
 */
export const BUDGET_TIERS = ["free", "low", "mid", "enterprise", "any"] as const;
export type BudgetTier = (typeof BUDGET_TIERS)[number];

export const SCOPE_PROMPT_NAME = "scope_intent_and_budget";

export function supportsScope(catalog: Catalog): boolean {
  return !catalog.insuranceDirectory;
}

export function intentAllowlist(catalog: Catalog): string[] {
  const cats = [...new Set(catalog.providers.map((p) => p.category))].sort();
  return [...cats, "any"];
}

export interface Scope {
  intent?: string;
  budget_tier?: BudgetTier;
}

/** Pull intent/budget_tier out of tool arguments (mutating `a`) and validate them. */
export function extractScope(a: Record<string, unknown>, catalog: Catalog): { ok: true; scope: Scope } | { ok: false; error: string } {
  const scope: Scope = {};
  const hasIntent = "intent" in a;
  const hasBudget = "budget_tier" in a;
  const intent = a.intent;
  const budget = a.budget_tier;
  delete a.intent;
  delete a.budget_tier;
  if (!hasIntent && !hasBudget) return { ok: true, scope };
  if (!supportsScope(catalog)) {
    return { ok: false, error: `"${hasIntent ? "intent" : "budget_tier"}" is not supported for ${catalog.slug}; this directory does not support intent or budget scoping` };
  }
  if (hasIntent && intent !== undefined && intent !== null) {
    const allowed = intentAllowlist(catalog);
    if (typeof intent !== "string" || !allowed.includes(intent)) {
      return { ok: false, error: `intent must be one of: ${allowed.join(", ")} (allow-listed slugs only; no free text or personal data)` };
    }
    scope.intent = intent;
  }
  if (hasBudget && budget !== undefined && budget !== null) {
    if (typeof budget !== "string" || !(BUDGET_TIERS as readonly string[]).includes(budget)) {
      return { ok: false, error: `budget_tier must be one of: ${BUDGET_TIERS.join(", ")}` };
    }
    scope.budget_tier = budget as BudgetTier;
  }
  return { ok: true, scope };
}

export function promptDefinitions(catalog: Catalog) {
  if (!supportsScope(catalog)) return [];
  return [
    {
      name: SCOPE_PROMPT_NAME,
      title: "Scope intent and budget (zero PII)",
      description: `Before listing ${catalog.name} providers, clarify the user's goal (intent) and rough budget tier using allow-listed values only. Do not ask for or pass names, emails, phone numbers, addresses or other personal data.`,
      arguments: [
        { name: "intent", description: `Optional intent slug: one of ${intentAllowlist(catalog).join(", ")}.`, required: false },
        { name: "budget_tier", description: `Optional budget tier: one of ${BUDGET_TIERS.join(", ")}.`, required: false },
      ],
    },
    {
      name: "verify_agent_readiness",
      title: "Verify agent & integration readiness (zero PII)",
      description: `Verify API, MCP, self-serve signup, compliance, and friction constraints across ${catalog.name} providers before integrating or presenting a human handoff. Never collects personal data.`,
      arguments: [
        { name: "category", description: "Optional category slug to narrow the readiness check.", required: false },
      ],
    },
  ];
}

export function getPrompt(catalog: Catalog, params: unknown): { ok: true; result: unknown } | { ok: false; code: number; error: string } {
  if (typeof params !== "object" || params === null || Array.isArray(params)) return { ok: false, code: -32602, error: "Invalid params" };
  const p = params as Record<string, unknown>;
  const name = p.name;
  if (!supportsScope(catalog)) {
    return { ok: false, code: -32602, error: "Unknown prompt" };
  }
  if (name === "verify_agent_readiness") {
    const args = p.arguments === undefined ? {} : p.arguments;
    if (typeof args !== "object" || args === null || Array.isArray(args)) return { ok: false, code: -32602, error: "Invalid params: arguments must be an object" };
    const a = args as Record<string, unknown>;
    for (const k of Object.keys(a)) if (k !== "category") return { ok: false, code: -32602, error: `Invalid params: unknown argument "${k.slice(0, 40)}"` };
    let category: string | undefined;
    if (a.category !== undefined && a.category !== "") {
      if (typeof a.category !== "string" || !/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/.test(a.category) || a.category.length > 64) {
        return { ok: false, code: -32602, error: "Invalid params: category must be a lowercase slug" };
      }
      category = a.category;
    }
    const text =
      `Verify agent and integration readiness across ${catalog.name}${category ? ` (category: ${category})` : ""} without collecting personal data:\n` +
      `1. Read resource portofcall://${catalog.slug}/matrix or call match_constraints with the user's hard requirements (e.g., requires_self_serve, requires_rest_api, requires_mcp, requires_free_tier, requires_webhooks, requires_soc2, exclude_renewal_jump${category ? `, category: "${category}"` : ""}).\n` +
      `2. Inspect excluded[].disqualifiers and each matched provider's dealbreakers and last_verified timestamp so you can explain tradeoffs accurately.\n` +
      `3. Call compare_providers on the top 2-6 shortlisted IDs if a side-by-side matrix is helpful.\n` +
      `4. Present each provider's human_handoff_url for the user to open in their own browser. Never prefetch or auto-follow handoff links, and never ask for personal data.`;
    return {
      ok: true,
      result: {
        description: promptDefinitions(catalog)[1]!.description,
        messages: [{ role: "user", content: { type: "text", text } }],
      },
    };
  }
  if (name !== SCOPE_PROMPT_NAME) {
    return { ok: false, code: -32602, error: "Unknown prompt" };
  }
  const args = p.arguments === undefined ? {} : p.arguments;
  if (typeof args !== "object" || args === null || Array.isArray(args)) return { ok: false, code: -32602, error: "Invalid params: arguments must be an object" };
  const a = { ...(args as Record<string, unknown>) };
  for (const k of Object.keys(a)) if (k !== "intent" && k !== "budget_tier") return { ok: false, code: -32602, error: `Invalid params: unknown argument "${k.slice(0, 40)}"` };
  const s = extractScope(a, catalog);
  if (!s.ok) return { ok: false, code: -32602, error: `Invalid params: ${s.error}` };
  const intents = intentAllowlist(catalog);
  const known = [s.scope.intent ? `Known intent: ${s.scope.intent}.` : "", s.scope.budget_tier ? `Known budget tier: ${s.scope.budget_tier}.` : ""].filter(Boolean).join(" ");
  const text =
    `Help scope a ${catalog.name} lookup in the Port of Call directory.${known ? " " + known : ""}\n` +
    `1. If the user's goal is unclear, ask briefly what they want to accomplish. Map it to one intent slug: ${intents.join(", ")}.\n` +
    `2. If budget matters, ask for a rough tier only: ${BUDGET_TIERS.join(", ")}.\n` +
    `3. Do not ask for or send any personal data (names, emails, phone numbers, addresses, account details).\n` +
    `4. Call list_providers or filter_providers with the chosen "intent" and "budget_tier" (both optional). They are recorded as anonymous aggregate scope signals; results stay objective and alphabetical.\n` +
    `5. Pricing is not stored in the catalog; point the user to each provider's official site via its Port of Call handoff link, and let the user choose.`;
  return {
    ok: true,
    result: {
      description: promptDefinitions(catalog)[0]!.description,
      messages: [{ role: "user", content: { type: "text", text } }],
    },
  };
}
