# Port of Call

Zero-budget, agent-centric referral directory: one Cloudflare Workers engine, per-vertical remote MCP front doors.
Local scaffold only — **not deployed, not pushed, nothing submitted**. Deploys, affiliate applications and public posts require the owner's explicit approval.

## Constraints enforced in code
- $0 stack: Workers/Pages Free Tier, R2 Free Tier, Workers Analytics Engine.
- Zero PII, no accounts, no database, no custodial funds.
- Affiliate compliance: MCP responses and pages only expose Port of Call handoff links `/<vertical>/go/<provider>?src=mcp`. The handoff page never redirects automatically; only an explicit human click on `/<vertical>/go/<provider>/out?src=<mcp|web>` triggers an allowlist-only 302 resolved from the static catalog by (vertical, provider). Query parameters can never choose a destination. Prefetch requests are not redirected.
- Network-only listings: every provider must declare `network` ∈ {impact, cj, partnerstack, flexoffers, awin}. No vendor intake page exists.
- No outbound `fetch()` of external URLs during request handling.

## Routes
| Route | Purpose |
|---|---|
| `GET /` | Directory index |
| `GET /<vertical>` | Vertical directory (objective filters/sort) |
| `GET /<vertical>/mcp` | MCP endpoint info |
| `POST /<vertical>/mcp` | JSON-RPC 2.0 Streamable HTTP MCP |
| `GET /<vertical>/changes?since=<version\|ISO-8601>` | Diff feed, < 50 tokens |
| `GET /<vertical>/catalog.json` | Public catalog (destination URLs, affiliate templates & network evidence URLs omitted; exposes `official_site_host`) |
| `GET /<vertical>/go/<provider>?src=<mcp\|web>` | Human handoff page with FTC disclosure |
| `GET /<vertical>/go/<provider>/out?src=<mcp\|web>` | Allowlist-only 302 after human click |
| `POST /<vertical>/webhooks` | Store webhook subscription (validated https public URL; no outbound request) |
| `DELETE /<vertical>/webhooks/<id>` | Remove subscription (header `X-Port-of-Call-Webhook-Secret`) |
| `GET /status`, `GET /status.json` | Liveness and `last_verified` per vertical |
| `GET /disclosures`, `GET /privacy` | Policies |

## MCP tools, resources & prompts
- **Tools:** `list_providers`, `get_provider`, `filter_providers`, `compare_providers`, `match_constraints` (returns alphabetical matches + excluded peers with machine-readable disqualifiers), `get_changes`, `report_dead_link`, `request_missing_category` (plus `list_related_ecosystem` on `portofcall-ai-infra`).
- **Resources:** `portofcall://<vertical>/matrix` (JSON comparison matrix of all providers, readiness flags, verified decision highlights, dealbreakers, liveness, and human handoff URLs).
- **Prompts:** `scope_intent_and_budget` and `verify_agent_readiness` (zero PII).

- **Compact mode (default):** `list_providers`, `get_provider`, `filter_providers` return a compact payload once (in `content[0].text`), kept under 200 cl100k tokens. Pass `"compact": false` for full structured facts (also in `structuredContent`).
- `handoff_summary`: pre-formatted string for presenting handoff options to the human.
- `last_verified` / `liveness`: from a recorded check of provider homepages on 2026-12-19 (HTTP responses; 403/202 bot-challenge responses counted as reachable). `portofcall-devtools` has no listed providers, so it is `not_checked`.
- `fallbacks`: alternative provider ids #2/#3 in alphabetical order. Never present for `portofcall-tx-grants`.
- Demand signals accept only provider ids, reason enums and short slugs; logged to Analytics Engine only.

## Opt-in tracing perks (Tier 1)
When `X-Port-of-Call-Trace-Consent: true` is sent **and** `TRACING_ENABLED="true"` **and** R2 is bound, Tier 1 callers get a 10× rate limit (`X-RateLimit-Limit`, `X-RateLimit-Tier: trace-consent`) and `peer_benchmarks` metadata (currently `insufficient_data`; no fabricated numbers). Traces are allow-list scrubbed ATIF-v2.0 JSON in private R2.

## Webhooks
Subscriptions are stored in `WEBHOOK_BUCKET` (or `TRACE_BUCKET` under `webhooks/`). Delivery is `dispatchWebhooks()` in `src/webhooks.ts`, an offline/scheduled helper with HMAC-SHA256 signatures; it is not wired to any cron trigger and is never called from request handling.

## Commands
```
npm install
npm run typecheck
npm test
npx wrangler dev   # local only
```

See `docs/NETWORK-EVIDENCE.md` and `templates/skills/`.

## Subcategories and new providers
- `portofcall-devtools`: `ai_voice_and_agents` (ElevenLabs, Botpress, Devs.ai — PartnerStack), `digital_assets_and_templates` (Envato — Impact).
- `portofcall-b2b-saas`: `accounting_invoicing_tax` (FreshBooks — PartnerStack; QuickBooks — listed as PartnerStack based on its PartnerStack marketplace listing, Impact participation not independently confirmed). Quaderno was **not** added: its public affiliate program runs on FirstPromoter and no PartnerStack listing was found.
- Commission terms are not stored in the catalog (no unverified payout claims).

## Phase 2: non-custodial micropayment metadata
Providers may optionally declare `micropayment`: `{ protocol: "x402"|"stripe"|"polar", asset: "USDC"|"USD", unitPriceUsd > 0, pricingUnit, sellerPaymentEndpoint, custodial: false }`. The endpoint must be a public HTTPS URL (same SSRF-safe rules as webhooks: no localhost, IP literals, internal hosts, credentials or non-default ports). `custodial: true` is rejected. Port of Call never fetches, proxies, or settles these endpoints; it stays non-custodial, zero-PII and zero-KYC. Compact MCP list responses surface `[id, protocol, asset, unitPriceUsd, pricingUnit]`; compact `get_provider` adds the endpoint.

## Publisher identity
The publisher/display name is "Port of Call". No personal names or personal emails belong in this repo, its pages, or its commit metadata.
