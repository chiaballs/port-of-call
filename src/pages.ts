import { escapeHtml as e } from "./security";
import { allCatalogs, getCatalog, getProvider } from "./catalogs";
import type { Catalog, Provider, RelatedEcosystemEntry } from "./schema";
import { ecosystemLinkable, relatedEcosystem } from "./ecosystem";
import { INSURANCE_LINES } from "./schema";
import { applyFilters, INSURANCE_NOTICE, sameCategoryPeers, type Filters } from "./directory";
import { subId, type ClickSrc } from "./redirect";
import { allGuides, featuredGuides, getGuide, guidesForVertical, type Guide } from "./guides";
import { specSheet } from "./spec";

function dirPath(slug: string): string {
  return slug;
}

/** Builder-focused pillars used to group directories on the homepage. */
export const PILLARS: { title: string; blurb: string; slugs: string[] }[] = [
  { title: "Agent & dev infrastructure", blurb: "Search, scraping and data APIs, cloud and app hosting, AI dev tools, voice APIs, workflow automation, databases and agent infrastructure.", slugs: ["portofcall-scraping", "portofcall-hosting", "portofcall-devtools", "portofcall-ai-infra"] },
  { title: "SMB back-office tools", blurb: "Accounting and tax, business formation and registered agents, commerce and ops software.", slugs: ["portofcall-b2b-saas", "portofcall-llc-formation"] },
  { title: "Paid micro-tools & alerts", blurb: "Machine-readable paid micro-tools, including neutral Texas grant, rebate and public-bid alert sources.", slugs: ["portofcall-tx-grants"] },
];

export const FTC_DISCLOSURE =
  "Affiliate disclosure: Port of Call may earn a commission or flat fee if you click a provider link and make a purchase or request a quote, at no extra cost to you. Compensation never changes which providers are listed or their order.";

export const FO_VERIFY_TAG = `<meta name="fo-verify" content="3b823167-a1ba-4d26-9389-1139bd822c42" />`;
export const IMPACT_VERIFY_TAG = `<meta name='impact-site-verification' value='658ad4e3-ba39-40a8-855c-994a026531e2'>`;

export const SITE_DESCRIPTION =
  "The orbital directory for autonomous agents. Structured specs for agent and developer infrastructure, SMB back-office tools, and paid micro-tools, served over JSON and MCP.";

const NAV: [string, string][] = [
  ["/#directories", "Directories"],
  ["/spec-sheet.json", "Spec sheet"],
  ["/blog/", "Blog"],
  ["/guides", "Guides"],
  ["/about", "About"],
  ["/disclosures", "Disclosures"],
  ["/status", "Status"],
];

function navLinks(): string {
  return NAV.map(([href, label]) => `<a href="${href}">${label}</a>`).join("");
}

interface LayoutOpts {
  ogType?: "website" | "article";
  canonical?: string;
}

function layout(
  title: string,
  body: string,
  description: string = SITE_DESCRIPTION,
  extraHead: string = "",
  opts: LayoutOpts = {},
): string {
  const ogType = opts.ogType ?? "website";
  const canonicalTag = opts.canonical ? `<link rel="canonical" href="${e(opts.canonical)}">` : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${FO_VERIFY_TAG}${IMPACT_VERIFY_TAG}
<title>${e(title)}</title>
<meta name="description" content="${e(description)}">${canonicalTag}
<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:type" content="${ogType}"><meta property="og:site_name" content="Port of Call">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/styles.css">${extraHead}</head>
<body><a class="skip" href="#main">Skip to content</a>
<header class="site-header"><div class="wrap header-inner"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">P</span>Port of Call<span class="brand-holly" aria-hidden="true"></span></a><nav aria-label="Primary">${navLinks()}</nav></div></header>
<div class="nameplate"><div class="wrap nameplate-inner"><a class="nameplate-link" href="/" aria-label="Port of Call home"><picture><source media="(max-width:560px)" srcset="/portofcall-nameplate-mobile.svg" width="780" height="190"><img src="/portofcall-nameplate.svg" width="1200" height="190" alt="Port of Call" decoding="async"></picture></a></div></div>
<main id="main" class="wrap">${body}</main>
<footer class="site-footer"><div class="wrap footer-inner">
<div class="footer-brand"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">P</span>Port of Call</a><p class="muted">The orbital directory for autonomous agents.</p></div>
<nav class="footer-nav" aria-label="Footer"><strong>Site</strong><a href="/">Home</a><a href="/#pillar-1">Agent &amp; dev infrastructure</a><a href="/#pillar-2">SMB back-office tools</a><a href="/#pillar-3">Paid micro-tools</a><a href="/guides">Guides</a><a href="/blog/">Blog</a><a href="/spec-sheet.json">Spec Sheet (JSON)</a><a href="/about">About &amp; Methodology</a><a href="/status">Status</a><a href="/sitemap.xml">Sitemap</a></nav>
<nav class="footer-nav" aria-label="Policies"><strong>Policies</strong><a href="/disclosures">Disclosures</a><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Use</a><a href="/contact">Contact &amp; Corrections</a></nav>
</div>
<div class="wrap"><p class="footer-disclosure">${e(FTC_DISCLOSURE)}</p><p class="muted small">&copy; Port of Call. All provider names and trademarks belong to their respective owners.</p></div>
<div class="wrap lf-source">
<nav class="footer-nav" aria-label="Source and contributing"><strong>Source &amp; Contributing</strong><span class="lf-source-links"><a href="https://github.com/chiaballs/port-of-call">GitHub repository</a><a href="https://github.com/chiaballs/port-of-call/issues">Issue tracker</a><a href="https://github.com/chiaballs/port-of-call/blob/main/CONTRIBUTING.md">Contributing guide</a></span></nav>
</div>
</footer>
</body></html>`;
}

/* ---------- Shared helpers ---------- */

const VERTICAL_BLURBS: Record<string, string> = {
  "portofcall-scraping": "Compare search, web scraping and data API platforms side by side.",
  "portofcall-hosting": "Compare web hosting, managed cloud and infrastructure providers.",
  "portofcall-devtools": "Compare developer tools and AI productivity software.",
  "portofcall-b2b-saas": "Compare commerce, HR, payroll and accounting software for businesses.",
  "portofcall-llc-formation": "Compare online LLC formation and registered agent services.",
  "portofcall-travel": "Compare travel eSIM, tour and activity, transfer, flight and accommodation booking sites.",
  "portofcall-vpn": "Compare VPN services and prepaid mobile phone plans.",
  "portofcall-home-services": "Compare marketplaces that connect homeowners with local professionals.",
  "portofcall-ai-infra": "Compare GPU and cloud compute, AI code sandboxes, inference APIs, headless browsers and backend infrastructure for AI agents.",
  "portofcall-insurance": "Browse factual listings of insurance providers and marketplaces by line of business, state and interface.",
  "portofcall-hardware": "Compare computer, graphics card, storage, memory, power supply, mini PC, refurbished electronics and PC parts retailers and manufacturer stores.",
  "portofcall-tx-grants": "Find free public Texas and federal grant, rebate and public-bid portals, plus contractor bookkeeping and field-service software.",
  "portofcall-3d-printing": "Compare FDM and resin 3D printer, multi-color system, and filament/resin manufacturers with verified public specs.",
  "portofcall-security": "Compare antivirus and device-protection software for homes and small businesses with verified public facts.",
};

const VERTICAL_HEADING_LABELS: Record<string, string> = {
  "portofcall-scraping": "search, web scraping & data APIs",
  "portofcall-hosting": "web hosting",
  "portofcall-devtools": "dev tools & AI productivity SaaS",
  "portofcall-b2b-saas": "B2B commerce & ops SaaS",
  "portofcall-llc-formation": "SMB formation & registered agents",
  "portofcall-travel": "travel, eSIMs & activities",
  "portofcall-vpn": "VPN & mobile plans",
  "portofcall-home-services": "home services",
  "portofcall-insurance": "an insurance provider or marketplace",
  "portofcall-tx-grants": "Texas grants, rebates and public bids",
  "portofcall-hardware": "a computer, GPU, storage or PC parts retailer",
  "portofcall-3d-printing": "a 3D printer or filament manufacturer",
  "portofcall-security": "antivirus or device-protection software",
};

const VERTICAL_GUIDES: Record<string, string> = {
  "portofcall-security":
    "Antivirus and device-protection software differs by supported operating systems (Windows, macOS, Android, iOS), whether protection is a single antivirus app or a suite with firewall, VPN or cleanup tools, device counts per plan, and whether small-business plans include central management. Operating systems also include built-in protections. Compare supported platforms, plan coverage, trial and refund terms each vendor publishes, and renewal terms. Check current prices and system requirements on each vendor's official site.",
  "portofcall-3d-printing":
    "3D printing hardware spans open-frame and enclosed CoreXY FDM printers, MSLA resin printers, multi-color filament changers (such as AMS, CFS, ACE Pro, and QIDI Box), and consumable filaments and resins. Compare the printing technology you need, build volume class, enclosed or actively heated chamber support for ASA/ABS and engineering filaments, slicer and local LAN compatibility, and each manufacturer's published warranty and return terms. Always check current prices, regional stock, and specifications on the manufacturer's official store.",
  "portofcall-hardware":
    "Hardware listings range from manufacturer stores for new computers and workstations to refurbished electronics sellers, storage makers and accessory retailers. Where a seller's own site lists them, product categories such as graphics cards, storage, memory, power supplies and mini PCs are shown on its listing and can be used as category filters. Compare the product category you need, whether items are new or refurbished, the condition grades, warranty and return terms each seller publishes, and shipping availability. Check current prices, specifications and stock directly on each retailer's official site.",
  "portofcall-tx-grants":
    "Public grant, rebate and bid portals publish opportunities, eligibility rules, deadlines and program status on their own official sites. Check each portal directly for current openings and requirements, confirm any program status or rebate availability with the administering agency or utility, and review the terms of any software listing on the provider's official site.",
  "portofcall-ai-infra":
    "Agent infrastructure spans GPU and cloud compute, serverless platforms, isolated code sandboxes, open-model inference APIs, headless browser services and managed database backends. Compare the category that matches the workload, how each service is accessed (API, SDK or official MCP server), free-tier and usage-based billing terms, and the limits and pricing published on each provider's official site.",
  "portofcall-scraping":
    "When choosing a scraping or data API provider, compare the type of product (a hosted scraping platform, a scraping API, or a proxy network), how you access it (dashboard, API, or MCP), and the usage limits and pricing published on each provider's official site. Also check each provider's terms of service and the rules of the websites you intend to collect data from, since acceptable-use policies differ between providers.",
  "portofcall-hosting":
    "Hosting options range from shared and WordPress hosting to managed cloud platforms, managed VPS or dedicated servers, and self-managed cloud infrastructure. Compare the hosting type, the level of management included, supported platforms, and the plan limits and pricing listed on each provider's official site. The category labels below let you narrow the list to one hosting type.",
  "portofcall-devtools":
    "This directory groups developer tools and AI productivity software by category, such as AI voice and agent platforms and digital asset marketplaces. Compare what each product is designed to do, how it is accessed (web app, API, or MCP), and its current plans, limits and licensing terms on the provider's official site.",
  "portofcall-b2b-saas":
    "Business software in this directory spans commerce platforms, HR and payroll, global contractor management, and accounting and invoicing. Compare the category that matches the job you need done, the countries or regions each service supports, how it integrates with your other tools, and the pricing published by the provider.",
  "portofcall-llc-formation":
    "Formation services differ in which states they file in, which formation and compliance packages they offer, and whether registered agent service is included or sold separately. Compare the service type, the fees published by each provider, and any state filing fees, which are set by the state and charged separately. Port of Call does not provide legal or tax advice.",
  "portofcall-travel":
    "Travel listings cover eSIM data plans, airport transfers, tour and activity marketplaces, flight search, flight compensation services, and accommodation booking. Compare the category, the destinations or countries covered, cancellation and refund terms, and current prices on each provider's official site, since availability and pricing change frequently.",
  "portofcall-vpn":
    "VPN services and prepaid mobile plans are different products, so start by choosing the category that fits your need. For VPNs, compare supported devices, simultaneous connections, server locations, and published pricing. For mobile plans, compare network coverage, data allowances, and plan terms on the carrier's official site.",
  "portofcall-home-services":
    "Home services marketplaces connect homeowners with local professionals for repairs, maintenance and improvement projects. Compare how each marketplace matches you with pros, which service categories and areas it covers, and how quotes, reviews and guarantees are presented on the marketplace's official site.",
  "portofcall-insurance":
    "Insurance listings can be filtered objectively by state, line of business, NAICS code and interface type (an agent-accessible MCP interface or a web click-out), and are sorted alphabetically or by interface type. Each listing shows the lines of business the provider publicly offers and whether state and NAICS availability has been verified by Port of Call. Licensing, availability, coverage and pricing are determined by each provider and vary by state, so confirm details directly with the provider.",
};

const VERTICAL_ICONS: Record<string, string> = {
  "portofcall-scraping": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/><path d="M8 11h6M11 8v6"/></svg>`,
  "portofcall-hosting": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/></svg>`,
  "portofcall-devtools": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>`,
  "portofcall-b2b-saas": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/></svg>`,
  "portofcall-llc-formation": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`,
  "portofcall-travel": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"/></svg>`,
  "portofcall-vpn": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z"/><path d="M9.5 12.5l1.8 1.8 3.5-3.8"/></svg>`,
  "portofcall-home-services": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6h6v6"/></svg>`,
  "portofcall-insurance": `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l8 4v6c0 5.2-3.4 8.8-8 10-4.6-1.2-8-4.8-8-10V6l8-4z"/><path d="M12 8v8M8 12h8"/></svg>`,
};

function verticalIcon(slug: string): string {
  return VERTICAL_ICONS[slug] ?? `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>`;
}

function humanize(slug: string): string {
  if (slug === "esim") return "eSIM";
  const s = slug.replace(/[-_]+/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const idx = Number(m[2]) - 1;
  return `${months[idx] ?? m[2]} ${Number(m[3])}, ${m[1]}`;
}

function hostOf(p: Provider): string {
  try {
    return new URL(p.destinationUrl).hostname;
  } catch {
    return "";
  }
}

function livenessBadge(c: Catalog): string {
  const label = c.liveness === "ok" ? "Links checked: OK" : c.liveness === "not_checked" ? "Liveness: not yet checked" : `Liveness: ${c.liveness}`;
  return `<span class="badge badge-status">${e(label)}</span>`;
}

function pageHead(eyebrow: string, title: string, lead?: string): string {
  return `<div class="page-head"><p class="eyebrow">${e(eyebrow)}</p><h1>${e(title)}</h1>${lead ? `<p class="lead">${e(lead)}</p>` : ""}</div>`;
}

function guideCard(g: Guide): string {
  const cat = getCatalog(g.vertical);
  return `<article class="guide-card">
<div class="guide-card-top"><span class="badge badge-accent">${e(g.eyebrow)}</span><span class="muted small">${g.readMinutes} min read</span></div>
<h3><a href="/guides/${e(g.slug)}">${e(g.title)}</a></h3>
<p class="guide-card-desc">${e(g.description)}</p>
<div class="guide-card-foot"><span class="muted small">${e(cat?.name ?? g.vertical)} &middot; ${g.featuredProviders.length} providers</span><a class="guide-link" href="/guides/${e(g.slug)}">Read guide <span aria-hidden="true">&rarr;</span></a></div>
</article>`;
}

/* ---------- Homepage ---------- */

export function indexPage(q?: string): string {
  const catalogs = allCatalogs();
  const total = catalogs.reduce((n, c) => n + c.providers.length, 0);
  const priced = catalogs.reduce((n, c) => n + c.providers.filter((p) => specSheet(c, p).startingPriceMonthlyUsd !== null).length, 0);
  const pillarOf = (slug: string) => PILLARS.find((pl) => pl.slugs.includes(slug))?.title ?? "";

  const card = (c: Catalog) =>
    "<article class=\"cat-card\"><div class=\"cat-top\"><div class=\"cat-title-wrap\"><span class=\"cat-icon-wrap\">" + verticalIcon(c.slug) + "</span><h3><a href=\"/" + dirPath(c.slug) + "\">" + e(c.name) + "</a></h3></div><span class=\"badge\">" + c.providers.length + "</span></div>\n" +
    "<p>" + e(VERTICAL_BLURBS[c.slug] ?? c.description) + "</p>\n" +
    "<p class=\"cat-endpoints\"><a href=\"/" + c.slug + "/catalog.json\"><code>/" + c.slug + "/catalog.json</code></a> <code>POST /" + c.slug + "/mcp</code></p></article>";
  const bySlug = new Map(catalogs.map((c) => [c.slug as string, c]));
  const cards = PILLARS.map((pl, i) => "<div class=\"pillar\" id=\"pillar-" + (i + 1) + "\"><p class=\"eyebrow\">Pillar " + (i + 1) + "</p><h3 class=\"pillar-title\">" + e(pl.title) + "</h3><p class=\"muted\">" + e(pl.blurb) + "</p><div class=\"cat-grid\">\n" + pl.slugs.map((sl) => bySlug.get(sl)).filter((c): c is Catalog => !!c).map(card).join("\n") + "</div>" + (pl.slugs.includes("portofcall-tx-grants") ? "<p class=\"spend-note muted small\"><strong>Spend policy:</strong> Paid micro-tool endpoints are planned and are not listed as live until they answer requests. Port of Call never holds, routes, or settles payments.</p>" : "") + "</div>").join("\n");
  const devRows = catalogs
    .map((c) => "<tr><td><a href=\"/" + c.slug + "\">" + e(c.name) + "</a></td><td>" + e(pillarOf(c.slug)) + "</td><td>" + c.providers.length + "</td><td><code>POST /" + c.slug + "/mcp</code></td><td><a href=\"/" + c.slug + "/changes\"><code>/" + c.slug + "/changes</code></a></td></tr>")
    .join("\n");
  const statusRows = catalogs
    .map((c) => "<tr><td><a href=\"/" + c.slug + "\">" + e(c.slug) + "</a></td><td>v" + c.version + "</td><td><span class=\"status-dot status-" + e(c.liveness) + "\"></span>" + e(c.liveness.replace("_", " ")) + "</td><td>" + (c.lastVerified ? e(c.lastVerified.slice(0, 10)) : "not checked") + "</td></tr>")
    .join("\n");

  const sampleCatalog = getCatalog("portofcall-ai-infra");
  const sampleProvider = sampleCatalog ? [...sampleCatalog.providers].sort((a, b) => a.name.localeCompare(b.name, "en"))[0] : undefined;
  const sample = sampleCatalog && sampleProvider
    ? JSON.stringify({ id: sampleProvider.id, name: sampleProvider.name, vertical: sampleCatalog.slug, spec: specSheet(sampleCatalog, sampleProvider), human_handoff_url: "/" + sampleCatalog.slug + "/go/" + sampleProvider.id + "?src=mcp" }, null, 2)
    : "";

  let results = "";
  if (q !== undefined) {
    const needle = q.trim().toLowerCase();
    if (!needle) {
      results = "<p class=\"notice\">Enter a search term to look up providers across all directories.</p>";
    } else {
      const hits: { c: Catalog; p: Provider }[] = [];
      for (const c of catalogs) for (const p of c.providers) {
        const hay = (p.name + " " + p.id + " " + p.summary + " " + p.category + " " + (p.productCategories ?? []).join(" ").replace(/-/g, " ")).toLowerCase();
        if (hay.includes(needle)) hits.push({ c, p });
      }
      hits.sort((a, b) => a.p.name.localeCompare(b.p.name, "en") || a.c.slug.localeCompare(b.c.slug));
      const matchedVerticals = catalogs.filter((c) => c.name.toLowerCase().includes(needle) || c.slug.includes(needle));
      results = "<section class=\"search-results\" aria-live=\"polite\"><h2>Search results for &ldquo;" + e(q.trim()) + "&rdquo;</h2>\n" +
        "<p class=\"muted\">" + hits.length + " provider match" + (hits.length === 1 ? "" : "es") + ", listed alphabetically. <a href=\"/\">Clear search</a></p>\n" +
        (matchedVerticals.length ? "<p>Matching directories: " + matchedVerticals.map((c) => "<a class=\"chip\" href=\"/" + c.slug + "\">" + e(c.name) + "</a>").join(" ") + "</p>" : "") + "\n" +
        (hits.length ? "<div class=\"mini-grid\">" + hits.map(({ c, p }) => "<article class=\"mini-card\"><h3>" + e(p.name) + "</h3><p class=\"muted small\">" + e(c.name) + " &middot; " + e(hostOf(p)) + "</p><p>" + e(p.summary) + "</p><a class=\"btn btn-sm\" href=\"/" + c.slug + "/go/" + e(p.id) + "?src=web\">View provider <span aria-hidden=\"true\">&rarr;</span></a></article>").join("") + "</div>" : "<p class=\"notice\">No providers matched. Try a broader term, or browse the directories below.</p>") + "\n</section>";
    }
  }

  return layout(
    "Port of Call | The orbital directory for autonomous agents",
    "<figure class=\"orbit-banner\"><img class=\"orbit-art\" src=\"/portofcall-orbit.svg\" width=\"1200\" height=\"360\" alt=\"\" decoding=\"async\"></figure>\n" +
    "<section class=\"hero\"><div class=\"hero-grid\"><div class=\"hero-copy\"><p class=\"eyebrow\">Machine-readable spec sheets &middot; MCP &middot; JSON</p>\n" +
    "<h1>The orbital directory for autonomous agents.</h1>\n" +
    "<p class=\"lead\">Structured specs for agent and developer infrastructure, SMB back-office tools, and paid micro-tools: starting monthly price where verified, pricing model, free-tier limits, API and MCP support, and the date each fact was checked. Agents query JSON and MCP endpoints; builders read the same fields on the directory pages.</p>\n" +
    "<div class=\"hero-actions\"><a class=\"btn\" href=\"/spec-sheet.json\">Query the spec sheet</a> <a class=\"btn btn-outline\" href=\"/#directories\">Browse the three pillars</a></div>\n" +
    "<ul class=\"hero-standards\" aria-label=\"Data standards\"><li>Verified facts carry a date</li><li><code>null</code> means not verified</li><li>Objective sorting</li><li>No accounts, cookies, or personal data</li></ul></div>\n" +
    "<div class=\"query-panel\"><p class=\"query-label\">Example query</p><pre><code>GET /spec-sheet.json?vertical=portofcall-ai-infra&amp;mcpRequired=true&amp;maxPriceMonthlyUsd=25</code></pre><p class=\"muted small\">Returns spec rows with <code>human_handoff_url</code> only. Handoff links are for a person to open in their own browser.</p></div></div>\n" +
    "<form class=\"search\" method=\"get\" action=\"/\" role=\"search\"><label for=\"q\">Search providers and directories</label><div class=\"search-row\"><input id=\"q\" name=\"q\" type=\"search\" maxlength=\"80\" placeholder=\"e.g. scraping API, workflow automation, payroll\" value=\"" + e(q ?? "") + "\"><button class=\"btn\" type=\"submit\">Search</button></div></form>\n" +
    "</section>\n" +
    results + "\n" +
    "<section class=\"section telemetry\" aria-labelledby=\"telemetry-title\"><div class=\"section-head section-head-row\"><div><p class=\"eyebrow\">Index telemetry</p><h2 id=\"telemetry-title\">Live index status</h2><p class=\"muted\">Built from catalog metadata. No outbound checks run at request time.</p></div><a class=\"btn btn-outline btn-sm\" href=\"/status\">Status page <span aria-hidden=\"true\">&rarr;</span></a></div>\n" +
    "<dl class=\"telemetry-stats\"><div><dt>Directories</dt><dd>" + catalogs.length + "</dd></div><div><dt>Indexed listings</dt><dd>" + total + "</dd></div><div><dt>Listings with a verified monthly price</dt><dd>" + priced + " / " + total + "</dd></div><div><dt>Schema version</dt><dd>" + e(catalogs[0]?.schemaVersion ?? "not checked") + "</dd></div></dl>\n" +
    "<div class=\"table-wrap\"><table class=\"telemetry-table\"><thead><tr><th>Directory</th><th>Catalog</th><th>Liveness</th><th>Last verified</th></tr></thead><tbody>\n" + statusRows + "\n</tbody></table></div></section>\n" +
    "<section id=\"directories\" class=\"section\"><div class=\"section-head\"><p class=\"eyebrow\">Directories</p><h2>Three pillars</h2><p class=\"muted\">" + catalogs.length + " directories. Each listing links to a handoff page that shows the affiliate disclosure before any outbound click.</p></div>\n" +
    "<div class=\"pillar-list\">\n" + cards + "\n</div></section>\n" +
    "<section class=\"section spec-sample\"><div class=\"section-head\"><p class=\"eyebrow\">Spec row</p><h2>Sample response</h2><p class=\"muted\">One row from <a href=\"/spec-sheet.json?vertical=portofcall-ai-infra\"><code>/spec-sheet.json?vertical=portofcall-ai-infra</code></a>, generated from the current catalog. <code>null</code> means not verified by Port of Call.</p></div>\n" +
    "<pre class=\"code-block\"><code>" + e(sample) + "</code></pre></section>\n" +
    "<section class=\"section dev\"><div class=\"section-head\"><p class=\"eyebrow\">Agent surfaces</p><h2>Endpoints</h2><p class=\"muted\">Each directory exposes a Streamable HTTP MCP server (JSON-RPC 2.0, no authentication). Responses contain structured facts and a human handoff link, never affiliate links.</p></div>\n" +
    "<ul class=\"surface-list\"><li><a href=\"/spec-sheet.json\"><code>GET /spec-sheet.json</code></a> <span class=\"muted\">cross-vertical specs; filters: <code>vertical</code>, <code>category</code>, <code>query</code>, <code>maxPriceMonthlyUsd</code>, <code>freeTierOnly</code>, <code>apiRequired</code>, <code>mcpRequired</code>, <code>bestFor</code></span></li><li><a href=\"/llms.txt\"><code>GET /llms.txt</code></a> <span class=\"muted\">index of endpoints and guides</span></li><li><a href=\"/status.json\"><code>GET /status.json</code></a> <span class=\"muted\">liveness and catalog versions</span></li><li><a href=\"/.well-known/agent-card.json\"><code>GET /.well-known/agent-card.json</code></a> <span class=\"muted\">agent card</span></li></ul>\n" +
    "<p>Tools: <code>list_providers</code>, <code>get_provider</code>, <code>filter_providers</code>, <code>compare_providers</code>, <code>match_constraints</code>, <code>get_changes</code>.</p>\n" +
    "<div class=\"table-wrap\"><table><thead><tr><th>Directory</th><th>Pillar</th><th>Listings</th><th>MCP endpoint</th><th>Changes</th></tr></thead><tbody>\n" + devRows + "\n</tbody></table></div></section>\n" +
    "<section class=\"section blog-teaser\"><div class=\"section-head section-head-row\"><div><p class=\"eyebrow\">Blog</p><h2>Notes for agent builders</h2><p class=\"muted\">What an MCP directory should return: compact facts, exclusion reasons, and human handoff links.</p></div><a class=\"btn btn-outline btn-sm\" href=\"/blog/\">Port of Call Blog <span aria-hidden=\"true\">&rarr;</span></a></div>\n" +
    "<article class=\"guide-card\"><h3><a href=\"/blog/agent-discovery-mcp-directories/\">How AI Agents Find Software and Services: What an MCP Directory Should Return</a></h3><p class=\"guide-card-desc\">Registry entries say a server exists. Agents choosing tools also need comparable provider facts, liveness, and a stated sort order.</p></article></section>\n" +
    "<p class=\"hero-disclosure small\"><strong>Affiliate disclosure:</strong> " + e(FTC_DISCLOSURE.replace(/^Affiliate disclosure: /, "")) + " <a href=\"/disclosures\">Learn more</a>.</p>",
    SITE_DESCRIPTION,
  );
}

/* ---------- Vertical pages ---------- */

const triLabel = (v: boolean | null) => (v === true ? "Yes" : v === false ? "No" : "Not verified");

/** Builder-readable spec sheet for one provider. Same normalized fields agents receive in JSON and MCP. */
function specBlock(c: Catalog, p: Provider): string {
  const s = specSheet(c, p);
  const price = s.startingPriceMonthlyUsd === null ? "Not verified" : s.startingPriceMonthlyUsd === 0 ? "$0" : `$${s.startingPriceMonthlyUsd}`;
  const rows: [string, string][] = [
    ["Starting price / month (USD)", price],
    ["Pricing model", humanize(s.pricingModel)],
    ["Free tier", triLabel(s.freeTier)],
  ];
  if (s.freeTierLimits) rows.push(["Free tier limits", s.freeTierLimits]);
  rows.push(["API", triLabel(s.apiSupport)], ["MCP", triLabel(s.mcpSupport)]);
  if (s.bestFor.length) rows.push(["Use-case tags", s.bestFor.map(humanize).join(", ")]);
  return `<div class="spec-block"><p class="spec-title">Spec sheet</p><dl class="facts spec-facts">${rows.map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join("")}</dl><p class="muted small">${e(s.pricingNotes)}</p></div>`;
}

const triCell = (v: boolean | null) => (v === true ? '<span class="tri tri-yes">yes</span>' : v === false ? '<span class="tri tri-no">no</span>' : '<span class="tri tri-unknown">not verified</span>');

function specTable(c: Catalog, providers: Provider[]): string {
  if (!providers.length) return '<p class="notice">No providers match these filters. <a href="/' + c.slug + '">Show all listings</a>.</p>';
  const rows = providers.map((p) => {
    const s = specSheet(c, p);
    const price = s.startingPriceMonthlyUsd === null ? '<span class="tri tri-unknown">not verified</span>' : s.startingPriceMonthlyUsd === 0 ? "$0" : "$" + s.startingPriceMonthlyUsd;
    return '<tr id="' + e(p.id) + '"><th scope="row"><a href="/' + c.slug + '/go/' + e(p.id) + '?src=web">' + e(p.name) + '</a><span class="row-host">' + e(hostOf(p)) + '</span></th>' +
      '<td>' + e(humanize(p.category)) + '</td>' +
      '<td class="num">' + price + '</td>' +
      '<td>' + e(humanize(s.pricingModel)) + '</td>' +
      '<td>' + triCell(s.freeTier) + '</td>' +
      '<td>' + triCell(s.apiSupport) + '</td>' +
      '<td>' + triCell(s.mcpSupport) + '</td>' +
      '<td class="num">' + (s.verifiedOn ? e(s.verifiedOn) : '<span class="tri tri-unknown">not checked</span>') + '</td>' +
      '<td><a class="btn btn-outline btn-sm" href="/' + c.slug + '/go/' + e(p.id) + '?src=web">View provider</a></td></tr>';
  }).join("\n");
  return '<div class="table-wrap spec-table-wrap"><table class="spec-table"><thead><tr><th scope="col">Provider</th><th scope="col">Category</th><th scope="col">Starting $/mo</th><th scope="col">Pricing model</th><th scope="col">Free tier</th><th scope="col">API</th><th scope="col">MCP</th><th scope="col">Verified</th><th scope="col">Handoff</th></tr></thead><tbody>\n' + rows + '\n</tbody></table></div>';
}

function providerCard(c: Catalog, p: Provider): string {
  return '<article class="card provider" id="card-' + e(p.id) + '"><div class="provider-head"><span class="monogram" aria-hidden="true">' + e(p.name.charAt(0).toUpperCase()) + '</span><div><h2>' + e(p.name) + '</h2><p class="domain">' + e(hostOf(p)) + '</p></div></div>\n' +
    '<p class="summary">' + e(p.summary) + '</p>\n' +
    specBlock(c, p) + '\n' +
    '<div class="card-cta"><a class="btn" href="/' + c.slug + '/go/' + e(p.id) + '?src=web">View provider <span aria-hidden="true">&rarr;</span></a></div></article>';
}

export function verticalPage(c: Catalog, f: Filters, notes: string[] = []): string {
  const out = applyFilters(c, f);
  const cats = [...new Set(c.providers.flatMap((p) => [p.category, ...(p.productCategories ?? [])]))].sort();
  const sel = (cur: string | undefined, v: string) => (cur === v ? " selected" : "");
  const chip = (href: string, label: string, active: boolean) => '<a class="chip' + (active ? " chip-active" : "") + '" href="' + href + '"' + (active ? ' aria-current="true"' : "") + ">" + e(label) + "</a>";
  const chips = '<nav class="chips" aria-label="Filter by category">' + chip("/" + c.slug, "All categories", !f.category) + cats.map((x) => chip("/" + c.slug + "?category=" + encodeURIComponent(x), humanize(x), f.category === x)).join("") + "</nav>";
  const compliance = c.complianceNotice ? '<div class="notice notice-compliance"><strong>Compliance notice:</strong> ' + e(c.complianceNotice) + "</div>" : "";
  const noteHtml = [...notes, ...out.notes].map((n) => '<p class="notice">' + e(n) + "</p>").join("");
  const relGuides = guidesForVertical(c.slug);
  const relGuidesHtml = relGuides.length
    ? '<section class="related-guides" aria-label="Related guides"><div class="related-guides-head"><p class="eyebrow">Guides</p><h2>Related guides for ' + e(c.name) + '</h2></div><ul class="related-guides-list">' + relGuides.map((g) => '<li><a href="/guides/' + e(g.slug) + '"><strong>' + e(g.title) + '</strong><span>' + g.readMinutes + ' min read &rarr;</span></a></li>').join("") + "</ul></section>"
    : "";
  const pillar = PILLARS.find((pl) => pl.slugs.includes(c.slug))?.title ?? "Directory";
  const sortLabel = f.sort === "id" ? "ID (A to Z)" : f.sort === "interface_type" ? "interface type" : "name (A to Z)";
  return layout(
    c.name + " specs | Port of Call",
    '<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/#directories">Directories</a> <span aria-hidden="true">/</span> <span>' + e(c.name) + '</span></nav>\n' +
    '<div class="page-head page-head-vertical"><div><p class="eyebrow">' + e(pillar) + '</p><h1>' + e(c.name) + '</h1><p class="lead">' + e(c.description) + '</p>' +
    '<p class="dir-meta muted small">' + c.providers.length + ' listings &middot; Catalog version ' + c.version + ' (' + e(c.updated) + ') &middot; Last verified: ' + (c.lastVerified ? e(c.lastVerified.slice(0, 10)) : "not checked") + ' &middot; Liveness: ' + e(c.liveness.replace("_", " ")) + '</p></div></div>\n' +
    '<div class="notice notice-ftc"><strong>Affiliate disclosure:</strong> ' + e(FTC_DISCLOSURE.replace(/^Affiliate disclosure: /, "")) + ' <a href="/disclosures">Learn more</a>.</div>\n' +
    compliance + "\n" +
    chips + '\n' +
    '<form class="filters" method="get" action="/' + c.slug + '"><label>Category<select name="category"><option value="">Any</option>' + cats.map((x) => '<option value="' + e(x) + '"' + sel(f.category, x) + ">" + e(humanize(x)) + "</option>").join("") + '</select></label>\n' +
    '<label>Sort<select name="sort"><option value="name"' + sel(f.sort, "name") + '>Name (A&ndash;Z)</option><option value="id"' + sel(f.sort, "id") + '>ID (A&ndash;Z)</option><option value="interface_type"' + sel(f.sort, "interface_type") + '>Interface type</option></select></label>\n' +
    '<button class="btn" type="submit">Apply</button></form>\n' +
    noteHtml + '<p class="muted results-count">' + out.providers.length + ' listing' + (out.providers.length === 1 ? "" : "s") + '. Sorted objectively by ' + e(sortLabel) + '. <code>not verified</code> means Port of Call has not verified the value. <a href="/spec-sheet.json?vertical=' + c.slug + '"><code>/spec-sheet.json?vertical=' + c.slug + '</code></a></p>\n' +
    specTable(c, out.providers) + '\n' +
    '<div class="provider-grid spec-cards">\n' + out.providers.map((p) => providerCard(c, p)).join("\n") + '\n</div>\n' +
    relGuidesHtml + '\n' +
    (c.slug === "portofcall-hosting" ? '<p class="muted small">Related note: <a href="/blog/agent-discovery-mcp-directories/">How AI Agents Find Software and Services: What an MCP Directory Should Return</a></p>' : "") + '\n' +
    relatedEcosystemSection(c) + '\n' +
    '<aside class="meta-box"><p class="muted small">For agents: MCP endpoint <code>POST /' + c.slug + '/mcp</code> &middot; Changes <a href="/' + c.slug + '/changes"><code>/' + c.slug + '/changes</code></a> &middot; Catalog <a href="/' + c.slug + '/catalog.json"><code>/' + c.slug + '/catalog.json</code></a> &middot; <a href="/status">Status</a></p></aside>',
    (VERTICAL_BLURBS[c.slug] ?? c.description) + " Spec fields: starting monthly price where verified, pricing model, free tier, API and MCP support, verified date.",
  );
}

/* ---------- Guides hub & article pages ---------- */

export function guidesIndexPage(origin: string, verticalFilter?: string): string {
  const guides = allGuides();
  const verticalSlugsWithGuides = [...new Set(guides.map((g) => g.vertical))];
  const filtered = verticalFilter ? guides.filter((g) => g.vertical === verticalFilter) : [...guides];
  const activeCat = verticalFilter ? getCatalog(verticalFilter) : undefined;

  const chip = (href: string, label: string, active: boolean) =>
    `<a class="chip${active ? " chip-active" : ""}" href="${href}"${active ? ' aria-current="true"' : ""}>${e(label)}</a>`;
  const filterChips = `<nav class="chips" aria-label="Filter guides by directory">${chip("/guides", `All guides (${guides.length})`, !verticalFilter)}${verticalSlugsWithGuides
    .map((slug) => {
      const cat = getCatalog(slug);
      const count = guides.filter((g) => g.vertical === slug).length;
      return chip(`/guides?vertical=${encodeURIComponent(slug)}`, `${cat?.name ?? slug} (${count})`, verticalFilter === slug);
    })
    .join("")}</nav>`;

  const leadGuide = filtered[0];
  const restGuides = filtered.slice(1);
  const leadCat = leadGuide ? getCatalog(leadGuide.vertical) : undefined;

  const leadHtml = leadGuide
    ? `<article class="lead-guide-card">
<div class="lead-guide-body">
  <div class="guide-card-top"><span class="badge badge-accent">${e(leadGuide.eyebrow)}</span><span class="muted small">Updated ${e(formatDate(leadGuide.updated))} &middot; ${leadGuide.readMinutes} min read</span></div>
  <h2><a href="/guides/${e(leadGuide.slug)}">${e(leadGuide.title)}</a></h2>
  <p class="lead">${e(leadGuide.description)}</p>
  <ul class="takeaway-mini">${leadGuide.takeaways.slice(0, 2).map((t) => `<li>${e(t)}</li>`).join("")}</ul>
  <div class="lead-guide-actions"><a class="btn" href="/guides/${e(leadGuide.slug)}">Read full guide <span aria-hidden="true">&rarr;</span></a><a class="btn btn-outline" href="/${e(leadGuide.vertical)}">Browse ${e(leadCat?.name ?? leadGuide.vertical)}</a></div>
</div>
</article>`
    : `<p class="notice">No guides are published for this directory yet. <a href="/guides">View all guides</a>.</p>`;

  const title = activeCat ? `${activeCat.name} Guides — Port of Call` : "Buyer Guides & Comparisons — Port of Call";
  const desc = activeCat
    ? `Independent comparison guides and buyer checklists for ${activeCat.name}, with clear affiliate disclosures.`
    : "Independent, fact-first buyer guides and side-by-side comparison checklists across web scraping and data APIs, cloud and app hosting, B2B ops software, and business formation.";
  const canonical = verticalFilter ? `${origin}/guides?vertical=${encodeURIComponent(verticalFilter)}` : `${origin}/guides`;

  return layout(
    title,
    `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <span>Guides</span>${activeCat ? ` <span aria-hidden="true">/</span> <span>${e(activeCat.name)}</span>` : ""}</nav>
${pageHead("Port of Call Editorial", activeCat ? `${activeCat.name} Guides` : "Buyer Guides & Comparisons", desc)}
<figure class="orbit-banner orbit-banner-compact"><img class="orbit-art" src="/portofcall-orbit.svg" width="1200" height="360" alt="" decoding="async"></figure>
<div class="notice notice-ftc"><strong>Affiliate disclosure:</strong> ${e(FTC_DISCLOSURE.replace(/^Affiliate disclosure: /, ""))} <a href="/disclosures">Learn more</a>.</div>
${filterChips}
${leadHtml}
${restGuides.length ? `<section class="section"><div class="section-head"><h2>More guides</h2></div><div class="guides-grid">${restGuides.map(guideCard).join("\n")}</div></section>` : ""}`,
    desc,
    "",
    { ogType: "website", canonical },
  );
}

export function guideArticlePage(origin: string, g: Guide): string {
  const cat = getCatalog(g.vertical);
  const providers = g.featuredProviders
    .map((id) => (cat ? getProvider(cat, id) : undefined))
    .filter((p): p is Provider => p !== undefined);

  const tableHeaders = g.comparisonTable.headers.map((h) => `<th>${e(h)}</th>`).join("");
  const tableRows = g.comparisonTable.rows
    .map((row) => `<tr>${row.map((cell, i) => (i === 0 ? `<td><strong>${e(cell)}</strong></td>` : `<td>${e(cell)}</td>`)).join("")}</tr>`)
    .join("\n");

  const sectionsHtml = g.sections
    .map(
      (s) => `<section class="article-section"><h2>${e(s.heading)}</h2>${s.paragraphs.map((p) => `<p>${e(p)}</p>`).join("")}${s.bullets?.length ? `<ul class="checklist">${s.bullets.map((b) => `<li>${e(b)}</li>`).join("")}</ul>` : ""}</section>`,
    )
    .join("\n");

  const providersHtml = providers
    .map(
      (p) => `<article class="card guide-provider-card"><div class="provider-head"><span class="monogram" aria-hidden="true">${e(p.name.charAt(0).toUpperCase())}</span><div><h3>${e(p.name)}</h3><p class="domain">${e(hostOf(p))}</p></div></div>
<p class="summary">${e(p.summary)}</p>
<p class="badges"><span class="badge">${e(humanize(p.category))}</span><span class="badge">${e(humanize(p.interfaceType))}</span></p>
<p class="muted small">${e(p.factsNote)}</p>
<div class="card-cta"><a class="btn" href="/${dirPath(g.vertical)}/go/${e(p.id)}?src=web">View ${e(p.name)} <span aria-hidden="true">&rarr;</span></a></div></article>`,
    )
    .join("\n");

  const faqsHtml = g.faqs
    .map((f) => `<article class="faq-item"><h3>${e(f.question)}</h3><p>${e(f.answer)}</p></article>`)
    .join("\n");

  const related = g.relatedSlugs
    .map((slug) => getGuide(slug))
    .filter((rg): rg is Guide => rg !== undefined);

  return layout(
    `${g.title} — Port of Call`,
    `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/guides">Guides</a> <span aria-hidden="true">/</span> <a href="/${e(g.vertical)}">${e(cat?.name ?? g.vertical)}</a></nav>
<article class="article-shell">
<figure class="orbit-banner orbit-banner-compact"><img class="orbit-art" src="/portofcall-orbit.svg" width="1200" height="360" alt="" decoding="async"></figure>
<header class="article-header">
  <div class="article-meta-top"><a class="badge badge-accent" href="/${e(g.vertical)}">${e(cat?.name ?? g.vertical)}</a><span class="badge">${e(g.eyebrow)}</span></div>
  <h1>${e(g.title)}</h1>
  <p class="lead">${e(g.description)}</p>
  <p class="article-byline muted small">Updated ${e(formatDate(g.updated))} &middot; ${g.readMinutes} min read &middot; Independent comparison &middot; <a href="/about">Methodology</a></p>
</header>
<div class="notice notice-ftc"><strong>Affiliate disclosure:</strong> ${e(FTC_DISCLOSURE.replace(/^Affiliate disclosure: /, ""))} <a href="/disclosures">Learn more</a>.</div>
<section class="takeaways" aria-label="Key takeaways"><h2>Key Takeaways</h2><ul>${g.takeaways.map((t) => `<li>${e(t)}</li>`).join("")}</ul></section>
<div class="prose article-intro"><p>${e(g.intro)}</p></div>
<section class="article-section"><h2>Side-by-side comparison</h2><p class="muted small">${e(g.comparisonTable.caption)}. Verify current pricing and plan terms directly on each provider's official site.</p>
<div class="table-wrap"><table><thead><tr>${tableHeaders}</tr></thead><tbody>${tableRows}</tbody></table></div></section>
<div class="prose">${sectionsHtml}</div>
<section class="article-section" id="featured-providers"><h2>Providers mentioned in this guide</h2><p class="muted">Every link below opens a Port of Call handoff page showing our affiliate disclosure before you continue to the provider's official site.</p>
<div class="provider-grid guide-providers">${providersHtml}</div>
<p class="browse-more"><a class="btn btn-outline" href="/${dirPath(g.vertical)}">Browse all ${e(cat?.name ?? g.vertical)} listings <span aria-hidden="true">&rarr;</span></a></p></section>
<section class="article-section"><h2>Frequently asked questions</h2><div class="faq-list">${faqsHtml}</div></section>
</article>
${related.length ? `<section class="section"><div class="section-head"><h2>Related guides</h2></div><div class="guides-grid">${related.map(guideCard).join("\n")}</div></section>` : ""}`,
    g.description,
    "",
    { ogType: "article", canonical: `${origin}/guides/${g.slug}` },
  );
}

/** Factual "Related Compute Marketplace" card(s). Pre-launch entries render no link at all. */
export function relatedEcosystemSection(c: Catalog): string {
  const rel = relatedEcosystem(c);
  if (!rel.length) return "";
  const cards = rel
    .map((r) => {
      const linkable = ecosystemLinkable(r);
      const statusText = r.status === "pre_launch" ? "Pre-launch: no public URL available yet" : "Live";
      const cta = linkable
        ? "<div class=\"card-cta\"><a class=\"btn btn-outline\" href=\"/" + c.slug + "/go/" + e(r.id) + "?src=web\">Visit " + e(r.name) + " <span aria-hidden=\"true\">&rarr;</span></a></div>"
        : "";
      return "<article class=\"card related-ecosystem-card\"><div class=\"provider-head\"><div><h3>" + e(r.name) + "</h3><p class=\"domain\">" + e(r.category) + "</p></div></div>" +
        "<p class=\"summary\">" + e(r.summary) + "</p>" +
        "<p class=\"badges\"><span class=\"badge\">" + e(statusText) + "</span><span class=\"badge\">Separate project</span><span class=\"badge\">No referral</span></p>" +
        cta + "</article>";
    })
    .join("\n");
  return "<section class=\"section related-ecosystem\" aria-label=\"Related Compute Marketplace\"><div class=\"section-head\"><h2>Related Compute Marketplace</h2><p class=\"muted small\">Factual cross-link to a separate project and repository. Not a listed provider, not ranked, and not a referral.</p></div><div class=\"provider-grid\">" + cards + "</div></section>";
}

/** Human handoff page for a live related-ecosystem entry. Never redirects; no referral. */
export function ecosystemHandoffPage(c: Catalog, r: RelatedEcosystemEntry, src: ClickSrc): string {
  let host = "";
  try { host = new URL(r.publicDiscoveryUrl ?? "").hostname; } catch { host = ""; }
  return layout(
    "Continue to " + r.name + " \u2014 Port of Call",
    "<nav class=\"breadcrumb\" aria-label=\"Breadcrumb\"><a href=\"/\">Home</a> <span aria-hidden=\"true\">/</span> <a href=\"/" + c.slug + "\">" + e(c.name) + "</a> <span aria-hidden=\"true\">/</span> <span>Handoff</span></nav>" +
    "<section class=\"handoff card\">" +
    "<p class=\"eyebrow\">You are leaving Port of Call</p><h1>Continue to " + e(r.name) + "</h1>" +
    "<div class=\"notice\"><strong>Related project:</strong> " + e(r.name) + " is a separate project and repository. This is a factual cross-link, not a referral; Port of Call earns nothing from it.</div>" +
    "<p class=\"summary\">" + e(r.summary) + "</p>" +
    "<dl class=\"facts\"><dt>Category</dt><dd>" + e(r.category) + "</dd><dt>Public site</dt><dd>" + e(host) + "</dd></dl>" +
    "<p>Nothing happens until you click the button below. The link opens in your own browser.</p>" +
    "<p><a class=\"btn btn-lg\" rel=\"nofollow noopener\" href=\"/" + c.slug + "/go/" + e(r.id) + "/out?src=" + src + "\">Continue to " + e(r.name) + " (" + e(host) + ") <span aria-hidden=\"true\">&rarr;</span></a></p>" +
    "<p class=\"muted small\">Source: " + (src === "mcp" ? "agent handoff" : "web directory") + "</p>" +
    "<p><a href=\"/" + c.slug + "\">&larr; Back to " + e(c.name) + "</a></p>" +
    "</section>",
    "Human handoff page for " + r.name + ", a separate related compute project.",
  );
}

/* ---------- Handoff ---------- */

function formatFlag(v: boolean | "yes" | "no" | "unknown" | undefined): string {
  if (v === true || v === "yes") return "Yes";
  if (v === false || v === "no") return "No";
  return "Unknown";
}

export function handoffPage(c: Catalog, p: Provider, src: ClickSrc): string {
  const sid = subId(c.slug, p.id, src);
  const neutralDir = c.insuranceDirectory || c.slug === "portofcall-tx-grants";
  const notice = c.insuranceDirectory
    ? `<div class="notice notice-insurance"><strong>Insurance directory notice:</strong> ${e(INSURANCE_NOTICE)}</div>`
    : c.complianceNotice
      ? `<div class="notice"><strong>Compliance notice:</strong> ${e(c.complianceNotice)}</div>`
      : "";

  const peers = sameCategoryPeers(c, p).slice(0, 3);
  const others = peers.length > 0 ? peers : (neutralDir ? [] : []);
  const otherHeading = neutralDir
    ? `Other listings in ${e(c.name)}`
    : `Same-category alternatives (${e(humanize(p.category))})`;
  const otherSub = neutralDir
    ? "Listed alphabetically. Neutral directory; no recommendations or rankings."
    : "Same-category listings in alphabetical order.";
  const otherHtml = others.length
    ? `<section class="section others"><h2>${otherHeading}</h2><p class="muted small">${otherSub}</p><div class="mini-grid">${others
        .map((o) => `<article class="mini-card"><h3>${e(o.name)}</h3><p class="muted small">${e(hostOf(o))}</p><p>${e(o.summary)}</p><a class="btn btn-outline btn-sm" href="/${c.slug}/go/${e(o.id)}?src=web">View ${e(o.name)} <span aria-hidden="true">&rarr;</span></a></article>`)
        .join("")}</div><p><a href="/${c.slug}">See all ${e(c.name)} listings <span aria-hidden="true">&rarr;</span></a></p></section>`
    : `<p><a href="/${c.slug}">See all ${e(c.name)} listings <span aria-hidden="true">&rarr;</span></a></p>`;

  const insFacts = c.insuranceDirectory
    ? `<dt>Lines of business</dt><dd>${e((p.linesOfBusiness ?? []).map(humanize).join(", ") || "not listed")}</dd><dt>State availability</dt><dd>${p.stateAvailability === "verified" ? `${(p.states ?? []).length} jurisdictions (${e((p.states ?? []).slice(0, 8).join(", "))}${(p.states ?? []).length > 8 ? ", …" : ""})` : "Not verified by Port of Call"}</dd>`
    : `<dt>Category</dt><dd>${e(humanize(p.category))}</dd>`;

  const livenessVal = p.liveness ?? c.liveness;
  const verifiedVal = p.lastVerifiedAt ?? c.lastVerified;
  const livenessHtml = `<dt>Liveness</dt><dd>${e(humanize(livenessVal))}${verifiedVal ? ` (verified ${e(verifiedVal.slice(0, 10))})` : ""}</dd>`;

  const factsHtml = p.facts.length
    ? `<div class="preflight-block"><h2>Verified facts</h2><ul>${p.facts.map((f) => `<li>${e(f)}</li>`).join("")}</ul></div>`
    : "";

  let readinessHtml = "";
  if (p.agentReadiness) {
    const ar = p.agentReadiness;
    const rows: [string, string][] = [
      ["Official MCP", formatFlag(ar.hasOfficialMcp)],
      ["REST API", formatFlag(ar.hasRestApi)],
      ["Free tier", formatFlag(ar.hasFreeTier)],
      ["Pay-as-you-go", formatFlag(ar.payAsYouGo)],
      ["Self-serve signup", formatFlag(ar.selfServeSignup)],
    ];
    if (ar.hasWebhooks !== undefined) rows.push(["Webhooks", formatFlag(ar.hasWebhooks)]);
    if (ar.hasCli !== undefined) rows.push(["CLI", formatFlag(ar.hasCli)]);
    if (ar.hasSdk !== undefined) rows.push(["SDK", formatFlag(ar.hasSdk)]);
    if (ar.soc2 !== undefined) rows.push(["SOC 2", formatFlag(ar.soc2)]);
    if (ar.gdpr !== undefined) rows.push(["GDPR", formatFlag(ar.gdpr)]);
    readinessHtml = `<div class="preflight-block"><h2>Agent &amp; automation readiness</h2><dl class="facts">${rows.map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join("")}</dl><p class="muted small">Readiness last verified: ${e(ar.lastVerified)}.</p></div>`;
  }

  let decisionHtml = "";
  if (p.decision) {
    const d = p.decision;
    const drows: [string, string][] = [["Signup model", humanize(d.signupFriction)]];
    if (d.contractTerms?.renewalPriceHigherThanIntro !== undefined) drows.push(["Renewal higher than intro", formatFlag(d.contractTerms.renewalPriceHigherThanIntro)]);
    if (d.contractTerms?.refundWindow) drows.push(["Refund window", d.contractTerms.refundWindow]);
    if (d.contractTerms?.minTerm) drows.push(["Minimum term", d.contractTerms.minTerm]);
    if (d.contractTerms?.minSeats) drows.push(["Minimum seats", d.contractTerms.minSeats]);
    if (d.freeTierLimits) drows.push(["Free tier scope", d.freeTierLimits]);
    if (d.coverage) drows.push(["Coverage", Array.isArray(d.coverage) ? d.coverage.join(", ") : d.coverage]);
    const dealbreakersHtml = d.dealbreakers?.length
      ? `<h3>Known friction &amp; constraints</h3><ul>${d.dealbreakers.map((item) => `<li>${e(item)}</li>`).join("")}</ul>`
      : "";
    decisionHtml = `<div class="preflight-block"><h2>Pre-flight decision notes</h2><dl class="facts">${drows.map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join("")}</dl>${dealbreakersHtml}<p class="muted small">Verified ${e(d.verifiedOn)} &middot; ${e(d.sourceNote)}</p></div>`;
  }

  return layout(
    `Continue to ${p.name} — Port of Call`,
    `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/${c.slug}">${e(c.name)}</a> <span aria-hidden="true">/</span> <span>Handoff</span></nav>
<section class="handoff card">
<p class="eyebrow">You are leaving Port of Call</p><h1>Continue to ${e(p.name)}</h1>
<div class="notice notice-ftc"><strong>Affiliate disclosure:</strong> ${e(FTC_DISCLOSURE.replace(/^Affiliate disclosure: /, ""))}${p.affiliateConfigured ? "" : " No affiliate program is currently configured for this provider; the link goes to the provider's official site."}</div>
${notice}
<p class="summary">${e(p.summary)}</p>
<dl class="facts">${insFacts}<dt>Interface</dt><dd>${e(humanize(p.interfaceType))}</dd><dt>Official site</dt><dd>${e(hostOf(p))}</dd>${livenessHtml}</dl>
${factsHtml}${decisionHtml}${readinessHtml}
<p class="muted small">${e(p.factsNote)} Pricing and terms are set by the provider; confirm them on the official site.</p>
<p>Nothing happens until you click the button below. The link opens in your own browser.</p>
<p><a class="btn btn-lg" rel="nofollow sponsored noopener" href="/${c.slug}/go/${e(p.id)}/out?src=${src}">Continue to ${e(p.name)} (${e(hostOf(p))}) <span aria-hidden="true">&rarr;</span></a></p>
<p class="muted small">Referral tag: <code>${e(sid)}</code> &middot; Source: ${src === "mcp" ? "agent handoff" : "web directory"}</p>
<p><a href="/${c.slug}">&larr; Back to ${e(c.name)}</a></p>
</section>
${otherHtml}`,
    `Handoff page for ${p.name} in the Port of Call ${c.name} directory, with affiliate disclosure shown before you continue.`,
  );
}

/* ---------- Trust & policy pages ---------- */

export function disclosuresPage(): string {
  return layout(
    "Disclosures — Port of Call",
    `${pageHead("Policies", "Disclosures")}
<div class="prose">
<h2>Affiliate disclosure (FTC)</h2><p>${e(FTC_DISCLOSURE)}</p>
<p>Outbound links pass through a Port of Call handoff page that shows this disclosure before you choose to continue. Agents and servers are never given affiliate links, and Port of Call does not prefetch or automatically redirect through them.</p>
<h2>Non-custodial payment rails (Phase 2)</h2><p>Some listings may later describe a seller-owned payment endpoint (x402/USDC, Stripe or Polar). Port of Call only displays that information. It never processes, holds, routes or settles payments, never proxies payment endpoints, and does not collect payment details, personal information or KYC data.</p>
<h2>Accuracy</h2><p>Pricing and state availability are not stored unless verified; catalog entries say so where applicable.</p>
</div>`,
    "Port of Call affiliate disclosure and accuracy notes.",
  );
}

export function privacyPage(): string {
  return layout(
    "Privacy Policy — Port of Call",
    `${pageHead("Policies", "Privacy Policy", "Port of Call is designed to work without collecting personal information.")}
<div class="prose">
<ul><li>No user accounts, no sign-in, no database of users.</li>
<li>No cookies and no third-party tracking scripts.</li>
<li>Port of Call does not ask for or store personal information, email addresses, or phone numbers.</li>
<li>Port of Call holds no funds and processes no payments.</li>
<li>Aggregate usage counts (MCP calls, page views, click-outs, bot vs non-bot) are recorded with Cloudflare analytics without IP addresses.</li>
<li>Search terms entered in the homepage search are used only to return matching listings for that request and are not stored in a user profile.</li></ul>
<h2>Outbound provider links</h2>
<p>Provider links on Port of Call open a Port of Call handoff page that shows our affiliate disclosure before you choose to continue to the provider's official site. Port of Call does not send you through affiliate links automatically. Once you continue to a provider's website, that provider's own privacy policy and terms apply, and any affiliate network involved may use its own tracking as described in its policy. ${e(FTC_DISCLOSURE)} See <a href="/disclosures">Disclosures</a> for details.</p>
<h2>Hosting</h2>
<p>Port of Call runs on Cloudflare's network. Like any web host, Cloudflare processes technical request data such as IP addresses to deliver and protect the site. Port of Call's own analytics record aggregate counts only, without IP addresses.</p>
<h2>Optional agent traces (ATIF v2.0)</h2>
<p>Tier 1 MCP endpoints may accept agent traces only when the agent explicitly opts in by sending the header <code>X-Port-of-Call-Trace-Consent: true</code>. Opt-in traces are stored in a private Cloudflare R2 bucket. A strict allow-list keeps only directory-related fields; every other field is dropped, and email addresses, phone numbers, IP addresses, and tokens are redacted. Traces are not linked to identities, and requests without the consent header are never traced.</p>
</div>`,
    "Port of Call privacy: no accounts, no cookies, no personal information collected.",
  );
}

export function aboutPage(): string {
  return layout(
    "About & Editorial Methodology — Port of Call",
    `${pageHead("About Port of Call", "About & Editorial Methodology", "How Port of Call selects, organizes and maintains its listings.")}
<div class="prose">
<h2>Our mission</h2>
<p>Port of Call is an independent spec sheet that helps AI agents and their builders find and compare agent and developer infrastructure, SMB back-office tools, and paid micro-tools. It brings factual, side-by-side information into one place, without popups, sign-up walls or tracking.</p>
<h2>How providers are selected</h2>
<p>Providers are grouped into focused directories by the job a visitor is trying to do. A provider is listed when it offers a relevant product or service in that category and has a working official website. Listings describe what a provider offers; they are not endorsements.</p>
<h2>How listings are organized</h2>
<p>Listings are sorted objectively: alphabetically by name, by ID, or by interface type. Visitors can narrow results with category filters. Port of Call does not rank providers by quality, price, popularity or payment, and does not label any provider as a pick or recommendation.</p>
<h2>How facts are maintained</h2>
<p>Each directory has a catalog version and an update date. Pricing is not stored unless it has been verified; otherwise listings direct visitors to the provider's official site for current pricing and terms. Provider links are reviewed on a regular weekly liveness schedule, and the <a href="/status">status page</a> shows each directory's liveness state and last verification date. Each directory also publishes a compact <code>/&lt;vertical&gt;/changes</code> feed so changes can be tracked.</p>
<h2>Compensation and editorial independence</h2>
<p>${e(FTC_DISCLOSURE)} Port of Call does not accept payment for placement or ordering, and affiliate relationships do not determine whether a provider appears.</p>
<h2>For web visitors and AI assistants</h2>
<p>People can browse each directory on the web, filter listings, and click through a handoff page that shows the affiliate disclosure before continuing to the provider's official site in their own browser. AI assistants can query the same directories through zero-auth MCP endpoints at <code>/&lt;vertical&gt;/mcp</code>, which return structured facts and a human handoff link for the user to open. Agents and servers are never given affiliate links.</p>
<h2>Corrections</h2>
<p>If you spot an outdated listing, a broken link or a missing category, see <a href="/contact">Contact &amp; Directory Corrections</a>.</p>
</div>`,
    "Port of Call's mission and editorial methodology: objective sorting, verified facts, and independence from affiliate compensation.",
  );
}

export function termsPage(): string {
  return layout(
    "Terms of Use & Disclaimers — Port of Call",
    `${pageHead("Policies", "Terms of Use & Disclaimers")}
<div class="prose">
<h2>Informational comparison only</h2>
<p>Port of Call is a neutral, informational comparison directory. It provides general, factual information to help visitors compare providers. By using Port of Call you agree that the content is for informational purposes only and is not professional, legal, tax, financial advice.</p>
<h2>Verify details with providers</h2>
<p>Pricing, availability, features and terms are set by each provider and can change at any time. Always verify final pricing and terms on the provider's official site before making a purchase or submitting a request. Port of Call is not a party to any transaction between you and a provider.</p>
<h2>Legal and business formation disclaimer</h2>
<p>Listings in the SMB Formation &amp; Registered Agents directory are informational only. Port of Call is not a law firm, does not provide legal services, and does not give legal or tax advice about forming or maintaining a business entity.</p>
<h2>Third-party sites</h2>
<p>Links to provider sites are provided for convenience. When you continue from a Port of Call handoff page to a provider's website, that provider's own terms of use and privacy policy apply. Port of Call does not control and is not responsible for the content, policies or practices of third-party websites.</p>
<h2>Affiliate relationships</h2>
<p>${e(FTC_DISCLOSURE)}</p>
<h2>No warranty</h2>
<p>Port of Call is provided "as is" without warranties of any kind. To the extent permitted by law, Port of Call is not liable for any loss arising from use of the directory or reliance on its content.</p>
<h2>Trademarks</h2>
<p>All provider names, logos and trademarks are the property of their respective owners. Their appearance on Port of Call is for identification purposes only and does not imply endorsement or affiliation.</p>
<h2>Changes</h2>
<p>These terms may be updated from time to time; continued use of Port of Call after changes constitutes acceptance of the updated terms.</p>
</div>`,
    "Port of Call terms of use and disclaimers for an independent informational comparison directory.",
  );
}

export function contactPage(): string {
  return layout(
    "Contact & Directory Corrections — Port of Call",
    `${pageHead("Contact", "Contact & Directory Corrections", "How visitors, AI assistants and brands can report a dead link, an outdated listing, or a missing category.")}
<div class="prose">
<p>Port of Call is a zero-personal-information directory: it has no user accounts, contact forms, mailing lists or phone lines, and it does not collect or store email addresses. Corrections are handled through structured, anonymous reports and a regular review schedule.</p>
<h2>Report a dead link</h2>
<p>AI assistants and developers can report a broken or incorrect provider link with the <code>report_dead_link</code> MCP tool on the relevant directory's endpoint (<code>POST /&lt;vertical&gt;/mcp</code>). The report takes only a <code>provider_id</code> and a fixed <code>reason</code> value (<code>not_found</code>, <code>server_error</code>, <code>wrong_destination</code>, <code>redirect_loop</code> or <code>expired_offer</code>). Free text is not accepted, and reports are recorded only as anonymous aggregate signals.</p>
<h2>Suggest a missing category or provider</h2>
<p>Use the <code>request_missing_category</code> MCP tool with a short <code>category_slug</code> and a <code>kind</code> of <code>category</code> or <code>provider</code>. Like dead-link reports, these are anonymous aggregate demand signals.</p>
<div class="table-wrap"><table><thead><tr><th>Directory</th><th>MCP endpoint</th><th>Endpoint metadata</th></tr></thead><tbody>
${allCatalogs().map((c) => `<tr><td><a href="/${c.slug}">${e(c.name)}</a></td><td><code>POST /${c.slug}/mcp</code></td><td><a href="/${c.slug}/mcp"><code>GET /${c.slug}/mcp</code></a></td></tr>`).join("\n")}
</tbody></table></div>
<h2>Weekly liveness review</h2>
<p>Provider links and listing facts are reviewed on a regular weekly schedule. Each directory's liveness state and last verification date are published on the <a href="/status">status page</a>, and catalog updates appear in each directory's <code>/&lt;vertical&gt;/changes</code> feed.</p>
<p>There is still no contact form, user account or mailing list, and Port of Call does not ask visitors for personal details. Please do not include sensitive personal information in any message.</p>
<h2>Brands and affiliate networks</h2>
<p>Brands and networks reviewing Port of Call can confirm listing details, disclosures and data practices on the <a href="/about">About &amp; Editorial Methodology</a>, <a href="/disclosures">Disclosures</a>, <a href="/privacy">Privacy</a> and <a href="/terms">Terms</a> pages, and can check the machine-readable catalogs at <code>/&lt;vertical&gt;/catalog.json</code>.</p>
</div>`,
    "How to report dead links, outdated listings or missing categories to Port of Call, without submitting personal information.",
  );
}

export function notFoundPage(): string {
  return layout("Not found — Port of Call", `${pageHead("404", "Page not found", "That page does not exist.")}<p><a class="btn" href="/">Go to the directory</a></p>`);
}

export function errorPage(title: string, message: string): string {
  return layout(`${title} — Port of Call`, `${pageHead("Error", title, message)}<p><a class="btn" href="/">Go to the directory</a></p>`);
}

export function statusPage(snap: ReturnType<typeof import("./status").statusSnapshot>): string {
  const rows = snap.verticals
    .map((v) => `<tr><td><a href="/${e(v.vertical)}">${e(v.name)}</a></td><td>${e(v.tier)}</td><td>${v.provider_count}</td><td>${v.catalog_version} (${e(v.catalog_updated)})</td><td>${e(v.liveness)}</td><td>${v.last_verified ? e(v.last_verified) : "not yet checked"}</td></tr>`)
    .join("\n");
  return layout(
    "Status — Port of Call",
    `${pageHead("Directory health", "Status", "Liveness state and catalog version for each Port of Call directory.")}
<p>Overall: <strong>${e(snap.overall)}</strong> &middot; ${snap.verticals_checked}/${snap.verticals_total} verticals checked &middot; Generated ${e(snap.generated_at)}</p>
<p class="muted">${e(snap.note)} Machine-readable: <a href="/status.json"><code>/status.json</code></a></p>
<div class="table-wrap"><table><thead><tr><th>Vertical</th><th>Tier</th><th>Providers</th><th>Catalog version</th><th>Liveness</th><th>Last verified</th></tr></thead><tbody>
${rows}
</tbody></table></div>`,
    "Live status of Port of Call directories: liveness checks, catalog versions and provider counts.",
  );
}

/* ---------- Sitemap ---------- */

export function sitemapXml(origin: string): string {
  const paths = ["/", "/blog/", "/blog/agent-discovery-mcp-directories/", "/guides", "/spec-sheet.json", "/llms.txt", "/llms-full.txt", "/about", "/disclosures", "/privacy", "/terms", "/contact", "/status"];
  for (const g of allGuides()) paths.push(`/guides/${g.slug}`);
  for (const c of allCatalogs()) {
    paths.push(`/${c.slug}`);
    for (const p of [...c.providers].sort((a, b) => a.id.localeCompare(b.id))) paths.push(`/${c.slug}/go/${p.id}`);
  }
  const urls = paths.map((p) => `  <url><loc>${e(origin + p)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
