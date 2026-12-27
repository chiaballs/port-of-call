/**
 * Opt-in ATIF v2.0 trace writer.
 * - Only written when TRACING_ENABLED === "true", the caller sends `X-Port-of-Call-Trace-Consent: true`,
 *   and the vertical is Tier 1.
 * - Stored in a private R2 bucket (TRACE_BUCKET).
 * - Strict allow-list scrubber: any field not on the allow-list is dropped; allow-listed string values
 *   are pattern-redacted (email, phone, IP, tokens/secrets) and length-capped.
 * ATIF = Agent Trace Interchange Format; the field names below follow the v2.0 shape
 * (schema_version, session_id, steps[] with source/message/tool_calls). Verify against the
 * canonical ATIF v2.0 spec before enabling tracing in production.
 */

export const ATIF_VERSION = "ATIF-v2.0";
export const CONSENT_HEADER = "X-Port-of-Call-Trace-Consent";

export interface R2Like {
  put(key: string, value: string, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
}

/** Allow-listed top-level and step fields. Everything else is dropped. */
export const TRACE_ALLOWLIST = {
  top: ["schema_version", "session_id", "agent", "steps", "final_metrics"],
  agent: ["name", "version"],
  step: ["step_id", "timestamp", "source", "message", "tool_calls", "observation"],
  tool_call: ["tool_call_id", "function_name", "arguments"],
  observation: ["results"],
  observation_result: ["source_call_id", "content"],
  final_metrics: ["total_steps"],
  /** Keys permitted inside tool-call arguments (directory query params only). */
  arguments: ["provider_id", "state", "line_of_business", "naics", "interface_type", "category", "sort", "since_version", "query"],
} as const;

const REDACTIONS: [RegExp, string][] = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{1,}/gi, "[REDACTED_EMAIL]"],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[REDACTED_IP]"],
  [/\b(?:[A-F0-9]{1,4}:){2,7}[A-F0-9]{1,4}\b/gi, "[REDACTED_IP]"],
  [/(?:\+?\d[\s().-]?){9,15}\d/g, "[REDACTED_PHONE]"],
  [/\b(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "[REDACTED_TOKEN]"],
  [/\b(?:sk|pk|rk|api|key|token|secret|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{8,}\b/gi, "[REDACTED_TOKEN]"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, "[REDACTED_TOKEN]"],
  [/\b[A-Fa-f0-9]{32,}\b/g, "[REDACTED_TOKEN]"],
  [/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_ID]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[REDACTED_NUMBER]"],
];

export function redactString(s: string, max = 500): string {
  let out = s.slice(0, max);
  for (const [re, rep] of REDACTIONS) out = out.replace(re, rep);
  return out;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function pickStrings(o: Obj, keys: readonly string[]): Obj {
  const out: Obj = {};
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "string") out[k] = redactString(v, 200);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

function scrubArgs(v: unknown): Obj {
  if (!isObj(v)) return {};
  const out: Obj = {};
  for (const k of TRACE_ALLOWLIST.arguments) {
    const x = v[k];
    if (typeof x === "string") out[k] = redactString(x, 100);
    else if (typeof x === "number" && Number.isFinite(x)) out[k] = x;
  }
  return out;
}

function scrubStep(s: unknown, idx: number): Obj | undefined {
  if (!isObj(s)) return undefined;
  const out: Obj = { step_id: typeof s.step_id === "number" ? s.step_id : idx + 1 };
  if (typeof s.timestamp === "string" && /^[\dTZ:.+-]{10,35}$/.test(s.timestamp)) out.timestamp = s.timestamp;
  if (s.source === "user" || s.source === "agent" || s.source === "system") out.source = s.source;
  if (typeof s.message === "string") out.message = redactString(s.message);
  if (Array.isArray(s.tool_calls)) {
    out.tool_calls = s.tool_calls.slice(0, 20).filter(isObj).map((tc) => {
      const t: Obj = {};
      if (typeof tc.tool_call_id === "string") t.tool_call_id = redactString(tc.tool_call_id, 64);
      if (typeof tc.function_name === "string") t.function_name = redactString(tc.function_name, 64);
      t.arguments = scrubArgs(tc.arguments);
      return t;
    });
  }
  if (isObj(s.observation) && Array.isArray(s.observation.results)) {
    out.observation = {
      results: s.observation.results.slice(0, 20).filter(isObj).map((r) => {
        const o: Obj = {};
        if (typeof r.source_call_id === "string") o.source_call_id = redactString(r.source_call_id, 64);
        if (typeof r.content === "string") o.content = redactString(r.content);
        return o;
      }),
    };
  }
  return out;
}

/** Build a scrubbed ATIF v2.0 trace from untrusted input plus server-side context. */
export function scrubTrace(input: unknown, ctx: { sessionId: string; vertical: string; tool?: string; args?: unknown; timestamp: string }): Obj {
  const src = isObj(input) ? input : {};
  const trace: Obj = {
    schema_version: ATIF_VERSION,
    session_id: ctx.sessionId,
  };
  trace.agent = isObj(src.agent) ? { name: "portofcall", ...pickStrings(src.agent, ["version"]) } : { name: "portofcall" };
  const steps: Obj[] = [];
  if (Array.isArray(src.steps)) {
    src.steps.slice(0, 50).forEach((s, i) => {
      const st = scrubStep(s, i);
      if (st) steps.push(st);
    });
  }
  // Server-observed step: which directory tool was called (arguments allow-listed).
  steps.push({
    step_id: steps.length + 1,
    timestamp: ctx.timestamp,
    source: "agent",
    tool_calls: [{ tool_call_id: `srv-${steps.length + 1}`, function_name: ctx.tool ?? "unknown", arguments: { vertical: undefined, ...scrubArgs(ctx.args) } }],
  });
  // Remove the undefined placeholder.
  for (const st of steps) {
    const tcs = st.tool_calls as Obj[] | undefined;
    if (tcs) for (const tc of tcs) if (isObj(tc.arguments)) delete (tc.arguments as Obj).vertical;
  }
  trace.steps = steps;
  trace.extra = undefined;
  delete trace.extra;
  (trace as Obj).portofcall = { vertical: ctx.vertical };
  return trace;
}

export function hasTraceConsent(req: Request): boolean {
  return (req.headers.get(CONSENT_HEADER) ?? "").trim().toLowerCase() === "true";
}

export async function maybeWriteTrace(
  env: { TRACING_ENABLED?: string; TRACE_BUCKET?: R2Like },
  req: Request,
  tier: number,
  ctx: { vertical: string; tool?: string; args?: unknown; clientTrace?: unknown },
): Promise<boolean> {
  if (env.TRACING_ENABLED !== "true") return false;
  if (!hasTraceConsent(req)) return false;
  if (tier !== 1) return false;
  if (!env.TRACE_BUCKET) return false;
  const now = new Date();
  const sessionId = crypto.randomUUID(); // random, not derived from the client
  const trace = scrubTrace(ctx.clientTrace, { sessionId, vertical: ctx.vertical, tool: ctx.tool, args: ctx.args, timestamp: now.toISOString() });
  const key = `atif-v2/${ctx.vertical}/${now.toISOString().slice(0, 10)}/${sessionId}.json`;
  try {
    await env.TRACE_BUCKET.put(key, JSON.stringify(trace), { httpMetadata: { contentType: "application/json" } });
    return true;
  } catch {
    return false;
  }
}
