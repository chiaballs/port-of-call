/**
 * Workers Analytics Engine logging. Never records IPs, cookies, or any PII.
 * Schema: blob1=event, blob2=vertical, blob3=provider|tool, blob4=src, blob5=bot flag; double1=status.
 */
export interface AnalyticsEngineLike {
  writeDataPoint(p: { blobs?: (string | null)[]; doubles?: number[]; indexes?: string[] }): void;
}

export type EventKind = "mcp_call" | "mcp_info" | "vertical_view" | "index_view" | "handoff_view" | "click_out" | "changes_feed" | "rate_limited" | "signal_dead_link" | "signal_missing_category" | "status_view" | "scope_signal" | "guide_view";

const BOT_RE = /bot|crawl|spider|slurp|preview|fetch|curl|wget|python-requests|httpclient|scrapy|headless|monitor|uptime/i;

export function isLikelyBot(ua: string | null): boolean {
  if (!ua || ua.trim() === "") return true;
  return BOT_RE.test(ua);
}

export function logEvent(
  ae: AnalyticsEngineLike | undefined,
  e: { kind: EventKind; vertical?: string; subject?: string; src?: string; bot: boolean; status: number },
): void {
  if (!ae) return;
  try {
    ae.writeDataPoint({
      blobs: [e.kind, e.vertical ?? "", (e.subject ?? "").slice(0, 64), e.src ?? "", e.bot ? "bot" : "human_or_agent"],
      doubles: [e.status],
      indexes: [(e.vertical ?? "global").slice(0, 32)],
    });
  } catch {
    // Analytics must never break a request.
  }
}
