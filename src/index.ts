/**
 * Port of Call Worker entrypoint.
 * Routes:
 *   GET  /                                   directory index
 *   GET  /disclosures, /privacy, /about, /terms, /contact   policy & trust pages
 *   GET  /sitemap.xml                        XML sitemap
 *   GET  /blog, /blog/<post>                 Port of Call Blog pages
 *   GET  /<vertical>                         vertical directory (objective filters/sorting)
 *   GET  /<vertical>/changes                 compact diff feed (<50 tokens)
 *   GET  /<vertical>/catalog.json            static JSON catalog (no affiliate templates)
 *   GET  /<vertical>/mcp                     MCP endpoint info
 *   POST /<vertical>/mcp                     JSON-RPC 2.0 Streamable HTTP MCP
 *   GET  /<vertical>/go/<provider>           human handoff page (no redirect)
 *   GET  /<vertical>/go/<provider>/out       allowlist-only 302 after explicit human click
 *
 * Security invariants: no outbound fetch() of external URLs, no user-supplied redirect targets,
 * no PII stored.
 */
import { allCatalogs, getCatalog, getProvider } from "./catalogs";
import emailCapture from "./email/index.js";
import type { Catalog, Provider } from "./schema";
import { applySpecFilters, parseSpecFilters, specRow, specSheet, SPEC_FILTER_KEYS } from "./spec";
import { applyFilters } from "./directory";
import { withSecurityHeaders } from "./security";
import { checkRateLimit, hashKey, LIMITS } from "./ratelimit";
import { isLikelyBot, logEvent, type AnalyticsEngineLike, type EventKind } from "./analytics";
import { maybeWriteTrace, type R2Like } from "./trace";
import { handleRpc, MAX_RPC_BODY_BYTES, type ToolCallInfo, MCP_PROTOCOL_VERSIONS, SERVER_VERSION, type JsonRpcResponse } from "./mcp";
import { changesFeed, MAX_CHANGES_BYTES, parseSince } from "./changes";
import { hasTraceConsent } from "./trace";
import { createSubscription, deleteSubscription, MAX_WEBHOOK_BODY_BYTES, validateWebhookUrl, type R2WebhooksLike } from "./webhooks";
import { parseSrc, resolveTarget } from "./redirect";
import { ecosystemFacts, ecosystemLinkable, getRelatedEcosystem, relatedEcosystem } from "./ecosystem";
import { validateFilters } from "./directory";
import { ecosystemHandoffPage, aboutPage, contactPage, disclosuresPage, errorPage, guideArticlePage, guidesIndexPage, handoffPage, indexPage, notFoundPage, privacyPage, sitemapXml, statusPage, termsPage, verticalPage } from "./pages";
import { getGuide } from "./guides";
import { statusSnapshot } from "./status";
import { isHttpsUrl } from "./schema";
import { agentCard, llmsFullTxt, llmsTxt } from "./discovery";

export interface Env {
  ASSETS?: { fetch(req: Request): Promise<Response> };
  DB?: unknown;
  ANALYTICS?: AnalyticsEngineLike;
  TRACE_BUCKET?: R2Like;
  WEBHOOK_BUCKET?: R2WebhooksLike;
  TRACING_ENABLED?: string;
  PUBLIC_ORIGIN?: string;
}

const VERTICAL_RE = /^[a-z0-9-]{1,64}$/;
const PROVIDER_RE = /^[a-z0-9-]{1,64}$/;
const GUIDE_SLUG_RE = /^[a-z0-9-]{1,96}$/;
// Local-draft blog posts and screenshots (allowlist; anything else under /blog is 404).
const BLOG_SLUGS = new Set(["agent-discovery-mcp-directories"]);
const BLOG_IMAGES = new Set(["portofcall-directories.png", "portofcall-hosting-directory.png", "portofcall-agent-endpoints.png"]);

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
function html(body: string, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
const notFound = () => html(notFoundPage(), 404);
const methodNotAllowed = (allow: string) => json({ error: "method_not_allowed" }, 405, { Allow: allow });

function originOf(req: Request, env: Env): string {
  if (env.PUBLIC_ORIGIN && /^https:\/\/[a-z0-9.-]+$/i.test(env.PUBLIC_ORIGIN)) return env.PUBLIC_ORIGIN;
  return new URL(req.url).origin;
}

function publicCatalog(c: Catalog) {
  const { insuranceDirectory: _ins, ...pub } = c;
  return {
    ...pub,
    providers: c.providers.map(({ affiliateUrlTemplate: _t, destinationUrl, networkEvidenceUrl: _ne, ...rest }) => ({
      ...rest,
      official_site_host: new URL(destinationUrl).hostname,
      spec: specSheet(c, rest as unknown as Provider),
    })),
  };
}

/**
 * Opt-in tracing perks apply only when a trace can actually be written in exchange:
 * consent header + Tier 1 vertical + tracing enabled + R2 bound.
 */
export function perkEligible(req: Request, env: Env, c: Catalog): boolean {
  return hasTraceConsent(req) && c.tier === 1 && env.TRACING_ENABLED === "true" && !!env.TRACE_BUCKET;
}
export const PERK_MULTIPLIER = { tier1: 10, other: 5 } as const;

const rlHeaders = new WeakMap<Request, Record<string, string>>();

async function handleMcpPost(req: Request, env: Env, c: Catalog, bot: boolean, log: (k: EventKind, s: number, subject?: string) => void): Promise<Response> {
  const ct = (req.headers.get("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (ct !== "application/json") return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Content-Type must be application/json" } }, 415);
  const accept = req.headers.get("Accept");
  if (accept && !accept.includes("application/json") && !accept.includes("text/event-stream") && !accept.includes("*/*")) {
    return json({ error: "not_acceptable" }, 406);
  }
  const len = Number(req.headers.get("Content-Length") ?? "0");
  if (len > MAX_RPC_BODY_BYTES) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }, 413);
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_RPC_BODY_BYTES) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }, 413);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const origin = originOf(req, env);
  const infos: ToolCallInfo[] = [];
  let body: JsonRpcResponse | JsonRpcResponse[] | undefined;
  if (Array.isArray(parsed)) {
    if (parsed.length === 0 || parsed.length > 10) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid batch" } }, 400);
    const out: JsonRpcResponse[] = [];
    for (const m of parsed) {
      const info = {};
      const r = handleRpc(c, m, origin, info, { perks: perkEligible(req, env, c) });
      infos.push(info);
      if (r) out.push(r);
    }
    body = out.length ? out : undefined;
  } else {
    const info = {};
    body = handleRpc(c, parsed, origin, info, { perks: perkEligible(req, env, c) });
    infos.push(info);
  }

  for (const i of infos) {
    if (i.signal && !i.isError) {
      logEvent(env.ANALYTICS, { kind: i.signal.kind === "dead_link" ? "signal_dead_link" : "signal_missing_category", vertical: c.slug, subject: `${i.signal.subject}:${i.signal.detail}`, src: "mcp", bot, status: 200 });
    }
  }
  for (const i of infos) {
    // Anonymous aggregate scope bucket only: validated allow-listed intent slug and budget tier.
    if (i.scope && !i.isError) {
      logEvent(env.ANALYTICS, { kind: "scope_signal", vertical: c.slug, subject: `${i.scope.intent}|${i.scope.budget_tier}`, src: i.scope.tool, bot, status: 200 });
    }
  }
  const toolInfo = infos.find((i) => i.tool);
  if (!bot) log("mcp_call", body ? 200 : 202, toolInfo?.tool ?? methodOf(parsed));
  if (toolInfo) {
    await maybeWriteTrace(env, req, c.tier, { vertical: c.slug, tool: toolInfo.tool, args: toolInfo.args, clientTrace: toolInfo.clientTrace });
  }
  if (!body) return new Response(null, { status: 202 });
  return json(body, 200, { "MCP-Protocol-Version": MCP_PROTOCOL_VERSIONS[0]! });
}

function methodOf(parsed: unknown): string {
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && typeof (parsed as Record<string, unknown>).method === "string") {
    return String((parsed as Record<string, unknown>).method).slice(0, 40);
  }
  return "batch";
}

function webhookBucket(env: Env): R2WebhooksLike | undefined {
  return env.WEBHOOK_BUCKET ?? (env.TRACE_BUCKET as unknown as R2WebhooksLike | undefined);
}

async function handleWebhooks(req: Request, env: Env, c: Catalog, id: string | undefined, method: string): Promise<Response> {
  const bucket = webhookBucket(env);
  if (id === undefined && method === "POST") {
    const ct = (req.headers.get("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (ct !== "application/json") return json({ error: "content_type_must_be_application_json" }, 415);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_WEBHOOK_BODY_BYTES) return json({ error: "request_too_large" }, 413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: "invalid_json" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) return json({ error: "body must be an object" }, 400);
    const b = body as Record<string, unknown>;
    for (const k of Object.keys(b)) if (k !== "url" && k !== "since_version") return json({ error: `unknown field "${k.slice(0, 40)}"` }, 400);
    const v = validateWebhookUrl(b.url);
    if (!v.ok) return json({ error: "invalid_webhook_url", detail: v.error }, 400);
    let sinceVersion = c.version;
    if (b.since_version !== undefined) {
      if (!Number.isInteger(b.since_version) || (b.since_version as number) < 0) return json({ error: "since_version must be a non-negative integer" }, 400);
      sinceVersion = b.since_version as number;
    }
    if (!bucket || typeof bucket.put !== "function") return json({ error: "webhook_storage_unavailable" }, 503);
    const { id: sid, secret } = await createSubscription(bucket, c.slug, v.url, sinceVersion);
    return json({
      id: sid,
      vertical: c.slug,
      secret,
      note: "Store the secret: it is shown once and is required to delete this subscription. Port of Call does not contact the URL during subscription. Deliveries, when enabled, are signed with HMAC-SHA256.",
    }, 201);
  }
  if (id !== undefined && method === "DELETE") {
    const secret = req.headers.get("X-Port-of-Call-Webhook-Secret") ?? "";
    if (!secret) return json({ error: "missing_secret" }, 401);
    if (!bucket || typeof bucket.get !== "function") return json({ error: "webhook_storage_unavailable" }, 503);
    const r = await deleteSubscription(bucket, c.slug, id, secret);
    if (r === "deleted") return new Response(null, { status: 204 });
    return json({ error: r }, r === "forbidden" ? 403 : 404);
  }
  return methodNotAllowed(id === undefined ? "POST" : "DELETE");
}


const OUT_RE = /^\/[a-z0-9-]{1,64}\/go\/[a-z0-9-]{1,64}\/out$/;
const MCP_GET_RE = /^\/([a-z0-9-]{1,64})\/mcp$/;
const CHANGES_RE = /^\/([a-z0-9-]{1,64})\/changes$/;

async function fetchAsset(env: Env, path: string, method: string): Promise<Response | null> {
  if (!env.ASSETS) return null;
  const res = await env.ASSETS.fetch(new Request("https://assets.local" + path, { method }));
  if (res.status === 404) return null;
  return res;
}

function isBlogPath(path: string): boolean {
  return path === "/blog" || path.startsWith("/blog/");
}

/** Allowlisted blog asset for a normalized path, or null when the blog path is not public. */
function blogAssetPath(path: string): string | null {
  if (path === "/blog") return "/blog/";
  const seg = path.split("/").slice(1);
  if (seg[0] !== "blog") return null;
  if (seg.length === 2 && seg[1] && BLOG_SLUGS.has(seg[1])) return "/blog/" + seg[1] + "/";
  if (seg.length === 3 && seg[1] === "img" && BLOG_IMAGES.has(seg[2] ?? "")) return "/blog/img/" + seg[2];
  return null;
}

/**
 * True when a path still contains a dot segment or an encoded separator/dot.
 * URL parsing removes raw and percent-encoded "." / ".." segments before the
 * Worker sees them, so a traversal such as /blog/img/../index.html arrives as
 * /blog/index.html. Encoded slashes are not decoded by the URL parser and are
 * rejected here. The blog allowlist rejects the normalized index.html aliases.
 */
function hasUnsafePathSegment(path: string): boolean {
  const lowered = path.toLowerCase();
  if (lowered.includes("%2e") || lowered.includes("%2f") || lowered.includes("%5c") || path.includes("\\")) return true;
  return path.split("/").some((seg) => seg === "." || seg === "..");
}

function isDynamicQuery(path: string, url: URL): boolean {
  if ([...url.searchParams.keys()].length === 0) return false;
  if (path === "/" && url.searchParams.has("q")) return true;
  if (path === "/guides" && url.searchParams.has("vertical")) return true;
  if (path === "/spec-sheet.json") return true;
  const seg = path.split("/").filter(Boolean);
  const first = seg[0];
  if (seg.length === 1 && first !== undefined && first.startsWith("portofcall-")) return true;
  if (seg.length === 2 && seg[1] === "changes" && url.searchParams.has("since")) return true;
  return false;
}

async function decorateGeneratedHtml(res: Response, env: Env): Promise<Response> {
  const type = res.headers.get("Content-Type") || "";
  if (!type.includes("text/html")) return res;
  let body = await res.text();
  body = body.replace(/<meta name="robots" content="noindex,nofollow">/g, '<meta name="robots" content="index,follow">');
  body = body.replace(/<div class="staged-draft-ribbon"[\s\S]*?<\/div>/g, "");
  body = body.replace(/<div class="draft-ribbon"[\s\S]*?<\/div>/g, "");
  if (!body.includes("legal-footer.css")) {
    body = body.replace("</head>", '<link rel="stylesheet" href="/video-spots.css"><link rel="stylesheet" href="/legal-footer.css"></head>');
  }
  const home = await fetchAsset(env, "/index.html", "GET");
  if (home && !body.includes("legal-footer:start")) {
    const homeHtml = await home.text();
    const start = homeHtml.indexOf("<!-- legal-footer:start -->");
    const end = homeHtml.indexOf("<!-- legal-footer:end -->");
    if (start >= 0 && end > start) {
      const footer = homeHtml.slice(start, end + "<!-- legal-footer:end -->".length);
      body = body.replace(/<footer class="site-footer">[\s\S]*?<\/footer>/, footer);
    }
  }
  const headers = new Headers(res.headers);
  headers.delete("Content-Length");
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
}

async function serveStaticFirst(req: Request, env: Env): Promise<Response | null> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = req.method.toUpperCase();
  if (path === "/api/subscribe" || path === "/api/unsubscribe" || path.startsWith("/downloads/") || path === "/health") {
    return emailCapture.fetch(req, env as never);
  }
  if (method !== "GET" && method !== "HEAD") return null;
  if (hasUnsafePathSegment(path)) return html(notFoundPage(), 404);
  // Do not let the static-asset shortcut serve blog files outside the allowlist.
  // /blog/img/../index.html is normalized to /blog/index.html before routing.
  if (isBlogPath(path) && blogAssetPath(path) === null) return html(notFoundPage(), 404);
  if (OUT_RE.test(path)) return null;
  if (isDynamicQuery(path, url)) return null;
  const mcp = path.match(MCP_GET_RE);
  if (mcp) return fetchAsset(env, "/" + mcp[1] + "/mcp.json", method);
  const changes = path.match(CHANGES_RE);
  if (changes) return fetchAsset(env, "/" + changes[1] + "/changes.json", method);
  const candidates: string[] = [];
  if (path === "/") candidates.push("/index.html");
  else {
    candidates.push(path);
    candidates.push(path + "/index.html");
    if (!path.endsWith(".html")) candidates.push(path + ".html");
  }
  for (const c of candidates) {
    const hit = await fetchAsset(env, c, method);
    if (hit) return hit;
  }
  return null;
}

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (hasUnsafePathSegment(path)) return notFound();
  const bot = isLikelyBot(req.headers.get("User-Agent"));
  const method = req.method.toUpperCase();

  if (path === "/styles.css" || path === "/robots.txt" || path === "/favicon.svg" || path === "/portofcall-orbit.svg" || path === "/blog.css" || path === "/portofcall-nameplate.svg" || path === "/portofcall-nameplate-mobile.svg") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return notFound();
  }

  const seg = path.split("/").slice(1);

  // Global (per-client) limit, then per-vertical limit.
  const clientKey = hashKey(req.headers.get("CF-Connecting-IP") ?? "local");
  const g = checkRateLimit(`g:${clientKey}`, LIMITS.global);

  let vertical: Catalog | undefined;
  if (seg[0] && VERTICAL_RE.test(seg[0])) vertical = getCatalog(seg[0]);

  const log = (kind: EventKind, status: number, subject?: string, src?: string) =>
    logEvent(env.ANALYTICS, { kind, vertical: vertical?.slug, subject, src, bot, status });

  if (!g.allowed) {
    log("rate_limited", 429);
    return json({ error: "rate_limited", retry_after_seconds: g.retryAfter }, 429, { "Retry-After": String(g.retryAfter) });
  }

  if (path === "/") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    if (!bot) log("index_view", 200);
    // Optional homepage search (?q=). Plain text match only; never reflected unescaped.
    const q = url.searchParams.get("q");
    if (q !== null && (q.length > 80 || /[\u0000-\u001f\u007f]/.test(q))) return html(errorPage("Invalid search", "Search terms must be 80 characters or fewer."), 400);
    return html(indexPage(q ?? undefined));
  }
  if (path === "/status" || path === "/status.json") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const snap = statusSnapshot();
    logEvent(env.ANALYTICS, { kind: "status_view", bot, status: 200 });
    const wantsJson = path === "/status.json" || ((req.headers.get("Accept") ?? "").includes("application/json") && !(req.headers.get("Accept") ?? "").includes("text/html"));
    return wantsJson ? json(snap) : html(statusPage(snap));
  }
  if (path === "/disclosures" || path === "/privacy") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    return html(path === "/disclosures" ? disclosuresPage() : privacyPage());
  }
  if (path === "/about" || path === "/terms" || path === "/contact") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    return html(path === "/about" ? aboutPage() : path === "/terms" ? termsPage() : contactPage());
  }
  if (path === "/guides") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const vParam = url.searchParams.get("vertical");
    if (vParam !== null && vParam !== "" && !VERTICAL_RE.test(vParam)) {
      return html(errorPage("Invalid filter", "Directory filter must be a valid slug."), 400);
    }
    if (!bot) logEvent(env.ANALYTICS, { kind: "guide_view", vertical: vParam || undefined, subject: "index", bot, status: 200 });
    if (!vParam && env.ASSETS) {
      const staticRes = await env.ASSETS.fetch(new Request(new URL("/guides/", req.url), { method }));
      if (staticRes.ok) return staticRes;
    }
    return html(guidesIndexPage(originOf(req, env), vParam || undefined));
  }
  if (seg[0] === "guides") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const slug = seg[1];
    if (seg.length !== 2 || !slug || !GUIDE_SLUG_RE.test(slug)) return notFound();
    const guide = getGuide(slug);
    if (!guide) return notFound();
    if (!bot) logEvent(env.ANALYTICS, { kind: "guide_view", vertical: guide.vertical, subject: guide.slug, bot, status: 200 });
    if (env.ASSETS) {
      const staticRes = await env.ASSETS.fetch(new Request(new URL(`/guides/${guide.slug}/`, req.url), { method }));
      if (staticRes.ok) return staticRes;
    }
    return html(guideArticlePage(originOf(req, env), guide));
  }
  // Port of Call Blog, served from prebuilt static pages like /guides.
  if (path === "/blog" || seg[0] === "blog") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const assetPath = blogAssetPath(path);
    if (!assetPath || !env.ASSETS) return notFound();
    const staticRes = await env.ASSETS.fetch(new Request(new URL(assetPath, req.url), { method }));
    if (!staticRes.ok) return notFound();
    return new Response(staticRes.body, { status: 200, headers: staticRes.headers });
  }
  if (path === "/llms.txt" || path === "/llms-full.txt") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const body = path === "/llms.txt" ? llmsTxt(originOf(req, env)) : llmsFullTxt(originOf(req, env));
    return new Response(body, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
  }
  if (path === "/.well-known/agent-card.json" || path === "/.well-known/agent.json") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    return new Response(JSON.stringify(agentCard(originOf(req, env)), null, 2), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
  }
  // Cross-vertical spec sheet for agents: structured specs + clean human handoff URLs. Read-only, no outbound fetching.
  if (path === "/spec-sheet.json") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const q: Record<string, string> = {};
    for (const [k, v] of url.searchParams) q[k] = v;
    const vertical = q.vertical;
    delete q.vertical;
    if (vertical !== undefined && vertical !== "" && !getCatalog(vertical)) return json({ error: "unknown_vertical", verticals: allCatalogs().map((c) => c.slug) }, 400);
    const vf = validateFilters(q, true);
    if (!vf.ok) return json({ error: "invalid_filter", message: vf.error, filters: ["vertical", "category", "query", ...SPEC_FILTER_KEYS] }, 400);
    const cats = allCatalogs().filter((c) => !vertical || c.slug === vertical);
    const rows: unknown[] = [];
    const notes = new Set<string>();
    for (const c of cats) {
      const base = applyFilters(c, { category: vf.filters.category, query: vf.filters.query });
      const sp = applySpecFilters(c, base.providers, vf.filters);
      for (const n of [...base.notes, ...sp.notes]) notes.add(n);
      for (const pr of sp.providers) rows.push(specRow(c, pr, originOf(req, env)));
    }
    return json({
      name: "Port of Call spec sheet",
      description: "Queryable spec sheet of tools for AI agents and their builders. Prices are included only when verified on the provider's official pricing page; null means not verified, quote-only, or not priced in USD. Flags are null when not verified.",
      filters: { vertical: vertical || null, ...vf.filters },
      count: rows.length,
      providers: rows,
      notes: [...notes],
      handoff_notice: "Present human_handoff_url to the user to open in their own browser. Do not prefetch, open, or follow it automatically.",
    }, 200, { "Cache-Control": "public, max-age=300" });
  }

  if (path === "/sitemap.xml") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    return new Response(sitemapXml(originOf(req, env)), { status: 200, headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
  }

  if (!vertical) return notFound();
  const c = vertical;

  const perk = perkEligible(req, env, c);
  const base = c.tier === 1 ? LIMITS.tier1 : LIMITS.other;
  const limit = perk ? base * (c.tier === 1 ? PERK_MULTIPLIER.tier1 : PERK_MULTIPLIER.other) : base;
  const rl = checkRateLimit(`v:${c.slug}:${clientKey}${perk ? ":perk" : ""}`, limit);
  const rlh = { "X-RateLimit-Limit": String(rl.limit), "X-RateLimit-Remaining": String(rl.remaining), "X-RateLimit-Tier": perk ? "trace-consent" : "standard" };
  rlHeaders.set(req, rlh);
  if (!rl.allowed) {
    log("rate_limited", 429);
    return json({ error: "rate_limited", vertical: c.slug, limit: rl.limit, retry_after_seconds: rl.retryAfter }, 429, {
      "Retry-After": String(rl.retryAfter),
      "RateLimit-Limit": String(rl.limit),
      "RateLimit-Remaining": "0",
      ...rlh,
    });
  }

  // /<vertical>
  if (seg.length === 1) {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const q: Record<string, string> = {};
    for (const [k, v] of url.searchParams) q[k] = v;
    const vf = validateFilters(q, c.insuranceDirectory);
    if (!bot) log("vertical_view", vf.ok ? 200 : 400);
    if (!vf.ok) return html(errorPage("Invalid filter", vf.error), 400);
    return html(verticalPage(c, vf.filters));
  }

  const sub = seg[1];

  if (sub === "changes" && seg.length === 2) {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const since = parseSince(url.searchParams.get("since"));
    if (!since) return json({ error: "invalid_since", hint: "since must be a catalog version integer or an ISO-8601 date/datetime" }, 400);
    const feed = changesFeed(c, since);
    if (feed.bytes > MAX_CHANGES_BYTES) return json({ error: "feed_too_large" }, 500);
    log("changes_feed", 200);
    return new Response(feed.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" } });
  }

  if (sub === "catalog.json" && seg.length === 2) {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET, HEAD");
    return json(publicCatalog(c), 200, { "Cache-Control": "public, max-age=300" });
  }

  if (sub === "mcp" && seg.length === 2) {
    if (method === "GET") {
      log("mcp_info", 200);
      return json({
        name: c.slug,
        title: `Port of Call ${c.name}`,
        version: SERVER_VERSION,
        transport: "streamable-http",
        protocolVersions: MCP_PROTOCOL_VERSIONS,
        endpoint: `${originOf(req, env)}/${c.slug}/mcp`,
        methods: ["POST"],
        tools: [...(relatedEcosystem(c).length ? ["list_related_ecosystem"] : []), "list_providers", "get_provider", "filter_providers", "compare_providers", "get_changes", "report_dead_link", "request_missing_category"],
        liveness: c.liveness,
        last_verified: c.lastVerified,
        changes: `${originOf(req, env)}/${c.slug}/changes`,
        handoff: "Tool results include human_handoff_url (/{vertical}/go/{provider}?src=mcp). Present it to the human; do not prefetch or follow it.",
        tier: c.tier,
        ...(c.complianceNotice ? { compliance_notice: c.complianceNotice } : {}),
        ...(relatedEcosystem(c).length ? { related_ecosystem: ecosystemFacts(c), related_ecosystem_tool: "list_related_ecosystem" } : {}),
      });
    }
    if (method === "POST") return handleMcpPost(req, env, c, bot, log);
    if (method === "DELETE") return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
    return methodNotAllowed("GET, POST");
  }

  if (sub === "webhooks" && (seg.length === 2 || seg.length === 3)) {
    return handleWebhooks(req, env, c, seg[2], method);
  }

  if (sub === "go" && seg.length >= 3 && seg.length <= 4) {
    const pid = seg[2]!;
    if (!PROVIDER_RE.test(pid)) return notFound();
    const p = getProvider(c, pid);
    if (!p) {
      // Related-ecosystem cross-link: only a live entry with a verified https URL gets a handoff page.
      const rel = getRelatedEcosystem(c, pid);
      if (!rel || !ecosystemLinkable(rel)) return notFound();
      if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET");
      const rsrc = parseSrc(url.searchParams.get("src"));
      if (seg.length === 3) return html(ecosystemHandoffPage(c, rel, rsrc), 200, { "X-Robots-Tag": "noindex, nofollow" });
      if (seg[3] !== "out") return notFound();
      const purpose = `${req.headers.get("Sec-Purpose") ?? ""} ${req.headers.get("Purpose") ?? ""} ${req.headers.get("X-Moz") ?? ""}`.toLowerCase();
      if (purpose.includes("prefetch") || purpose.includes("prerender")) return html(ecosystemHandoffPage(c, rel, rsrc), 200, { "X-Robots-Tag": "noindex, nofollow" });
      // Destination comes ONLY from the static catalog entry (never from the request).
      const dest = rel.publicDiscoveryUrl;
      if (!isHttpsUrl(dest)) return notFound();
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "strict-origin-when-cross-origin" },
      });
    }
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed("GET");
    const src = parseSrc(url.searchParams.get("src"));

    if (seg.length === 3) {
      // Handoff page only. Never redirects.
      if (!bot) log("handoff_view", 200, p.id, src);
      return html(handoffPage(c, p, src), 200, { "X-Robots-Tag": "noindex, nofollow" });
    }

    if (seg[3] === "out") {
      // Browsers/agents signalling prefetch are not redirected.
      const purpose = `${req.headers.get("Sec-Purpose") ?? ""} ${req.headers.get("Purpose") ?? ""} ${req.headers.get("X-Moz") ?? ""}`.toLowerCase();
      if (purpose.includes("prefetch") || purpose.includes("prerender")) return html(handoffPage(c, p, src), 200, { "X-Robots-Tag": "noindex, nofollow" });
      // Destination resolved ONLY from the static catalog by (vertical, provider). Query params other than src are ignored.
      const target = resolveTarget(c, p.id, src);
      if (!target) return notFound();
      if (!bot) log("click_out", 302, p.id, src);
      return new Response(null, {
        status: 302,
        headers: { Location: target.url, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "strict-origin-when-cross-origin" },
      });
    }
    return notFound();
  }

  return notFound();
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    let res: Response;
    try {
      const stat = await serveStaticFirst(req, env);
      if (stat) {
        res = stat;
      } else {
        res = await route(req, env);
        const url = new URL(req.url);
        if (isDynamicQuery(url.pathname.replace(/\/+$/, "") || "/", url)) {
          res = await decorateGeneratedHtml(res, env);
        }
      }
    } catch {
      res = json({ error: "internal_error" }, 500);
    }
    const h = rlHeaders.get(req);
    return withSecurityHeaders(res, h);
  },
} satisfies ExportedHandler<Env>;

export { allCatalogs };
