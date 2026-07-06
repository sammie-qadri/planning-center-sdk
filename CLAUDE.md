# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A zero-runtime-dependency TypeScript SDK for Planning Center Online (PCO): OAuth 2.0 / OIDC / PKCE helpers, a rate-limit-aware REST client, People and Services API helpers, webhook signature verification, and an Auth.js v5 provider. Distributed via `github:sammie-qadri/planning-center-sdk`, **so the built `dist/` directory is committed to git** — rebuild and commit `dist/` whenever `src/` changes.

## Commands

Uses Bun as the package manager (`bun.lock`), but scripts work with any runner.

```bash
bun install            # install dev dependencies
bun run build          # tsup → dist/ (ESM + CJS + .d.ts)
bun run test           # vitest run (all tests)
bun run test:watch     # vitest watch mode
bunx vitest run tests/oauth/pkce.test.ts        # single test file
bunx vitest run -t "makes a GET request"        # single test by name
bun run test:coverage  # coverage with 85% thresholds (lines/branches/functions/statements)
bun run lint           # tsc --noEmit (no ESLint — type-checking IS the lint step)
```

Coverage excludes `src/**/index.ts` barrel files; everything else must stay above the 85% thresholds.

## Architecture

Each `src/` subdirectory is an independently importable subpath (mirrored in `package.json` `exports` and `tsup.config.ts` entries — **adding a new module requires updating both**):

- `src/index.ts` → `planning-center-sdk` (OAuth + client + shared types)
- `src/next-auth/` → `/next-auth` (Auth.js v5 provider; `next-auth` is an optional peer dep and marked `external` in tsup)
- `src/people/`, `src/services/` → domain API helpers
- `src/webhooks/` → HMAC signature verification (the only module using `node:crypto`; everything else uses Web Crypto / `fetch` and is runtime-agnostic)

Layering:

1. **`src/types/index.ts`** — single home for all shared types: `PCO_API_BASE`, config interfaces, JSON-API generics (`JsonApiResource`, `JsonApiSingleResponse`, `JsonApiCollectionResponse`), per-domain attribute interfaces, and the `PCOError` class. New resource types go here, not in the domain modules.
2. **`src/client/client.ts`** — `createPCOClient()` returns a closure-based client (no classes) with `get/post/patch/delete`. Handles both auth modes (`bearer` token / `basic` app-id+secret) and retries HTTP 429 automatically using the `Retry-After` header with exponential-backoff fallback.
3. **Domain helpers (`people/api.ts`, `services/api.ts`)** — plain functions that take a `PCOClient` as their first argument (no state). They unwrap JSON-API envelopes into typed resources and often filter/sort results (e.g. `fetchPlanTimes` keeps only `time_type === 'service'`; `fetchPlanTeamMembers` keeps status `C`/`U`).
4. **OAuth (`src/oauth/`)** — standalone `fetch`-based functions split into `authorize.ts` (URL building), `token.ts` (exchange/refresh/revoke/introspect), `oidc.ts`, `pkce.ts`. The Auth.js provider in `src/next-auth/provider.ts` is self-contained and does not use the OAuth module.

## Conventions

- **No environment variables read by the library.** All config (client IDs, secrets, `userAgent`) is passed explicitly via config objects. `userAgent` is required — PCO's API rejects requests without a `User-Agent` header.
- **Validate IDs before URL interpolation.** Every domain function that puts an ID into a path calls `assertNumericId()` (rejects anything that isn't `/^\d+$/`). Follow this pattern for any new endpoint helper.
- **Security posture is deliberate** (see the security-hardening commit history): PKCE verifier generation uses rejection sampling to avoid modular bias; webhook verification uses `timingSafeEqual`; `parseIdToken` intentionally does NOT verify JWT signatures and is documented as safe only for tokens fetched directly from the PCO token endpoint. Don't weaken these, and preserve the WARNING comments.
- **Tests** live in `tests/` mirroring `src/` structure. HTTP is mocked with **msw** (`setupServer` + `server.use(http.get(...))` per test, `onUnhandledRequest: 'error'`), asserting on captured request headers/bodies rather than mocking `fetch` directly.
- Barrel `index.ts` files per module re-export the public surface; new public functions must be exported through them to be reachable from the subpath imports.
- `@/*` path alias to `src/` exists in tsconfig/vitest, but source files use relative imports.
