# Communication Hub
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Map the implementation and point to its source notes.

## Project

Private, API-first hub for trusted devices and scripts. The current slice
provides health probes, a device registry, scoped device credentials, admin
login (cookie session plus CSRF) with admin-only HTTP routes for devices,
credentials, and channels, chat/JSON channels where devices publish and read
over REST or a WebSocket (`/api/v1/live`, with resume) with bounded retention,
per-address and per-credential rate limits, an audit trail, plus a React admin
console (`apps/admin-web`) for managing all of it. Access is device-centred: an admin assigns channels to a device, and the
device's tokens prove who it is. The same app serves public chat pages:
`/commut-chat` (sign in with device name + token, sees all its channels) and
`/commut-chat/new` (login-less: any token plus a chat ID). Read receipts come
from API fetches. The public home page is `/`; the admin console starts at `/overview`. Public docs live at `/docs`, `/docs/guide`, `/docs/api`,
`/docs/agents`, plus plain-text `/llms.txt` for AI agents.

## Stack and commands

Node 24, pnpm 10, TypeScript project references, Fastify, PostgreSQL 16
in Docker Compose, and dbmate; the console uses React, Vite, Tailwind, and
vitest. Run `pnpm install --frozen-lockfile`,
then `pnpm db:up` and `pnpm db:migrate` with a local `.env` (needs
`CREDENTIAL_PEPPER`, 32+ chars; `ADMIN_COOKIE_SECURE=false` for plain HTTP).
Use `pnpm dev` for the API, `pnpm web:dev` for the console (port 5173), and
`pnpm --silent devices|credentials|admin --help` after `pnpm build` for
operator commands. Optional env: `TRUST_PROXY_HOPS`, `DATABASE_CONNECT_TIMEOUT_MS`,
`LIVE_WEBSOCKET_ENABLED`, `AUDIT_RETENTION_DAYS`. `pnpm test`, `pnpm test:integration`, `pnpm web:test`, and
`pnpm web:build` run the checks.

## Folder map

- [apps/admin-web/](./apps/admin-web/_CONTEXT.md): Admin console app (config and dev proxy). Subfolders: [src/](./apps/admin-web/src/_CONTEXT.md), [src/chat/](./apps/admin-web/src/chat/_CONTEXT.md) (public chat page), [src/docs/](./apps/admin-web/src/docs/_CONTEXT.md) (public documentation), [src/site/](./apps/admin-web/src/site/_CONTEXT.md) (public home page), [src/api/](./apps/admin-web/src/api/_CONTEXT.md), [src/lib/](./apps/admin-web/src/lib/_CONTEXT.md), [src/components/](./apps/admin-web/src/components/_CONTEXT.md), [src/pages/](./apps/admin-web/src/pages/_CONTEXT.md), [src/test/](./apps/admin-web/src/test/_CONTEXT.md).
- [apps/api/](./apps/api/_CONTEXT.md): Server and local command composition.
- [apps/api/src/](./apps/api/src/_CONTEXT.md): Composition root, Fastify, WebSocket upgrade, configuration, and operator commands. Subfolders: [http/](./apps/api/src/http/_CONTEXT.md), [http/routes/](./apps/api/src/http/routes/_CONTEXT.md).
- [apps/api/test/](./apps/api/test/_CONTEXT.md): Fastify and configuration tests.
- [packages/domain/](./packages/domain/src/_CONTEXT.md): Framework-independent device, credential, admin, channel, and message model.
- [packages/application/](./packages/application/_CONTEXT.md): Ports and use cases.
- [packages/application/src/](./packages/application/src/_CONTEXT.md): Device registry, credential, admin auth, channel, message, audit services and the rate limiter.
- [packages/application/test/](./packages/application/test/_CONTEXT.md): Storage-independent policy tests.
- [packages/transport-websocket/](./packages/transport-websocket/_CONTEXT.md): Live protocol parsing and `LiveHub`. Subfolders: [src/](./packages/transport-websocket/src/_CONTEXT.md), [test/](./packages/transport-websocket/test/_CONTEXT.md).
- [packages/auth/](./packages/auth/_CONTEXT.md): Secret HMAC and password scrypt adapters.
- [packages/auth/src/](./packages/auth/src/_CONTEXT.md): `HmacCredentialSecrets` and `ScryptPasswordHasher`.
- [packages/auth/test/](./packages/auth/test/_CONTEXT.md): Hashing tests.
- [packages/contracts/](./packages/contracts/src/_CONTEXT.md): API response types.
- [packages/persistence-postgres/](./packages/persistence-postgres/_CONTEXT.md): PostgreSQL adapter package.
- [packages/persistence-postgres/src/](./packages/persistence-postgres/src/_CONTEXT.md): Pool and repository implementations.
- [packages/persistence-postgres/test/](./packages/persistence-postgres/test/_CONTEXT.md): PostgreSQL integration tests.
- [database/migrations/](./database/migrations/_CONTEXT.md): Canonical SQL history.
- [docs/adr/](./docs/adr/): Architecture decisions, including the [same-origin production console](./docs/adr/0007-admin-console.md).
- [docs/architecture/](./docs/architecture/): Protocol and product drafts.
- [.github/workflows/](./.github/workflows/_CONTEXT.md): CI verification.
- [neel/](./neel/_CONTEXT.md): Private, git-ignored folder with Neel's credentials, control guide, and DB backups. Keep its guide current.

## Project rules

- Keep domain and application independent of transports and PostgreSQL.
- No raw secrets or tokens in logs, source, responses, or context notes.
- Work locally unless the user authorizes branches or pushes.
- Never edit an applied migration or run migrations implicitly at startup.
- Authentication failures must stay indistinguishable to the caller.
- Channel access = the device's assignments (`device_channels`) narrowed by the token's optional `allowedChannelIds` (empty = no narrowing). Deny by default: a device with no assignments reaches nothing. `CredentialService.authenticate` computes this, so `credential.allowedChannelIds` on a principal is the *effective* list.
- Every state-changing admin route must call `requireAdmin` with `csrf: true` and then record an audit event; audit details must never hold secrets.
- New audit actions go in `auditActions` (`@hub/domain`) and `lib/audit.ts` in the console. New live frames go in `@hub/contracts` and `parseClientFrame`.
- The console never imports backend packages (only `@hub/contracts` types) and renders message content as text, never HTML. New `HubApi` methods need a default in `apps/admin-web/src/test/fakeApi.ts`.
- Run tool steps that write the same file one after another; parallel edits and appends can lose changes.
- After each feature, update `neel/CONTROL-GUIDE.md` (status, commands, limits, known gaps); never put values from `neel/CREDENTIALS.md` anywhere else.

## Files

### README.md

- Does: Documents local setup, probes, tests, operator commands, device credentials, the admin login and admin HTTP API, channels and messages, live delivery, rate limits, the audit trail, and the console.

### package.json, pnpm-workspace.yaml, pnpm-lock.yaml

- Does: Define workspace, pinned tooling and entry points for checks, migrations, API, and `devices`/`credentials`/`admin` commands.

### tsconfig.json, tsconfig.base.json, eslint.config.js

- Does: Define the TypeScript build graph, compiler defaults, and lint policy.
- Careful: New packages must be added to the root `tsconfig.json` references and the `test` script.

### compose.yaml, .env.example

- Does: Define loopback development defaults and PostgreSQL volume; copy the example without overwriting a local `.env`.
- Careful: `.env.example` ships an invalid placeholder `CREDENTIAL_PEPPER` on purpose so startup fails until a real one is set.

### .gitignore

- Careful: Exclude local env files, private operator files, and Neon project and agent settings from public releases.

### AGENTS.md, communication-hub-developer-guide.md, communication-hub-roadmap.md

- Does: Document the context protocol, engineering guidance, and milestone scope.

## Decisions

- 2026-12-13 `/` is the public landing page; the admin Overview moved to `/overview` (Gate redirects unknown admin paths there).

- 2026-12-13 Documentation is public static pages in the console plus `apps/admin-web/public/llms.txt`; keep both in step with API changes (see src/docs note).

- 2026-12-12 Keep operator commands local until admin authorization exists; reuse the application services for future authorized transports.
- 2026-12-12 Device credentials are bearer tokens with a peppered HMAC verifier (see docs/adr/0004).
- 2026-12-12 Admin sessions are server-side cookie sessions with CSRF tokens; passwords use scrypt (see docs/adr/0005).
- 2026-12-12 Channels have a fixed type, per-credential channel allowlists (deny by default), and retention enforced in the insert statement (see docs/adr/0006).
- 2026-12-12 `neel/` holds real secrets and backups for the owner and is git-ignored and Prettier-ignored.
- 2026-12-12 The admin console is a separate SPA that only uses the public API through an injectable `HubApi` (see docs/adr/0007).
- 2026-12-12 Live delivery is a WebSocket on the device bearer tokens with cursor-based resume; the hub is socket-library independent (see docs/adr/0008).
- 2026-12-12 Audit events are recorded best-effort at the HTTP edge and in login; rate limits are in-memory per process (see docs/adr/0009).
- 2026-12-13 Fastify serves only explicit console pages/assets in production to keep admin cookies and the API on one TLS origin. The Operations view is on demand to avoid waking the database with background polling.
- 2026-12-13 Production defaults to REST-only (`LIVE_WEBSOCKET_ENABLED=true` opts in after restart); Messages auto-refresh is opt-in and visible-tab only, so idle clients need not keep serverless PostgreSQL awake.

- 2026-12-13 Channel access moved from per-token lists to per-device assignments (migration backfilled existing allowlists), so admins grant a device chats once and every token follows; the device login page lists channels dynamically. Tokens with an empty list now mean "all assigned" instead of "none".
- 2026-12-13 The public `/commut-chat` page keeps tokens and all personalisation (names, colours, nicknames) only in the visitor's browser. The server stores just read positions (`channel_reads`), so receipts need no per-message rows.

## Open items

- No MFA, and no password reset over HTTP (operator `admin set-password` only).
- Expired admin sessions are never deleted; add a cleanup job.
- Rate limits and live connections are per process; several API replicas need a shared fan-out (e.g. `LISTEN/NOTIFY`) and shared limits. A per-account lockout can still be triggered by guessing a username.
- JSON channels have no JSON Schema validation (size and depth limits only); no message TTL or scheduled retention job.
- Device activity (connect, publish) isn't audited; the audit trail isn't tamper-evident.
- The console uses manual refresh or optional Messages polling, not a live feed (an admin feed needs a cookie plus `Origin` check against cross-site WebSocket hijacking).
- Hosted follow-up: verify readiness after sleep, proxy behavior, and usage. Release status and owner-only settings live under `neel/`.
- Future features: Python client/CLI and JSON-schema or API-bridge channels.
- Chat page: tokens sit in `localStorage` (readable by any script on the origin, which CSP restricts); no push notifications or typing indicators; read receipts only see REST fetches, not WebSocket-delivered messages.