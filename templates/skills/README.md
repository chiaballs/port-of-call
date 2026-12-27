# Port of Call starter skills

Open-source agent skill templates pre-wired to Port of Call's authless, zero-cost vertical MCP endpoints.
Replace `https://<portofcall-host>` with the deployed Port of Call origin once the site is live.

- `llc-startup-launch/` — SMB formation + banking-adjacent ops tooling lookup.
- `scraping-hosting-compare/` — compare web scraping APIs and hosting providers.

## Rules every skill follows

1. Port of Call MCP endpoints need no authentication. Responses are compact by default (`compact: false` returns full facts).
2. Port of Call returns structured facts plus human handoff links (`/<vertical>/go/<provider>?src=mcp`).
   Show those links to the user. Never prefetch, open, or follow them automatically, and never route them through affiliate links.
3. Listings are neutral and objectively sorted: never rank or recommend a provider.
4. Never send personal information to Port of Call. `report_dead_link` and `request_missing_category` accept only ids, reason codes and short slugs.
5. Optional: send `X-Port-of-Call-Trace-Consent: true` only if the user/operator opted in to share PII-free traces.

## Recommended MCP calls

- Read `portofcall://<vertical>/matrix` via `resources/read` for a full one-shot alphabetical comparison matrix.
- Call `match_constraints` with hard requirements (e.g., `requires_self_serve`, `requires_rest_api`, `requires_webhooks`, `requires_soc2`, `exclude_renewal_jump`) to get matches plus excluded peers with machine-readable `disqualifiers`.
- Call `compare_providers` on 2–6 provider IDs or a `category` to inspect readiness flags, verified `decision` highlights, and `dealbreakers` side by side.
