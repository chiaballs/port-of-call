import { beforeEach, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { req, rpc, resetRateLimits } from "./helpers";
import { allCatalogs, getCatalog } from "../src/catalogs";
import { VERTICAL_SLUGS, PRUNED_VERTICAL_SLUGS } from "../src/schema";

beforeEach(() => resetRateLimits());

describe("Unlaunched related-project cards stay removed", () => {
  it("portofcall-ai-infra relatedEcosystem lists no unlaunched related project", () => {
    const ai = getCatalog("portofcall-ai-infra")!;
    expect((ai.relatedEcosystem ?? []).map((r) => r.id)).toEqual([]);
  });

  it("no served surface mentions the unlaunched project", async () => {
    const paths = ["/", "/portofcall-ai-infra", "/portofcall-ai-infra/catalog.json", "/llms.txt", "/llms-full.txt", "/.well-known/agent-card.json", "/sitemap.xml", "/spec-sheet.json", "/blog", "/blog/agent-discovery-mcp-directories"];
    for (const p of paths) {
      const body = await (await req(p)).text();
      expect(body, p).not.toMatch(/haboob/i);
    }
    for (const name of ["list_related_ecosystem", "list_providers"]) {
      const body = await (await rpc("/portofcall-ai-infra/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } })).text();
      expect(body, name).not.toMatch(/haboob/i);
    }
  });

  it("Templar spend-policy cross-link stays absent while that project is unlaunched", async () => {
    const body = await (await req("/portofcall-ai-infra")).text();
    expect(body).not.toMatch(/templar/i);
    expect(body).not.toContain("/portofcall-ai-infra/go/templar");
  });

  it("old unlaunched-project handoff paths return 404", async () => {
    for (const p of ["/portofcall-ai-infra/go/haboob", "/portofcall-ai-infra/go/haboob/out?src=web"]) {
      expect((await req(p)).status, p).toBe(404);
    }
  });
});

describe("Consumer verticals pruned from the active catalog", () => {
  it("active verticals are the 7 focused directories", () => {
    expect([...VERTICAL_SLUGS].sort()).toEqual(["portofcall-ai-infra", "portofcall-b2b-saas", "portofcall-devtools", "portofcall-hosting", "portofcall-llc-formation", "portofcall-scraping", "portofcall-tx-grants"]);
    expect(allCatalogs()).toHaveLength(7);
  });

  it.each([...PRUNED_VERTICAL_SLUGS])("%s routes return 404 and discovery surfaces omit it", async (v) => {
    for (const p of [`/${v}`, `/${v}/mcp`, `/${v}/catalog.json`, `/${v}/changes`]) expect((await req(p)).status, p).toBe(404);
    for (const p of ["/", "/llms.txt", "/llms-full.txt", "/.well-known/agent-card.json", "/sitemap.xml", "/spec-sheet.json", "/guides"]) {
      expect(await (await req(p)).text(), `${p} ${v}`).not.toContain(v);
    }
  });

  it("the /vpn alias is gone", async () => {
    expect((await req("/vpn")).status).toBe(404);
  });

  it("pruned guides return 404", async () => {
    for (const g of ["best-travel-esims-comparison", "nordvpn-vs-surfshark", "best-vpn-for-travel-and-remote-work", "japan-travel-esim-and-booking-guide"]) {
      expect((await req(`/guides/${g}`)).status, g).toBe(404);
    }
  });

  it("insurance is pruned and archived, and no served surface mentions insurance", async () => {
    expect(getCatalog("portofcall-insurance")).toBeUndefined();
    expect(PRUNED_VERTICAL_SLUGS as readonly string[]).toContain("portofcall-insurance");
    for (const p of ["/", "/llms.txt", "/llms-full.txt", "/.well-known/agent-card.json", "/sitemap.xml", "/spec-sheet.json", "/guides", "/about", "/disclosures", "/terms", "/privacy", "/status", "/status.json", "/blog/", "/blog/agent-discovery-mcp-directories/"]) {
      expect(await (await req(p)).text(), p).not.toMatch(/insurance/i);
    }
    for (const c of allCatalogs()) {
      for (const p of ["/" + c.slug, "/" + c.slug + "/catalog.json", "/" + c.slug + "/mcp", "/" + c.slug + "/changes"]) {
        expect(await (await req(p)).text(), p).not.toMatch(/insurance/i);
      }
    }
  });

  it("removed consumer guides and the NordPass listing are gone", async () => {
    for (const g of ["password-manager-and-passkey-buyer-guide", "website-firewall-and-malware-removal-guide"]) {
      expect((await req("/guides/" + g)).status, g).toBe(404);
    }
    expect((await req("/portofcall-devtools/go/nordpass")).status).toBe(404);
    for (const p of ["/", "/guides", "/llms.txt", "/portofcall-devtools", "/portofcall-devtools/catalog.json"]) {
      expect(await (await req(p)).text(), p).not.toMatch(/nordpass|password-manager|website-firewall/i);
    }
  });

  it("registry folder holds manifests only for active verticals", () => {
    const files = readdirSync("registry").filter((f) => f.endsWith(".server.json")).map((f) => f.replace(".server.json", "")).sort();
    expect(files).toEqual([...VERTICAL_SLUGS].sort());
    for (const f of readdirSync("registry")) expect(readFileSync("registry/" + f, "utf8")).not.toMatch(/haboob/i);
  });
});
