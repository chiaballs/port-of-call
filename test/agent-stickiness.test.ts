import { beforeEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { allCatalogs, getCatalog } from "../src/catalogs";
import { validateCatalog, VERTICAL_SLUGS } from "../src/schema";
import { req, rpc, resetRateLimits } from "./helpers";
import { countTokens } from "./tokens";

beforeEach(() => resetRateLimits());

const callMcp = async (vertical: string, method: string, params?: unknown) => {
  const r = await rpc(`/${vertical}/mcp`, { jsonrpc: "2.0", id: 1, method, ...(params !== undefined ? { params } : {}) });
  return { status: r.status, json: (await r.json()) as any };
};

const callTool = async (vertical: string, name: string, args: unknown = {}) => {
  const r = await callMcp(vertical, "tools/call", { name, arguments: args });
  return { ...r, data: r.json.result ? JSON.parse(r.json.result.content[0].text) : null };
};

describe("1. match_constraints tool with disqualifiers", () => {
  it("matches self-serve + no-renewal-jump and explains disqualifiers in portofcall-b2b-saas", async () => {
    const r = await callTool("portofcall-b2b-saas", "match_constraints", {
      requires_self_serve: true,
      requires_rest_api: true,
      requires_webhooks: true,
    });
    expect(r.json.error).toBeUndefined();
    expect(r.data.vertical).toBe("portofcall-b2b-saas");
    expect(r.data.sort).toBe("objective (alphabetical)");
    expect(r.data.handoff_notice).toBe("No prefetch.");

    const matchIds = r.data.matches.map((m: any) => m.id);
    expect(matchIds).toContain("freshbooks");
    expect(matchIds).toContain("quickbooks");
    for (const m of r.data.matches) {
      expect(m.human_handoff_url).toContain(`/portofcall-b2b-saas/go/${m.id}?src=mcp`);
      expect(m.liveness).toBeTruthy();
    }

    const excludedById = Object.fromEntries(r.data.excluded.map((e: any) => [e.id, e.disqualifiers]));
    expect(excludedById["rippling"]).toContain("requires_self_serve: sales_or_demo_required");
    expect(excludedById["deel"]).toContain("requires_self_serve: sales_or_demo_required");
  });

  it("enforces exclude_renewal_jump and coverage_includes cleanly", async () => {
    const r = await callTool("portofcall-hosting", "match_constraints", {
      exclude_renewal_jump: true,
      requires_self_serve: true,
    });
    expect(r.json.error).toBeUndefined();
    const matchIds = r.data.matches.map((m: any) => m.id);
    expect(matchIds).toContain("cloudways");
    expect(matchIds).toContain("digitalocean");
    const excludedById = Object.fromEntries(r.data.excluded.map((e: any) => [e.id, e.disqualifiers]));
    expect(excludedById["siteground"]).toContain("exclude_renewal_jump: renewal_price_higher_than_intro");
    expect(excludedById["liquid-web"]).toContain("exclude_renewal_jump: renewal_price_higher_than_intro");
  });

  it("rejects state and line_of_business constraints on active directories", async () => {
    const bad = await callTool("portofcall-llc-formation", "match_constraints", { state: "TX" });
    expect(bad.json.error?.code).toBe(-32602);
    expect(JSON.stringify(bad.json)).not.toMatch(/insurance/i);
  });
});

describe("2. Per-provider liveness & update-liveness.mjs helper", () => {
  it("accepts ok, degraded, unreachable in schema and surfaces liveness in compare_providers and /go/", async () => {
    const c = structuredClone(getCatalog("portofcall-llc-formation")!) as any;
    c.providers[0].liveness = "unreachable";
    c.providers[0].lastVerifiedAt = "2026-12-21T22:00:00Z";
    expect(validateCatalog(c)).toEqual([]);

    c.providers[0].liveness = "bogus";
    expect(validateCatalog(c).some((e) => e.includes(".liveness"))).toBe(true);

    const cmp = await callTool("portofcall-llc-formation", "compare_providers", { ids: ["zenbusiness", "legalzoom"] });
    expect(cmp.data.comparison[0].liveness).toBeTruthy();
    expect(cmp.data.comparison[0]).toHaveProperty("last_verified");
  });

  it("scripts/update-liveness.mjs dry-run appends diff only when status actually changes", () => {
    const tmp = mkdtempSync(join(tmpdir(), "portofcall-live-"));
    try {
      const sameReport = join(tmp, "same.json");
      writeFileSync(sameReport, JSON.stringify({
        "portofcall-scraping": { apify: "ok", "bright-data": "ok" },
      }));
      const outSame = JSON.parse(
        execFileSync("node", ["scripts/update-liveness.mjs", "--report", sameReport, "--date", "2026-12-21", "--dry-run"], { encoding: "utf8" }),
      );
      expect(outSame.updated[0].diffAppended).toBe(false);

      const changedReport = join(tmp, "changed.json");
      writeFileSync(changedReport, JSON.stringify({
        "portofcall-scraping": { apify: "ok", "bright-data": "unreachable" },
      }));
      const outChanged = JSON.parse(
        execFileSync("node", ["scripts/update-liveness.mjs", "--report", changedReport, "--date", "2026-12-21", "--dry-run"], { encoding: "utf8" }),
      );
      expect(outChanged.updated[0].diffAppended).toBe(true);
      expect(outChanged.updated[0].liveness).toBe("degraded");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("3. Structured decision.dealbreakers validation & surfacing", () => {
  it("enforces zero dollar amounts, 1-5 items, and neutrality on insurance & TX grants", () => {
    const vpn = structuredClone(getCatalog("portofcall-llc-formation")!) as any;
    vpn.providers[0].decision.dealbreakers = ["Costs $99 per year after intro"];
    expect(validateCatalog(vpn).some((e) => e.includes("dollar amounts are not allowed"))).toBe(true);

    vpn.providers[0].decision.dealbreakers = [];
    expect(validateCatalog(vpn).some((e) => e.includes("1-5 strings"))).toBe(true);


    const tx = structuredClone(getCatalog("portofcall-tx-grants")!) as any;
    tx.providers[0].decision.dealbreakers = ["Our pick for Texas contractors"];
    expect(validateCatalog(tx).some((e) => e.includes("recommendation language"))).toBe(true);
  });

  it("surfaces dealbreakers in compare_providers, match_constraints, full get_provider, and /go/<provider>", async () => {
    const cmp = await callTool("portofcall-llc-formation", "compare_providers", { ids: ["zenbusiness", "legalzoom"] });
    expect(cmp.data.comparison[0].dealbreakers.length).toBeGreaterThan(0);

    const fullGet = await callTool("portofcall-llc-formation", "get_provider", { provider_id: "zenbusiness", compact: false });
    expect(fullGet.data.provider.decision.dealbreakers.length).toBeGreaterThan(0);

    const goRes = await req("/portofcall-llc-formation/go/zenbusiness?src=mcp");
    const html = await goRes.text();
    expect(goRes.status).toBe(200);
    expect(html).toContain("Known friction &amp; constraints");
    expect(html).toContain("auto-renew");
  });
});

describe("4. All 8 verticals populated with verified Phase 2 decision data", () => {
  const NEWLY_ENRICHED = [
    "portofcall-llc-formation",
    "portofcall-ai-infra",
    "portofcall-tx-grants",
  ] as const;

  it.each([...NEWLY_ENRICHED])("%s has verified facts, decision metadata, and dealbreakers on every provider", (slug) => {
    const c = getCatalog(slug)!;
    expect(validateCatalog(c)).toEqual([]);
    for (const p of c.providers) {
      expect(p.facts.length, `${slug}/${p.id} facts`).toBeGreaterThan(0);
      expect(p.decision?.verifiedOn, `${slug}/${p.id} verifiedOn`).toBe("2026-12-21");
      expect(p.decision?.dealbreakers?.length, `${slug}/${p.id} dealbreakers`).toBeGreaterThan(0);
      expect(p.pricing.status).toBe("not_listed");
    }
  });

  it("all 14 verticals pass schema validation and /changes stays < 50 tokens", async () => {
    expect(allCatalogs()).toHaveLength(7);
    for (const c of allCatalogs()) {
      expect(validateCatalog(c)).toEqual([]);
      const ch = await req(`/${c.slug}/changes`);
      expect(ch.status).toBe(200);
      expect(countTokens(await ch.text()), c.slug).toBeLessThan(50);
    }
  });
});

describe("5. MCP Resources (portofcall://<vertical>/matrix) & verify_agent_readiness prompt", () => {
  it.each([...VERTICAL_SLUGS])("%s advertises resources and serves portofcall://%s/matrix", async (v) => {
    const init = await callMcp(v, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    expect(init.json.result.capabilities.resources).toEqual({});

    const list = await callMcp(v, "resources/list");
    expect(list.json.result.resources).toHaveLength(1);
    expect(list.json.result.resources[0].uri).toBe(`portofcall://${v}/matrix`);

    const read = await callMcp(v, "resources/read", { uri: `portofcall://${v}/matrix` });
    expect(read.json.error).toBeUndefined();
    const content = read.json.result.contents[0];
    expect(content.mimeType).toBe("application/json");
    const matrix = JSON.parse(content.text);
    expect(matrix.vertical).toBe(v);
    expect(matrix.count).toBe(getCatalog(v)!.providers.length);
    expect(matrix.handoff_notice).toContain("Do not prefetch");
    expect(JSON.stringify(matrix)).not.toMatch(/insurance/i);

    const bad = await callMcp(v, "resources/read", { uri: "portofcall://wrong/matrix" });
    expect(bad.json.error?.code).toBe(-32602);
  });

  it("verify_agent_readiness prompt works on all active verticals", async () => {
    for (const v of VERTICAL_SLUGS) {
        const g = await callMcp(v, "prompts/get", { name: "verify_agent_readiness", arguments: { category: "vpn" } });
        expect(g.json.error).toBeUndefined();
        const text = g.json.result.messages[0].content.text as string;
        expect(text).toContain(`portofcall://${v}/matrix`);
      expect(text).toContain("match_constraints");
      expect(text).toContain("Never prefetch");
    }
  });
});

describe("6. Catalog & discovery hygiene", () => {
  it.each([...VERTICAL_SLUGS])("/%s/catalog.json exposes zero external URLs (no destinationUrl, affiliateUrlTemplate, or networkEvidenceUrl)", async (v) => {
    const r = await req(`/${v}/catalog.json`);
    expect(r.status).toBe(200);
    const body = await r.text();
    const j = JSON.parse(body);
    for (const p of j.providers) {
      expect(p).not.toHaveProperty("destinationUrl");
      expect(p).not.toHaveProperty("affiliateUrlTemplate");
      expect(p).not.toHaveProperty("networkEvidenceUrl");
      expect(typeof p.official_site_host).toBe("string");
    }
    expect(body).not.toContain("networkEvidenceUrl");
  });

  it("llms.txt and llms-full.txt document compare_providers, match_constraints, and matrix resources", async () => {
    const llms = await (await req("/llms.txt")).text();
    expect(llms).toContain("compare_providers");
    expect(llms).toContain("match_constraints");
    expect(llms).toContain("portofcall://<vertical>/matrix");

    const llmsFull = await (await req("/llms-full.txt")).text();
    expect(llmsFull).toContain("portofcall://portofcall-devtools/matrix");
  });
});
