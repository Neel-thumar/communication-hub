# apps/admin-web
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The administration console, a React, TypeScript, Vite and Tailwind single-page app that uses only the public `/api/v1` API.

## Files

The public chat page lives in `src/chat/` (see its own note); the rest is the admin console.

### package.json, tsconfig.json

- Does: Workspace config. Depends only on `@hub/contracts` (types), never on backend packages. Strict TypeScript with `noEmit`; Vite does the bundling.
- Careful: Not part of the root `tsc -b` graph. Run `pnpm build` first so `@hub/contracts` has its `dist` types, which `pnpm web:test` and `pnpm web:build` do for you.

### vite.config.ts

- Does: Plugins, vitest (jsdom) settings, and a dev and preview proxy that forwards `/api` and `/agent-connect/c/` (agent links, served by the API as text) to `HUB_API_URL` (default `http://127.0.0.1:3000`).
- Careful: The proxy keeps the browser on one origin so the `SameSite=Strict`, `Path=/api/v1` admin cookie works; there is no CORS. Dev server listens on 127.0.0.1:5173 and preview on 4173.

### index.html, public/favicon.svg

- Does: Page shell (no-referrer, noindex) and the logo.
- Careful: Production CSP is set by the API when it serves the built shell.

### public/llms.txt

- Does: Plain-text API reference for AI agents, served at `/llms.txt` (copied to the build root by Vite; the API route is in `http/console.ts`).
- Careful: Hand-written; update it whenever the API or the `src/docs/` pages change.

## Decisions

- 2026-12-12 Separate SPA behind the public API, with an injectable `HubApi`, because the guide forbids the UI touching internals and tests need a network-free fake (see docs/adr/0007).

## Open items

- Production build is served by Fastify; hosted TLS, proxy and cloud-database behavior need acceptance checks.
- Lists are capped (100 devices, 100 channels, 200 credentials); no UI pagination.
- No live updates; the Messages page polls when auto-refresh is on.
