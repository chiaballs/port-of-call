import { beforeEach, describe, expect, it } from "vitest";
import { rpc, resetRateLimits, makeEnv } from "./helpers";
import { VERTICAL_SLUGS } from "../src/schema";
import { countTokens } from "./tokens";

beforeEach(() => resetRateLimits());

const NON_INSURANCE = VERTICAL_SLUGS.filter(() => true);

async function call(path: string, body: unknown, env = makeEnv()) {
  const r = await rpc(path, body, {}, env);
  return { status: r.status, text: await r.clone().text(), json: (await r.json()) as any, env };
}
const listPrompts = (v: string) => call(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "prompts/list" });
const getPrompt = (v: string, args?: unknown, name = "scope_intent_and_budget") =>
  call(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "prompts/get", params: args === undefined ? { name } : { name, arguments: args } });
const tool = (v: string, name: string, args: unknown, env = makeEnv()) =>
  call(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, env);

describe("intent/budget prompts on the 7 non-insurance verticals", () => {
  it("covers exactly 7 non-insurance verticals", () => {
    expect(NON_INSURANCE).toHaveLength(7);
  });

  it.each([...NON_INSURANCE])("%s advertises prompts and lists scope_intent_and_budget", async (v) => {
    const init = await call(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    expect(init.json.result.capabilities.prompts).toEqual({});
    const l = await listPrompts(v);
    expect(l.status).toBe(200);
    expect(l.json.result.prompts.map((p: any) => p.name)).toEqual(["scope_intent_and_budget", "verify_agent_readiness"]);
    expect(l.json.result.prompts[0].arguments.map((a: any) => a.name)).toEqual(["intent", "budget_tier"]);
  });

  it.each([...NON_INSURANCE])("%s prompts/get returns zero-PII guidance", async (v) => {
    const g = await getPrompt(v);
    expect(g.status).toBe(200);
    const text = g.json.result.messages[0].content.text as string;
    expect(text).toContain("budget_tier");
    expect(text).toContain("free, low, mid, enterprise, any");
    expect(text).toMatch(/personal data/);
    const withArgs = await getPrompt(v, { intent: "any", budget_tier: "low" });
    expect(withArgs.json.result.messages[0].content.text).toContain("Known budget tier: low.");
    for (const bad of [{ intent: "jane.doe@example.com" }, { intent: "John Smith" }, { budget_tier: "555-123-4567" }, { budget_tier: "cheap" }, { email: "x@y.z" }]) {
      const b = await getPrompt(v, bad);
      expect(b.json.error?.code, JSON.stringify(bad)).toBe(-32602);
    }
  });

  it.each([...NON_INSURANCE])("%s list_providers/filter_providers accept valid intent and budget_tier", async (v) => {
    const tools = await call(`/${v}/mcp`, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    for (const name of ["list_providers", "filter_providers"]) {
      const schema = tools.json.result.tools.find((t: any) => t.name === name).inputSchema;
      expect(schema.properties.intent.enum).toContain("any");
      expect(schema.properties.budget_tier.enum).toEqual(["free", "low", "mid", "enterprise", "any"]);
      const intent = schema.properties.intent.enum[0];
      for (const budget_tier of ["free", "low", "mid", "enterprise", "any"]) {
        const env = makeEnv();
        const r = await tool(v, name, { intent, budget_tier }, env);
        expect(r.json.error, `${v} ${name} ${budget_tier}`).toBeUndefined();
        const payload = JSON.parse(r.json.result.content[0].text);
        expect(payload.scope).toEqual({ intent, budget_tier, applied: "signal_only" });
        const base = JSON.parse((await tool(v, name, {})).json.result.content[0].text);
        expect(payload.p).toEqual(base.p); // scope never filters or reorders
        expect(countTokens(r.text), `${v} ${name}`).toBeLessThan(200);
        const pts = env.points.filter((p: any) => p.blobs[0] === "scope_signal") as any[];
        expect(pts).toHaveLength(1);
        expect(pts[0].blobs[2]).toBe(`${intent}|${budget_tier}`);
      }
    }
  });

  it.each([...NON_INSURANCE])("%s rejects PII-like or invalid intent/budget inputs", async (v) => {
    for (const name of ["list_providers", "filter_providers"]) {
      for (const args of [
        { intent: "jane.doe@example.com" },
        { intent: "John Smith" },
        { intent: "call me at 555-123-4567" },
        { intent: "5551234567" },
        { intent: "insurance" },
        { intent: 5 },
        { budget_tier: "under $50" },
        { budget_tier: "FREE" },
        { budget_tier: ["low"] },
      ]) {
        const env = makeEnv();
        const r = await tool(v, name, args, env);
        expect(r.json.error?.code, `${v} ${name} ${JSON.stringify(args)}`).toBe(-32602);
        expect(env.points.filter((p: any) => p.blobs[0] === "scope_signal")).toHaveLength(0);
      }
    }
  });
});


describe("compact responses stay under 200 tokens with scope inputs", () => {
  it.each([...VERTICAL_SLUGS])("%s", async (v) => {
    for (const name of ["list_providers", "filter_providers"]) {
      const args = { intent: "any", budget_tier: "enterprise" };
      const r = await tool(v, name, args);
      expect(r.status).toBe(200);
      expect(countTokens(r.text), `${v} ${name}`).toBeLessThan(200);
    }
  });
});
