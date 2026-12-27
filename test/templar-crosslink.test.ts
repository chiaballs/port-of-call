import { beforeEach, describe, expect, it } from "vitest";
import { req, rpc, resetRateLimits } from "./helpers";
import { getCatalog } from "../src/catalogs";

beforeEach(() => resetRateLimits());

// Dec 26, 2026: Templar links were intentionally removed from Port of Call so this
// directory is not blocked on an unlaunched related project. These checks lock that policy.
describe("Unlaunched related-project cross-links stay removed", () => {
  it("portofcall-ai-infra has no relatedEcosystem entry and does not list Templar as a provider", () => {
    const ai = getCatalog("portofcall-ai-infra")!;
    expect(ai.relatedEcosystem ?? []).toEqual([]);
    expect(ai.providers.map((p) => p.id)).not.toContain("templar");
  });

  it("list_related_ecosystem is not offered while no related ecosystem is listed", async () => {
    const list = await rpc("/portofcall-ai-infra/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
    const lj = (await list.json()) as any;
    expect(lj.result.tools.map((t: any) => t.name)).not.toContain("list_related_ecosystem");
    const call = await rpc("/portofcall-ai-infra/mcp", { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_related_ecosystem", arguments: {} } });
    const cj = (await call.json()) as any;
    expect(cj.error || cj.result?.isError).toBeTruthy();
  });

  it("Templar handoff paths return 404", async () => {
    for (const p of ["/portofcall-ai-infra/go/templar?src=web", "/portofcall-ai-infra/go/templar/out?src=web"]) {
      expect((await req(p)).status, p).toBe(404);
    }
  });

  it("HTML directory page does not link to Templar", async () => {
    const html = await (await req("/portofcall-ai-infra")).text();
    expect(html).not.toContain("<h3>Templar</h3>");
    expect(html).not.toMatch(/templar/i);
    expect(html).not.toContain("/portofcall-ai-infra/go/templar");
  });
});
