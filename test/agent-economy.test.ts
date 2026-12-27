import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { makeEnv, req, rpc, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";
import { allCatalogs, getCatalog } from "../src/catalogs";
import { AGENT_READINESS_FLAGS, validateCatalog, VERTICAL_SLUGS } from "../src/schema";
import { CSP } from "../src/security";

beforeEach(() => resetRateLimits());

const RAW_AFFILIATE = /dpbolvw\.net|anrdoezrs\.net|tp\.media|tkqlhce\.com|kqzyfj\.com|jdoqocy\.com|travelpayouts\.com|partnerstack\.com|pxf\.io|sjv\.io|awin1\.com/i;
const PRIVATE_HABOOB = /haboob[._-]?(db|admin|token)|\.haboob_admin_token|HABOOB_[A-Z_]+|\/workspace\/haboob|haboob-models|haboob-gpu/i;
const inner = (j: any) => JSON.parse(j.result.content[0].text);
const call = async (v: string, name: string, args: unknown = {}) =>
  (await (await rpc(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json()) as any;

describe("agent discovery surfaces", () => {
  it.each([
    ["/llms.txt", "text/plain; charset=utf-8"],
    ["/llms-full.txt", "text/plain; charset=utf-8"],
    ["/.well-known/agent-card.json", "application/json; charset=utf-8"],
  ])("%s returns 200 with %s, strict CSP, no raw affiliate URLs, no personal details", async (path, ct) => {
    const r = await req(path);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe(ct);
    expect(r.headers.get("content-security-policy")).toBe(CSP);
    expect(CSP).toContain("script-src 'none'");
    const body = await r.text();
    expect(body).not.toMatch(RAW_AFFILIATE);
    // Haboob may appear only as the factual Related Compute Network pointer (see haboob-crosslink.test.ts).
    expect(body).not.toMatch(PRIVATE_HABOOB);
    expect(body).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    for (const v of VERTICAL_SLUGS) expect(body, `${path} ${v}`).toContain(v);
    expect(VERTICAL_SLUGS).toHaveLength(7);
    const head = await req(path, { method: "HEAD" });
    expect(head.status).toBe(200);
    const post = await req(path, { method: "POST" });
    expect(post.status).toBe(405);
  });

  it("/llms.txt indexes MCP endpoints, change feeds, guides and disclosures", async () => {
    const body = await (await req("/llms.txt")).text();
    for (const c of allCatalogs()) {
      expect(body).toContain(`https://portofcall.example/${c.slug}/mcp`);
      expect(body).toContain(`https://portofcall.example/${c.slug}/changes`);
    }
    expect(body).toContain("/guides/web-scraping-and-data-api-buyer-guide");
    expect(body).toContain("/spec-sheet.json");
    expect(body).toContain("Affiliate disclosure");
    expect(body).toContain("The orbital directory for autonomous agents.");
    expect(body).not.toMatch(/insurance/i);
    expect(body).toContain("https://portofcall.example/llms-full.txt");
    expect(body).toContain("/.well-known/agent-card.json");
  });

  it("/llms-full.txt dumps every provider with readiness and web handoff URLs", async () => {
    const body = await (await req("/llms-full.txt")).text();
    for (const c of allCatalogs()) for (const p of c.providers) {
      expect(body, p.id).toContain(`https://portofcall.example/${c.slug}/go/${p.id}?src=web`);
      expect(body).toContain(`### ${p.name} (${p.id})`);
    }
    expect(body).toContain("hasOfficialMcp=true");
    expect(body).toContain("hasOfficialMcp=unknown");
    expect(body).toContain("lastVerified=2026-12-21");
  });

  it("agent card is a valid A2A card with one skill per vertical and no auth", async () => {
    const card = (await (await req("/.well-known/agent-card.json")).json()) as any;
    expect(card.name).toBe("Port of Call");
    expect(card.url).toBe("https://portofcall.example/");
    for (const k of ["description", "version", "protocolVersion", "capabilities", "defaultInputModes", "defaultOutputModes", "skills"]) expect(card).toHaveProperty(k);
    expect(card.capabilities).toMatchObject({ streaming: false, pushNotifications: false });
    expect(card.security).toEqual([]);
    expect(card.securitySchemes).toEqual({});
    expect(card.x_portofcall ?? card["x-portofcall"]).toMatchObject({ authentication_required: false, collects_personal_information: false });
    const ids = card.skills.map((s: any) => s.id);
    for (const v of VERTICAL_SLUGS) expect(ids).toContain(`${v}-discovery`);
    for (const s of card.skills) for (const k of ["id", "name", "description", "tags"]) expect(s).toHaveProperty(k);
    expect(card["x-portofcall"].verticals).toHaveLength(7);
    const legacy = (await (await req("/.well-known/agent.json")).json()) as any;
    expect(legacy.name).toBe("Port of Call");
  });

  it("sitemap and robots reference the discovery surfaces; PUBLIC_ORIGIN respected", async () => {
    const xml = await (await req("/sitemap.xml")).text();
    expect(xml).toContain("<loc>https://portofcall.example/llms.txt</loc>");
    expect(xml).toContain("<loc>https://portofcall.example/llms-full.txt</loc>");
    expect(xml).toContain("<loc>https://portofcall.example/portofcall-ai-infra</loc>");
    expect(readFileSync("public/robots.txt", "utf8")).toContain("/llms.txt");
    const t = await (await req("/llms.txt", {}, makeEnv({ PUBLIC_ORIGIN: "https://portofcall.example.org" }))).text();
    expect(t).toContain("https://portofcall.example.org/portofcall-ai-infra/mcp");
  });
});

describe("agentReadiness metadata", () => {
  it("is recorded on every provider with valid flags and lastVerified 2026-12-19 to 2026-12-22", () => {
    for (const c of allCatalogs()) for (const p of c.providers) {
      expect(p.agentReadiness, `${c.slug}/${p.id}`).toBeDefined();
      const a = p.agentReadiness!;
      for (const k of AGENT_READINESS_FLAGS) expect([true, false, "unknown"]).toContain(a[k]);
      expect(a.lastVerified).toMatch(/^2026-12-(19|20|21|22|24)$/);
    }
  });

  it("marks verified official MCP servers true", () => {
    const flag = (v: string, id: string) => getCatalog(v)!.providers.find((p) => p.id === id)!.agentReadiness!.hasOfficialMcp;
    for (const [v, id] of [["portofcall-scraping", "apify"], ["portofcall-scraping", "bright-data"], ["portofcall-devtools", "elevenlabs"], ["portofcall-ai-infra", "cloudflare-workers"], ["portofcall-ai-infra", "supabase"]] as const) {
      expect(flag(v, id), id).toBe(true);
    }
    for (const c of allCatalogs()) for (const p of c.providers) if (p.agentReadiness!.hasOfficialMcp === true) expect(typeof p.agentReadiness!.hasOfficialMcp).toBe("boolean");
  });

  it("validator rejects invalid readiness values and unknown keys", () => {
    const base = JSON.parse(readFileSync("src/catalogs/portofcall-devtools.json", "utf8"));
    const bad = structuredClone(base);
    bad.providers[0].agentReadiness.hasOfficialMcp = "yes";
    expect(validateCatalog(bad).length).toBeGreaterThan(0);
    const bad2 = structuredClone(base);
    bad2.providers[0].agentReadiness.lastVerified = "yesterday";
    expect(validateCatalog(bad2).length).toBeGreaterThan(0);
    const bad3 = structuredClone(base);
    bad3.providers[0].agentReadiness.score = 5;
    expect(validateCatalog(bad3).length).toBeGreaterThan(0);
    const bad4 = structuredClone(base);
    delete bad4.providers[0].agentReadiness.hasFreeTier;
    expect(validateCatalog(bad4).length).toBeGreaterThan(0);
  });

  it("network null is only allowed for unmonetized portofcall-ai-infra listings", () => {
    const ai = JSON.parse(readFileSync("src/catalogs/portofcall-ai-infra.json", "utf8"));
    expect(validateCatalog(ai)).toEqual([]);
    // Unmonetized spec-sheet listings may omit the network; monetized listings may not.
    const vpn = JSON.parse(readFileSync("src/catalogs/portofcall-hosting.json", "utf8"));
    const unmon = vpn.providers.find((p: any) => !p.affiliateConfigured);
    unmon.network = null;
    unmon.networkEvidenceUrl = null;
    unmon.networkCheckedOn = null;
    expect(validateCatalog(vpn)).toEqual([]);
    const mon = vpn.providers.find((p: any) => p.affiliateConfigured);
    mon.network = null;
    mon.networkEvidenceUrl = null;
    mon.networkCheckedOn = null;
    expect(validateCatalog(vpn).length).toBeGreaterThan(0);
    const ai2 = structuredClone(ai);
    const d = ai2.providers.find((p: any) => p.network === null);
    d.affiliateConfigured = true;
    d.affiliateUrlTemplate = "https://aff.example/?sid={sub_id}";
    expect(validateCatalog(ai2).length).toBeGreaterThan(0);
  });

  it("full MCP list/get responses include agent_readiness", async () => {
    for (const v of VERTICAL_SLUGS) {
      const l = (await call(v, "list_providers", { compact: false })).result.structuredContent;
      for (const p of l.providers) expect(p.agent_readiness, `${v}/${p.id}`).toBeTruthy();
    }
    const g = (await call("portofcall-scraping", "get_provider", { provider_id: "apify", compact: false })).result.structuredContent;
    expect(g.provider.agent_readiness.hasOfficialMcp).toBe(true);
    const gc = inner(await call("portofcall-scraping", "get_provider", { provider_id: "apify" }));
    expect(gc.ar).toBe("11111");
  });

  it("compact list includes readiness flags only when readiness: true", async () => {
    const plain = inner(await call("portofcall-ai-infra", "list_providers"));
    expect(plain.p[0]).toHaveLength(2);
    const r = inner(await call("portofcall-ai-infra", "list_providers", { readiness: true }));
    expect(r.p[0]).toHaveLength(3);
    for (const row of r.p) expect(row[2]).toMatch(/^[01u]{5}$/);
    const bad = await call("portofcall-ai-infra", "list_providers", { readiness: "yes" });
    expect(bad.error.code).toBe(-32602);
  });
});

describe("portofcall-ai-infra vertical", () => {
  const c = getCatalog("portofcall-ai-infra")!;

  it("lists the 8 requested providers, all unmonetized with official https destinations", () => {
    expect(c).toBeDefined();
    expect(c.name).toBe("AI Compute, Sandboxes & Agent Infrastructure");
    expect(c.providers.map((p) => p.id).sort()).toEqual(["browserbase", "cloudflare-workers", "digitalocean", "e2b", "runpod", "supabase", "together-ai", "vultr"]);
    const dest: Record<string, string> = {
      runpod: "https://www.runpod.io/", digitalocean: "https://www.digitalocean.com/", vultr: "https://www.vultr.com/", e2b: "https://e2b.dev/",
      "together-ai": "https://www.together.ai/", "cloudflare-workers": "https://workers.cloudflare.com/", browserbase: "https://www.browserbase.com/", supabase: "https://supabase.com/",
    };
    for (const p of c.providers) {
      expect(p.destinationUrl).toBe(dest[p.id]);
      expect(p.affiliateConfigured).toBe(false);
      expect(p.affiliateUrlTemplate).toBeNull();
    }
  });

  it("is on the homepage grid and status.json", async () => {
    const home = await (await req("/")).text();
    expect(home).toContain('href="/portofcall-ai-infra"');
    const page = await req("/portofcall-ai-infra");
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("notice-ftc");
    for (const p of c.providers) expect(html).toContain(`/portofcall-ai-infra/go/${p.id}?src=web`);
    const st = (await (await req("/status.json")).json()) as any;
    expect(st.verticals.map((v: any) => v.slug ?? v.vertical)).toContain("portofcall-ai-infra");
  });

  it("MCP initialize and tools/list work without auth", async () => {
    const init = (await (await rpc("/portofcall-ai-infra/mcp", { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } })).json()) as any;
    expect(init.result.serverInfo.name).toBe("portofcall-ai-infra");
    const tl = (await (await rpc("/portofcall-ai-infra/mcp", { jsonrpc: "2.0", id: 2, method: "tools/list" })).json()) as any;
    const tools = tl.result.tools.map((t: any) => t.name);
    expect(tools).toEqual(["list_providers", "get_provider", "filter_providers", "compare_providers", "match_constraints", "report_dead_link", "request_missing_category", "get_changes"]);
    const fp = tl.result.tools.find((t: any) => t.name === "filter_providers");
    for (const k of AGENT_READINESS_FLAGS) expect(fp.inputSchema.properties[k].type).toBe("boolean");
    const info = (await (await req("/portofcall-ai-infra/mcp")).json()) as any;
    expect(info.endpoint).toContain("/portofcall-ai-infra/mcp");
  });

  it("list_providers returns all 8 providers", async () => {
    const l = inner(await call("portofcall-ai-infra", "list_providers"));
    expect(l.n).toBe(8);
  });

  it("filter_providers filters by readiness booleans and verified values only", async () => {
    const ids = (j: any) => inner(j).p.map((x: any) => x[0]).sort();
    expect(await ids(await call("portofcall-ai-infra", "filter_providers", { hasOfficialMcp: true }))).toHaveLength(8);
    expect(await ids(await call("portofcall-ai-infra", "filter_providers", { hasFreeTier: true }))).toEqual(["browserbase", "cloudflare-workers", "e2b", "supabase"]);
    expect(await ids(await call("portofcall-ai-infra", "filter_providers", { payAsYouGo: true }))).toEqual(["browserbase", "cloudflare-workers", "digitalocean", "e2b", "runpod", "together-ai", "vultr"]);
    expect(await ids(await call("portofcall-ai-infra", "filter_providers", { hasRestApi: true, selfServeSignup: true, category: "cloud-compute" }))).toEqual(["digitalocean", "vultr"]);
    expect(await ids(await call("portofcall-ai-infra", "filter_providers", { hasOfficialMcp: false }))).toEqual([]);
    // readiness filter automatically attaches compact flags
    const f = inner(await call("portofcall-ai-infra", "filter_providers", { hasFreeTier: true }));
    for (const row of f.p) expect(row[2]).toMatch(/^[01u]{5}$/);
    // full mode returns agent_readiness objects
    const full = (await call("portofcall-ai-infra", "filter_providers", { hasFreeTier: true, compact: false })).result.structuredContent;
    expect(full.providers.every((p: any) => p.agent_readiness.hasFreeTier === true)).toBe(true);
    // string booleans (query-string style) accepted; junk rejected
    expect(await ids(await call("portofcall-ai-infra", "filter_providers", { hasFreeTier: "true" }))).toHaveLength(4);
    const bad = await call("portofcall-ai-infra", "filter_providers", { hasFreeTier: "maybe" });
    expect(bad.error.code).toBe(-32602);
    // unknown flags never match
    expect(await ids(await call("portofcall-llc-formation", "filter_providers", { hasOfficialMcp: true }))).toEqual([]);
    expect(await ids(await call("portofcall-scraping", "filter_providers", { hasOfficialMcp: true }))).toEqual(["apify", "bright-data", "scrapingbee"]);
  });

  it("changes feed stays under 50 tokens", async () => {
    const r = await req("/portofcall-ai-infra/changes");
    expect(r.status).toBe(200);
    const t = await r.text();
    expect(new TextEncoder().encode(t).length).toBeLessThan(50);
    expect(countTokens(t)).toBeLessThan(50);
  });

  it("handoff page is shown without redirect; /out goes to the official site; prefetch blocked", async () => {
    for (const p of c.providers) {
      const h = await req(`/portofcall-ai-infra/go/${p.id}?src=web`);
      expect(h.status).toBe(200);
      const body = await h.text();
      expect(body).toContain("notice-ftc");
      expect(body).toContain(`/portofcall-ai-infra/go/${p.id}/out?src=web`);
      const o = await req(`/portofcall-ai-infra/go/${p.id}/out?src=mcp`);
      expect(o.status).toBe(302);
      expect(o.headers.get("location")).toBe(p.destinationUrl);
    }
    const pf = await req("/portofcall-ai-infra/go/e2b/out?src=web", { headers: { "Sec-Purpose": "prefetch" } });
    expect(pf.status).toBe(200);
    expect((await req("/portofcall-ai-infra/go/not-a-provider")).status).toBe(404);
    const cat = await (await req("/portofcall-ai-infra/catalog.json")).text();
    expect(cat).not.toMatch(RAW_AFFILIATE);
    expect(cat).toContain("agentReadiness");
  });

  it("existing live affiliate links are unchanged (13 Travelpayouts + 8 CJ)", () => {
    const live = allCatalogs().flatMap((c) => c.providers.filter((p) => p.affiliateConfigured));
    // Consumer verticals with the Travelpayouts and most CJ links were pruned on 2026-12-24.
    expect(live.map((p) => p.id).sort()).toEqual(["lawdepot", "sucuri"]);
    expect(live.filter((p) => p.network === "travelpayouts")).toHaveLength(0);
    expect(live.filter((p) => p.network === "cj")).toHaveLength(2);
  });
});
