# Contributing

This file is a local staged draft. Publishing contribution instructions requires owner approval.

## Requirements

- Use strict TypeScript. Keep `tsconfig.json` strict flags enabled, including `strict` and `noUncheckedIndexedAccess`.
- Run the test suite with `npx vitest run` (or `npm test`). Every test file must pass.
- Run the type check with `npx tsc --noEmit`. It must exit 0 with no errors.
- Do not weaken security tests, path checks, or allowlists to make a failure pass.
- Keep changes small and include a regression test when fixing a bug.

## Review

Changes stay local until the owner approves publication or deployment. Do not deploy, push, or register the project externally as part of a contribution.
