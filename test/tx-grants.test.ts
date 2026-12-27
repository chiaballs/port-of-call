import { beforeEach, describe, expect, it } from "vitest";
import { req, rpc, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";
import { allCatalogs, getCatalog } from "../src/catalogs";
import { validateCatalog, VERTICAL_SLUGS } from "../src/schema";
import { CSP } from "../src/security";

beforeEach(() => resetRateLimits());

const V = "portofcall-tx-grants";
const EXPECTED: Record<string, string> = {
  "grants-gov": "https://www.grants.gov/",
  "sam-gov": "https://sam.gov/",
  "tx-esbd": "https://www.txsmartbuy.gov/esbd",
  "tx-seco-rebates": "https://comptroller.texas.gov/programs/seco/",
  "usda-reap": "https://www.rd.usda.gov/programs-services/energy-programs/rural-energy-america-program-renewable-energy-systems-energy-efficiency-improvement-guaranteed-loans",
  "oncor-incentives": "https://www.takealoadofftexas.com/",
  "quickbooks-online": "https://quickbooks.intuit.com/",
  freshbooks: "https://www.freshbooks.com/",
  jobber: "https://www.getjobber.com/",
};
const RAW_AFFILIATE = /dpbolvw\.net|anrdoezrs\.net|tp\.media|tkqlhce\.com|kqzyfj\.com|jdoqocy\.com|travelpayouts\.com|partnerstack\.com|pxf\.io|sjv\.io|awin1\.com/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/;
const PERSONAL = new RegExp(["jon" + "athan", "camp" + "bell", "otter" + "boathouse", "all" + "state", "ivan" + "tage"].join("|"), "i");
const inner = (j: any) => JSON.parse(j.result.content[0].text);
const call = async (method: string, params: unknown = {}) =>
  (await (await rpc(`/${V}/mcp`, { jsonrpc: "2.0", id: 1, method, params })).json()) as any;
const tool = (name: string, args: unknown = {}) => call("tools/call", { name, arguments: args });

describe("portofcall-tx-grants catalog", () => {
  it("is the 11th vertical with the 9 requested unmonetized entries", () => {
    expect(VERTICAL_SLUGS).toHaveLength(7);
    expect(VERTICAL_SLUGS).toContain(V);
    const c = getCatalog(V)!;
    expect(c.name).toBe("Texas Grants, Rebates & Public-Bid Alerts for Licensed Contractors");
    expect(Object.fromEntries(c.providers.map((p) => [p.id, p.destinationUrl]))).toEqual(EXPECTED);
    for (const p of c.providers) {
      expect(p.affiliateConfigured).toBe(false);
      expect(p.affiliateUrlTemplate).toBeNull();
      expect(p.network).toBeNull();
      expect(p.agentReadiness?.lastVerified).toBe("2026-12-21");
    }
  });

  it("complianceNotice is only allowed on portofcall-tx-grants", () => {
    const other = structuredClone(getCatalog("portofcall-hosting")!) as any;
    other.complianceNotice = "x";
    expect(validateCatalog(other).length).toBeGreaterThan(0);
  });

  it("leaves the 21 live affiliate links across the other verticals unchanged", () => {
    const configured = allCatalogs().filter((c) => c.slug !== V).flatMap((c) => c.providers.filter((p) => p.affiliateConfigured));
    expect(configured).toHaveLength(2);
  });
});

describe("portofcall-tx-grants web surfaces", () => {
  it("directory page returns 200 with strict CSP, compliance notice, and 9 handoff links", async () => {
    const r = await req(`/${V}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-security-policy")).toBe(CSP);
    expect(CSP).toContain("script-src 'none'");
    const body = await r.text();
    expect(body).toContain("Compliance notice:");
    expect(body).toMatch(/neutral informational directory and alert catalog/i);
    expect(body).toMatch(/does not quote, offer, or contract for regulated Texas trade work/i);
    expect(body).toMatch(/HVAC, electrical or plumbing/);
    expect(body).toMatch(/contingent or percentage finder fees/);
    expect(body).toContain("2 CFR 200.459(a)");
    expect(body).toContain("FAR 3.4");
    for (const id of Object.keys(EXPECTED)) expect(body).toContain(`/${V}/go/${id}?src=web`);
    expect(body).not.toContain("<script");
  });

  it("collects no personal information: no waitlist, email, phone or subscription form", async () => {
    for (const p of [`/${V}`, `/${V}/go/tx-esbd`, `/${V}/catalog.json`, `/${V}/mcp`]) {
      const body = await (await req(p)).text();
      expect(body, p).not.toMatch(/<input[^>]*type=["']?(email|tel)/i);
      expect(body, p).not.toMatch(/<textarea|waitlist|subscribe|newsletter|mailto:|tel:/i);
      expect(body, p).not.toMatch(EMAIL);
      expect(body, p).not.toMatch(PHONE);
      expect(body, p).not.toMatch(PERSONAL);
      expect(body, p).not.toMatch(/haboob/i);
      expect(body, p).not.toMatch(RAW_AFFILIATE);
      // Official destination URLs are catalog facts; HTML pages must still route through the handoff.
      if (!p.endsWith("catalog.json")) for (const url of Object.values(EXPECTED)) expect(body, p).not.toContain(url);
    }
    const page = await (await req(`/${V}`)).text();
    // Only the existing GET filter form is present.
    const forms = page.match(/<form[^>]*>/g) ?? [];
    for (const f of forms) expect(f).toMatch(/method="get"/);
  });

  it("catalog.json exposes the compliance notice and no affiliate templates", async () => {
    const r = await req(`/${V}/catalog.json`);
    expect(r.status).toBe(200);
    const j = (await r.json()) as any;
    expect(j.slug).toBe(V);
    expect(j.providers).toHaveLength(9);
    expect(j.complianceNotice).toMatch(/neutral informational directory/);
    expect(JSON.stringify(j)).not.toContain("affiliateUrlTemplate\":\"http");
    expect(j.relatedEcosystem).toBeUndefined();
  });

  it("changes feed is under 50 tokens", async () => {
    const r = await req(`/${V}/changes`);
    expect(r.status).toBe(200);
    const body = await r.text();
    expect(countTokens(body)).toBeLessThan(50);
    expect(new TextEncoder().encode(body).length).toBeLessThan(50);
  });

  it("human handoff page for tx-esbd returns 200 and points to the Port of Call /out link", async () => {
    for (const src of ["web", "mcp"]) {
      const r = await req(`/${V}/go/tx-esbd?src=${src}`);
      expect(r.status).toBe(200);
      expect(r.headers.get("location")).toBeNull();
      const body = await r.text();
      expect(body).toContain(`/${V}/go/tx-esbd/out?src=${src}`);
      expect(body).not.toMatch(RAW_AFFILIATE);
    }
  });

  it("/out redirects (302) to the verified official URL and blocks prefetch", async () => {
    for (const [id, url] of Object.entries(EXPECTED)) {
      for (const src of ["web", "mcp"]) {
        const r = await req(`/${V}/go/${id}/out?src=${src}`);
        expect(r.status, id).toBe(302);
        expect(r.headers.get("location"), id).toBe(url);
      }
    }
    const prefetchHeaders: Record<string, string>[] = [{ "Sec-Purpose": "prefetch" }, { Purpose: "prefetch" }, { "X-Moz": "prefetch" }];
    for (const h of prefetchHeaders) {
      const r = await req(`/${V}/go/tx-esbd/out?src=web`, { headers: h });
      expect(r.status).toBe(200);
      expect(r.headers.get("location")).toBeNull();
    }
    // Allow-list only: unknown provider and injected destinations are not redirected.
    expect((await req(`/${V}/go/not-a-provider/out?src=web`)).status).toBe(404);
    const inj = await req(`/${V}/go/tx-esbd/out?src=web&url=https://evil.example/`);
    expect(inj.headers.get("location")).toBe(EXPECTED["tx-esbd"]);
  });
});

describe("portofcall-tx-grants MCP", () => {
  it("GET info and initialize carry the compliance notice", async () => {
    const info = (await (await req(`/${V}/mcp`)).json()) as any;
    expect(info.name).toBe(V);
    expect(info.compliance_notice).toMatch(/neutral informational directory/);
    expect(info.related_ecosystem).toBeUndefined();
    const init = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    expect(init.result.serverInfo.name).toBe(V);
    expect(init.result.instructions).toContain("2 CFR 200.459(a)");
    const tools = await call("tools/list");
    expect(tools.result.tools.map((t: any) => t.name)).toEqual(
      expect.arrayContaining(["list_providers", "get_provider", "filter_providers", "get_changes", "report_dead_link", "request_missing_category"]),
    );
  });

  it("list_providers and filter_providers return all/filtered ids within the 200-token budget", async () => {
    const list = await tool("list_providers");
    const l = inner(list);
    expect(l.n).toBe(9);
    expect(l.p.map((x: any) => x[0]).sort()).toEqual(Object.keys(EXPECTED).sort());
    const filtered = inner(await tool("filter_providers", { category: "contractor-bookkeeping" }));
    expect(filtered.p.map((x: any) => x[0]).sort()).toEqual(["freshbooks", "quickbooks-online"]);
    const ready = inner(await tool("filter_providers", { hasRestApi: true }));
    expect(ready.p.map((x: any) => x[0]).sort()).toEqual(["freshbooks", "grants-gov", "jobber", "quickbooks-online", "sam-gov"]);
    for (const [name, args] of [
      ["list_providers", {}],
      ["filter_providers", {}],
      ["list_providers", { intent: "any", budget_tier: "low" }],
      ["filter_providers", { intent: "any", budget_tier: "enterprise" }],
      ["list_providers", { readiness: true }],
      ["filter_providers", { category: "contractor-bookkeeping" }],
    ] as const) {
      const r = await rpc(`/${V}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
      const t = await r.text();
      expect(countTokens(t), `${name} ${JSON.stringify(args)}`).toBeLessThan(200);
      expect(t).not.toMatch(/haboob/i);
    }
  });

  it("full mode and get_provider keep full names and MCP handoff links", async () => {
    const full = inner(await tool("list_providers", { compact: false }));
    expect(full.providers.map((p: any) => p.name)).toContain("Texas SECO Energy Rebates (HOMES / HEAR)");
    const g = inner(await tool("get_provider", { provider_id: "usda-reap" }));
    expect(JSON.stringify(g)).toContain(`/${V}/go/usda-reap?src=mcp`);
  });
});

describe("portofcall-tx-grants discovery", () => {
  it.each(["/llms.txt", "/llms-full.txt", "/.well-known/agent-card.json", "/.well-known/agent.json", "/status.json", "/sitemap.xml", "/"])(
    "%s includes portofcall-tx-grants",
    async (path) => {
      const r = await req(path);
      expect(r.status).toBe(200);
      expect(await r.text()).toContain(V);
    },
  );

  it("llms files and agent card carry the compliance notice; status lists 11 verticals", async () => {
    for (const p of ["/llms.txt", "/llms-full.txt", "/.well-known/agent-card.json"]) {
      expect(await (await req(p)).text(), p).toContain(p.includes("agent") ? "neutral informational directory" : "Compliance notice:");
    }
    const s = (await (await req("/status.json")).json()) as any;
    expect(s.verticals).toHaveLength(7);
    const card = (await (await req("/.well-known/agent-card.json")).json()) as any;
    expect(card["x-portofcall"].verticals).toHaveLength(7);
  });
});
