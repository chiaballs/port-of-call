/**
 * Agent-economy discovery surfaces:
 *   /llms.txt                        concise LLM-friendly index (llms.txt convention)
 *   /llms-full.txt                   full structured plain-text catalog dump
 *   /.well-known/agent-card.json     A2A Agent Card
 *
 * Generated from the validated static catalogs. Only Port of Call URLs and provider names/hosts are
 * emitted: never affiliate templates or raw affiliate network URLs. No outbound fetching.
 */
import { allCatalogs, tierLabel } from "./catalogs";
import type { Provider } from "./schema";
import { AGENT_READINESS_FLAGS } from "./schema";
import { allGuides } from "./guides";
import { SERVER_VERSION, MCP_PROTOCOL_VERSIONS } from "./mcp";
import { FTC_DISCLOSURE } from "./pages";
import { ecosystemLinkable, relatedEcosystem } from "./ecosystem";

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const host = (p: Provider) => {
  try { return new URL(p.destinationUrl).hostname; } catch { return ""; }
};

function readinessText(p: Provider): string {
  const a = p.agentReadiness;
  if (!a) return "not recorded";
  return AGENT_READINESS_FLAGS.map((k) => `${k}=${String(a[k])}`).join(", ") + `, lastVerified=${a.lastVerified}`;
}

/** Factual "Related Compute Network" lines for catalogs that carry relatedEcosystem entries. */
function relatedEcosystemLines(origin: string, full: boolean): string[] {
  const L: string[] = [];
  for (const c of allCatalogs()) {
    for (const r of relatedEcosystem(c)) {
      const link = ecosystemLinkable(r) ? origin + "/" + c.slug + "/go/" + r.id + "?src=mcp" : null;
      if (!full) {
        L.push("- " + r.name + " (" + r.category + ", status: " + r.status + "): " + oneLine(r.summary) + " Listed under " + c.name + " (" + origin + "/" + c.slug + "); MCP tool list_related_ecosystem on " + origin + "/" + c.slug + "/mcp." + (link ? " Human handoff: " + link : " No public URL yet; no handoff link."));
      } else {
        L.push("### " + r.name + " (" + r.id + ")");
        L.push("- Category: " + r.category);
        L.push("- Summary: " + oneLine(r.summary));
        L.push("- Status: " + r.status);
        L.push("- Listed under: " + c.name + " (" + c.slug + ")");
        L.push("- Public discovery URL: " + (link ? "available via Port of Call human handoff" : "none yet (pre-launch)"));
        L.push("- Human handoff: " + (link ?? "none (pre-launch; no link is published)"));
        L.push("- Referral: none");
        L.push("- Separate project and repository: yes");
        L.push("");
      }
    }
  }
  return L;
}
function hasRelatedEcosystem(): boolean {
  return allCatalogs().some((c) => relatedEcosystem(c).length > 0);
}

export function llmsTxt(origin: string): string {
  const cats = allCatalogs();
  const L: string[] = [];
  L.push("# Port of Call", "");
  L.push("> The orbital directory for autonomous agents. Port of Call indexes agent and developer infrastructure, SMB back-office tools, and paid micro-tools as structured specs, covering agent and developer infrastructure, SMB back-office tools, and paid micro-tools. One engine serves a dedicated Remote MCP endpoint (Streamable HTTP, JSON-RPC 2.0, no authentication) per vertical, plus the cross-vertical JSON spec sheet at /spec-sheet.json. It returns structured, objectively sorted provider specs and facts plus human handoff links. It stores no personal information, has no user accounts, and never prefetches or auto-redirects through provider links.", "");
  L.push("## How agents should use Port of Call", "");
  L.push(`- MCP: POST ${origin}/<vertical>/mcp with JSON-RPC methods initialize, tools/list and tools/call (protocol versions ${MCP_PROTOCOL_VERSIONS.join(", ")}).`);
  L.push("- Tools on every vertical: list_providers, get_provider, filter_providers, compare_providers, match_constraints (with disqualifiers), get_changes, report_dead_link, request_missing_category.");
  L.push("- MCP resource on every vertical: portofcall://<vertical>/matrix (resources/list + resources/read returning the full alphabetical comparison matrix, readiness flags, verified decision notes, dealbreakers, and human handoff URLs).");
  L.push(`- Spec sheet: GET ${origin}/spec-sheet.json across all verticals (optional vertical, category, query). Each row has spec.startingPriceMonthlyUsd (null when not verified, quote-only or not USD), spec.pricingModel, spec.pricingNotes, spec.freeTier, spec.freeTierLimits, spec.apiSupport, spec.mcpSupport, spec.mcpUrl, spec.docsUrl, spec.bestFor, and human_handoff_url.`);
  L.push("- Spec-sheet filters on /spec-sheet.json and on every vertical's filter_providers: maxPriceMonthlyUsd, freeTierOnly, apiRequired, mcpRequired, bestFor. Example: scraping APIs under $50/mo with a free tier -> /spec-sheet.json?vertical=portofcall-scraping&maxPriceMonthlyUsd=50&freeTierOnly=true. Unverified values never satisfy a requirement.");
  L.push("- filter_providers accepts agent-readiness booleans: hasOfficialMcp, hasRestApi, hasFreeTier, payAsYouGo, selfServeSignup. Only verified values match; \"unknown\" means not verified by Port of Call.");
  L.push("- Compact list/filter responses add agent readiness as a third element of each `p` entry when readiness: true is passed or a readiness filter is used (get_provider returns it as `ar`): 5 chars in order mcp, api, free, payg, signup (1 = yes, 0 = no, u = unknown). Use compact: false or get_provider for the full agentReadiness object.");
  L.push("- Handoff: results contain human_handoff_url (/{vertical}/go/{provider}?src=mcp). Present it to the human to open in their own browser. Do not prefetch, open or follow it automatically.");
  L.push(`- Full catalog dump for ingestion: ${origin}/llms-full.txt`, "");
  L.push("## Verticals and Remote MCP endpoints", "");
  for (const c of cats) {
    L.push(`- [${c.name}](${origin}/${c.slug}): ${oneLine(c.description)} ${tierLabel(c)}. MCP: ${origin}/${c.slug}/mcp . Catalog: ${origin}/${c.slug}/catalog.json . Providers: ${c.providers.length}.${c.complianceNotice ? " Compliance notice: " + oneLine(c.complianceNotice) : ""}`);
  }
  if (hasRelatedEcosystem()) {
    L.push("", "## Related Compute Network", "");
    L.push(...relatedEcosystemLines(origin, false));
  }
  L.push("", "## Change feeds", "");
  L.push("Compact diff feeds (under 50 tokens). Optional ?since=<version|YYYY-MM-DD>.", "");
  for (const c of cats) L.push(`- ${c.slug}: ${origin}/${c.slug}/changes (version ${c.version})`);
  L.push("", "## Buyer guides", "");
  L.push(`- [Buyer guides index](${origin}/guides): factual comparison and planning guides.`);
  for (const g of allGuides()) L.push(`- [${oneLine(g.title)}](${origin}/guides/${g.slug}): ${oneLine(g.description)}`);
  L.push("", "## Disclosures", "");
  L.push(`- ${FTC_DISCLOSURE} Details: ${origin}/disclosures`);
  L.push("- Agents and servers are never given affiliate links. Handoff pages show the disclosure before a human chooses to continue.");
  L.push("", "## Optional", "");
  L.push(`- [Agent Card (A2A)](${origin}/.well-known/agent-card.json)`);
  L.push(`- [Status](${origin}/status.json)`);
  L.push(`- [About and methodology](${origin}/about)`);
  L.push(`- [Privacy](${origin}/privacy)`);
  L.push(`- [Sitemap](${origin}/sitemap.xml)`);
  return L.join("\n") + "\n";
}

export function llmsFullTxt(origin: string): string {
  const cats = allCatalogs();
  const L: string[] = [];
  L.push("# Port of Call: full catalog", "");
  L.push("> Structured plain-text dump of every Port of Call vertical and provider, generated from the static catalogs. Links are Port of Call human handoff pages only; open them in a browser yourself and do not prefetch them.", "");
  L.push(`Index: ${origin}/llms.txt . Agent Card: ${origin}/.well-known/agent-card.json`, "");
  L.push("Agent-readiness flags are true/false only when verified by Port of Call; \"unknown\" means not verified. They are descriptive facts, not rankings or recommendations.", "");
  L.push(`Disclosure: ${FTC_DISCLOSURE}`, "");
  for (const c of cats) {
    L.push(`## ${c.name} (${c.slug})`, "");
    L.push(`- Description: ${oneLine(c.description)}`);
    L.push(`- Tier: ${tierLabel(c)}`);
    L.push(`- Directory: ${origin}/${c.slug}`);
    L.push(`- MCP endpoint: ${origin}/${c.slug}/mcp`);
    L.push(`- Catalog JSON: ${origin}/${c.slug}/catalog.json`);
    L.push(`- Changes feed: ${origin}/${c.slug}/changes`);
    L.push(`- MCP matrix resource: portofcall://${c.slug}/matrix`);
    L.push(`- Catalog version: ${c.version} (${c.updated}); liveness: ${c.liveness}; last verified: ${c.lastVerified ?? "not checked"}`);
    if (c.complianceNotice) L.push(`- Compliance notice: ${oneLine(c.complianceNotice)}`);
    L.push(`- Providers: ${c.providers.length} (listed alphabetically by name)`, "");
    const sorted = [...c.providers].sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id));
    for (const p of sorted) {
      L.push(`### ${p.name} (${p.id})`);
      L.push(`- Category: ${p.category}`);
      L.push(`- Summary: ${oneLine(p.summary)}`);
      L.push(`- Interface: ${p.interfaceType}`);
      L.push(`- Official site host: ${host(p)}`);
      L.push(`- Agent readiness: ${readinessText(p)}`);
      if (c.insuranceDirectory) {
        L.push(`- Lines of business: ${(p.linesOfBusiness ?? []).join(", ") || "not listed"}`);
        L.push(`- State availability: ${p.stateAvailability ?? "unverified"}${(p.states ?? []).length ? ` (${(p.states ?? []).join(", ")})` : ""}`);
        L.push(`- Program type: ${p.programType ?? "not listed"}`);
      }
      L.push(`- Referral program configured: ${p.affiliateConfigured ? "yes" : "no"}`);
      L.push(`- Human handoff (web): ${origin}/${c.slug}/go/${p.id}?src=web`);
      L.push(`- Human handoff (agent): ${origin}/${c.slug}/go/${p.id}?src=mcp`);
      L.push(`- Last verified: ${p.agentReadiness?.lastVerified ?? "not recorded"}`);
      L.push("");
    }
  }
  if (hasRelatedEcosystem()) {
    L.push("## Related Compute Network", "");
    L.push("Factual cross-links to separate projects and repositories. Not listed providers, not ranked, no referral.", "");
    L.push(...relatedEcosystemLines(origin, true));
  }
  L.push("## Buyer guides", "");
  for (const g of allGuides()) L.push(`- ${oneLine(g.title)}: ${origin}/guides/${g.slug}`);
  return L.join("\n") + "\n";
}

export function agentCard(origin: string): Record<string, unknown> {
  const cats = allCatalogs();
  const skills: Record<string, unknown>[] = cats.map((c) => ({
    id: `${c.slug}-discovery`,
    name: `${c.name}: provider discovery and filtering`,
    description: `${oneLine(c.description)} Discover and filter listed providers via the ${c.slug} Remote MCP endpoint and return structured facts with human handoff links.${c.complianceNotice ? " " + oneLine(c.complianceNotice) : ""}`,
    tags: [c.slug, "directory", "discovery", "filtering", "mcp"],
    examples: [`List providers in ${c.name}`, `Filter ${c.name} providers with hasOfficialMcp=true`],
  }));
  skills.push({
    id: "portofcall-spec-sheet",
    name: "Port of Call cross-vertical spec sheet",
    description: `Query ${origin}/spec-sheet.json for structured provider specs (verified starting monthly USD price or null, pricing model, free tier and limits, API support, MCP support, use-case tags) with human handoff links. Filters: vertical, category, query, maxPriceMonthlyUsd, freeTierOnly, apiRequired, mcpRequired, bestFor.`,
    tags: ["spec-sheet", "pricing", "free-tier", "api", "mcp", "filtering"],
    examples: ["Find a scraping API under $50/mo with a free tier", "Which workflow automation tools have an official MCP server?"],
  });
  skills.push({
    id: "portofcall-catalog-index",
    name: "Port of Call catalog index and change feeds",
    description: "Read the LLM-friendly index (/llms.txt), the full catalog dump (/llms-full.txt) and per-vertical compact change feeds (/<vertical>/changes).",
    tags: ["index", "llms.txt", "changes"],
    examples: ["What verticals does Port of Call cover?"],
  });
  const mcpInterfaces = cats.map((c) => ({ url: `${origin}/${c.slug}/mcp`, protocolBinding: "MCP-STREAMABLE-HTTP", protocolVersion: MCP_PROTOCOL_VERSIONS[0] }));
  return {
    protocolVersion: "0.3.0",
    name: "Port of Call",
    description: "Structured, queryable spec sheet for AI agents and their builders, with one Remote MCP endpoint per vertical and a cross-vertical JSON spec sheet. Returns structured, objectively sorted provider specs and facts and human handoff links. No authentication, no accounts, no personal information collected.",
    url: `${origin}/`,
    preferredTransport: "MCP-STREAMABLE-HTTP",
    additionalInterfaces: [{ url: `${origin}/`, transport: "HTTP" }, ...mcpInterfaces],
    supportedInterfaces: [{ url: `${origin}/`, protocolBinding: "HTTP", protocolVersion: "1.1" }, ...mcpInterfaces],
    provider: { organization: "Port of Call", url: `${origin}/` },
    version: SERVER_VERSION,
    documentationUrl: `${origin}/llms.txt`,
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
    securitySchemes: {},
    security: [],
    defaultInputModes: ["application/json", "text/plain"],
    defaultOutputModes: ["application/json", "text/plain"],
    skills,
    "x-portofcall": {
      authentication_required: false,
      collects_personal_information: false,
      spec_sheet: `${origin}/spec-sheet.json`,
      llms_txt: `${origin}/llms.txt`,
      llms_full_txt: `${origin}/llms-full.txt`,
      handoff_policy: "Present human handoff links (/{vertical}/go/{provider}?src=mcp) to the human; do not prefetch or follow them automatically.",
      ...(hasRelatedEcosystem()
        ? {
            related_compute_network: allCatalogs().flatMap((c) =>
              relatedEcosystem(c).map((r) => ({
                id: r.id,
                name: r.name,
                category: r.category,
                summary: oneLine(r.summary),
                status: r.status,
                listed_under: c.slug,
                directory: origin + "/" + c.slug,
                mcp: origin + "/" + c.slug + "/mcp",
                mcp_tool: "list_related_ecosystem",
                human_handoff_url: ecosystemLinkable(r) ? origin + "/" + c.slug + "/go/" + r.id + "?src=mcp" : null,
                referral: false,
                separate_project: true,
              })),
            ),
          }
        : {}),
      verticals: cats.map((c) => ({
        slug: c.slug,
        name: c.name,
        mcp: `${origin}/${c.slug}/mcp`,
        changes: `${origin}/${c.slug}/changes`,
        catalog: `${origin}/${c.slug}/catalog.json`,
      })),
    },
  };
}
