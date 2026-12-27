# Registry manifests

One `server.json` per Port of Call remote MCP endpoint, written for the Official MCP Registry schema
`https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json` (remote-only servers use `remotes`; no `packages`).

| File | Endpoint |
| --- | --- |
| [`portofcall-scraping.server.json`](portofcall-scraping.server.json) | `https://portofcall.pneumaform.com/portofcall-scraping/mcp` |
| [`portofcall-hosting.server.json`](portofcall-hosting.server.json) | `https://portofcall.pneumaform.com/portofcall-hosting/mcp` |
| [`portofcall-devtools.server.json`](portofcall-devtools.server.json) | `https://portofcall.pneumaform.com/portofcall-devtools/mcp` |
| [`portofcall-ai-infra.server.json`](portofcall-ai-infra.server.json) | `https://portofcall.pneumaform.com/portofcall-ai-infra/mcp` |
| [`portofcall-tx-grants.server.json`](portofcall-tx-grants.server.json) | `https://portofcall.pneumaform.com/portofcall-tx-grants/mcp` |
| [`portofcall-b2b-saas.server.json`](portofcall-b2b-saas.server.json) | `https://portofcall.pneumaform.com/portofcall-b2b-saas/mcp` |
| [`portofcall-llc-formation.server.json`](portofcall-llc-formation.server.json) | `https://portofcall.pneumaform.com/portofcall-llc-formation/mcp` |

Pruned on 2026-12-24 (local only, not published): `portofcall-vpn`, `portofcall-travel`, `portofcall-home-services`, `portofcall-security`, `portofcall-3d-printing`, `portofcall-hardware`. Also pruned on 2026-12-24 (local only, not published): `portofcall-insurance`; its manifest is kept in the same archive folder. Their manifests are kept under `archive/pruned-consumer-verticals-2026-12-24/registry/`. Already-published registry entries for them are unchanged until the owner approves a registry update.

Notes:

- The registry publishes one server per `server.json`. To publish a file, copy it to `server.json` in a working directory and run
  `mcp-publisher publish` after `mcp-publisher login`.
- `name` uses the GitHub namespace `io.github.chiaballs/<vertical>`. The namespace must match the GitHub account that logs in.
- `repository` is intentionally omitted until this repository is public; it can be added afterwards.
- Descriptions are kept within the registry's 100-character limit.
