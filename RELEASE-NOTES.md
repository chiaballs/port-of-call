# Release notes

## v1.0.0 local release package

This note describes the local release package tagged `v1.0.0`. It is not a published release. Publication, a public repository, and any live deploy remain owner-approval-gated.

The runtime service version is unchanged at `0.1.0`. `package.json`, MCP `serverInfo.version`, and `public/status.json` still report `0.1.0`. The `v1.0.0` tag names this local release package only.

### Verified fixes

- Blog path-traversal hardening: a request whose normalized path would otherwise serve a blog page through `/blog/img/../index.html` now returns 404 instead of 200.
- Webhook signature headers use hyphenated names (`X-Port-of-Call-Webhook-Secret`, `X-Port-of-Call-Timestamp`, `X-Port-of-Call-Signature`) instead of names that contained spaces.
- TypeScript strictness: `tsc --noEmit` exits 0 after adding declarations for `src/email/index.js` and guarding a possibly undefined path segment. Strict compiler flags were not disabled.
- OpenSSF governance files are staged locally: `LICENSE` (MIT), `SECURITY.md`, and `CONTRIBUTING.md`. `package.json` declares the MIT license.
- `SECURITY.md` names GitHub Private Vulnerability Reporting as the primary channel and `hello@pneumaform.com` as the fallback. Neither channel is published by this local package.
- OWASP Agentic ASI01 regression coverage: `test/prompt-injection-asi01.test.ts` checks that adversarial prompt-injection payloads in search terms, filter names, MCP tool arguments, and structured report fields do not break JSON-RPC or HTML responses, do not inject unescaped markup, and cannot choose an outbound redirect. It also checks that catalog entries contain none of the scanned injection patterns.
- Local static analysis: ESLint is not installed. `npm run lint` runs `scripts/static-analysis.mjs`, an offline check of production source for `eval`, `new Function`, `innerHTML`, `dangerouslySetInnerHTML`, `child_process`, `document.write`, explicit `any`, hardcoded secret assignments, and non-namespace `http://` URLs.
- Dependency audit: `npm audit` and `npm audit --omit=dev` both reported 0 vulnerabilities.
- The automated suite passes with the new regression file included.

### Not included

Public repository creation, git push, live Cloudflare deploy, and external badge registration are not part of this local package. Each requires owner approval.
