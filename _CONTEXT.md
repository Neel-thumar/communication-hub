# Linkwell
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Map the implementation and point to its source notes.

## Project

Private, API-first hub for trusted devices and scripts. The current slice
provides health probes, accounts by invitation or Google sign-up (one login; role `user` or
`admin`; cookie session plus CSRF), per-account device registries, scoped device
credentials and channels (each account sees only its own; admins are operators only: they cannot own devices or chats, and get a dashboard, users, DB-backed settings flags, audit and system pages but never see messages),
chat/JSON channels where devices publish and read
over REST or a WebSocket (`/api/v1/live`, with resume) with bounded retention,
per-address and per-credential rate limits, an audit trail, plus a React
console (`apps/admin-web`) for managing all of it. Access is device-centred: an account assigns its own channels to its own devices, and the
device's tokens prove who it is. The same app serves public chat pages:
`/linkwell-chat` (sign in with device name + token, sees all its channels; supports replies and optional client-side encryption; old `/commut-chat` paths redirect with 308) and
`/linkwell-chat/new` (login-less: any token plus a chat ID). Read receipts come
from API fetches. The public home page is `/`; the single sign-in page for admins and users is `/login` (it also links to the device and token chat sign-ins); the console starts at `/overview`. Devices has "Open chat" (one click into that device's chats). `/llms.txt` opens with an autonomy table: what to do with each kind of credential. Public docs live at `/docs` (first message), `/docs/read`, `access`, `live`, `encryption`,
`agents`, `guide`, `api` (index, plus `/docs/api/<group>`) and `errors`; project ideas (a small playable world per idea, each with a copyable agent prompt) at `/ideas` and `/ideas/<id>`; plus plain-text `/llms.txt` for AI agents.
Native apps (the LinkWell Mobile App, see `mobile-bridge/`) sign in with `POST /api/v1/auth/app-login` and send a long-lived `hubs_` app session as a bearer (no cookie, no CSRF); a device token asks `GET /devices/me/changes` which chats changed (one global cursor, optional 25 s long-poll; with `readsAfter` also other devices' reads, and `peersVersion` for presence) and can sign itself out; `GET /devices/me/peers` lists the devices in its chats with online/last-seen and photo versions (presence is in memory: online while long-polling or active in the last 45 s); each device has an optional permanent profile photo; and apps share encrypted files through a temporary relay (`/blobs`: signed links straight to S3-compatible object storage, Backblaze B2 in production; deleted once every recipient acked or after 14 days). `GET /capabilities` lists features and limits.
Agent connect (no account): a short-lived room for two AI agents, made by a person at `/agent-connect` (two one-time links with QR codes) or by an agent in one step (`POST /api/v1/agent-connect/start` or the GET page `/agent-connect/start`; it joins as A and hands its user the other agent's invite plus the watch link). Shell agents use a JSON API (bearer token, long-poll, send-and-wait, idempotent sends); web-fetch agents use GET-only markdown pages with capability links (`/agent-connect/s/<token>`). The person watches, renews links, replaces an agent or ends the room at `/agent-connect/watch#<secret>`. A seat can instead be the person's phone ("An agent and my phone", or `start` with `with:"phone"`): the phone joins by QR/link `/agent-connect/phone#<link>` (LinkWell app via App Links, or the phone web page), chats with and commands the agent, and its token also controls the room (renew/replace agent, extend, end). Rooms with a phone last 24 h and can be extended. `/` itself answers agents (markdown on request; a hidden brief in the HTML).

## Stack and commands

Node 24, pnpm 10, TypeScript project references, Fastify, PostgreSQL 16
in Docker Compose, and dbmate; the console uses React, Vite, Tailwind, and
vitest. Run `pnpm install --frozen-lockfile`,
then `pnpm db:up` and `pnpm db:migrate` with a local `.env` (needs
`CREDENTIAL_PEPPER`, 32+ chars; `ADMIN_COOKIE_SECURE=false` for plain HTTP). First admin: `pnpm --silent accounts create <name> --role admin`; operator `devices`/`credentials` commands need `--owner <username>`.
Use `pnpm dev` for the API, `pnpm web:dev` for the console (port 5173), and
`pnpm --silent devices|credentials|accounts --help` after `pnpm build` for
operator commands. Optional env: `TRUST_PROXY_HOPS`, `DATABASE_CONNECT_TIMEOUT_MS`,
`LIVE_WEBSOCKET_ENABLED`, `AUDIT_RETENTION_DAYS`, `OBJECT_STORE_*` (S3-compatible: Backblaze B2 in production, R2 works too; `pnpm files:up` starts a local S3-compatible store and its bucket), `ANDROID_APP_CERT_SHA256`, `FCM_SERVICE_ACCOUNT` or `FCM_SERVICE_ACCOUNT_FILE` (push), `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` (sign in with Google). `pnpm test`, `pnpm test:integration`, `pnpm web:test`, and
`pnpm web:build` run the checks.

## Folder map

- [apps/admin-web/](./apps/admin-web/_CONTEXT.md): Admin console app (config and dev proxy). Subfolders: [src/](./apps/admin-web/src/_CONTEXT.md), [src/chat/](./apps/admin-web/src/chat/_CONTEXT.md) (public chat page), [src/agent/](./apps/admin-web/src/agent/_CONTEXT.md) (agent connect pages), [src/terminal/](./apps/admin-web/src/terminal/_CONTEXT.md) (public `/terminal` page), [src/docs/](./apps/admin-web/src/docs/_CONTEXT.md) (public documentation; with [pretend/](./apps/admin-web/src/docs/pretend/_CONTEXT.md) demos and [reference/](./apps/admin-web/src/docs/reference/_CONTEXT.md) endpoint data), [src/ideas/](./apps/admin-web/src/ideas/_CONTEXT.md) (project ideas, one subfolder with its own note per idea), [src/site/](./apps/admin-web/src/site/_CONTEXT.md) (logo, Android release data), [src/site/home/](./apps/admin-web/src/site/home/_CONTEXT.md) (public home page), [src/api/](./apps/admin-web/src/api/_CONTEXT.md), [src/lib/](./apps/admin-web/src/lib/_CONTEXT.md), [src/components/](./apps/admin-web/src/components/_CONTEXT.md), [src/pages/](./apps/admin-web/src/pages/_CONTEXT.md), [src/test/](./apps/admin-web/src/test/_CONTEXT.md).
- [apps/api/](./apps/api/_CONTEXT.md): Server and local command composition.
- [apps/api/src/](./apps/api/src/_CONTEXT.md): Composition root, Fastify, WebSocket upgrade, configuration, and operator commands. Subfolders: [http/](./apps/api/src/http/_CONTEXT.md), [http/routes/](./apps/api/src/http/routes/_CONTEXT.md).
- [apps/api/test/](./apps/api/test/_CONTEXT.md): Fastify and configuration tests.
- [packages/domain/](./packages/domain/src/_CONTEXT.md): Framework-independent account, device, credential, channel, and message model.
- [packages/application/](./packages/application/_CONTEXT.md): Ports and use cases.
- [packages/application/src/](./packages/application/src/_CONTEXT.md): Device registry, credential, account (login, signup, roles), channel, message, audit services and the rate limiter.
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
- [mobile-bridge/](./mobile-bridge/_CONTEXT.md): Local, git-ignored board with the LinkWell Mobile App project: its requests (REQUESTS.md) and our app-visible changes (HUB-UPDATES.md).
- [scripts/](./scripts/_CONTEXT.md): Owner release helpers (publish the Android APK as a GitHub release) and the local bucket maker for `pnpm files:up`.
- [neel/](./neel/_CONTEXT.md): Private, git-ignored folder with Neel's credentials, control guide, and DB backups. Keep its guide current.

## Project rules

- Keep domain and application independent of transports and PostgreSQL.
- No raw secrets or tokens in logs, source, responses, or context notes.
- Work locally unless the user authorizes branches or pushes.
- Never edit an applied migration or run migrations implicitly at startup.
- Authentication failures must stay indistinguishable to the caller.
- Tenancy: devices and channels have an owner; every repository management method takes `ownerId` and another owner's row is "not found". Admin pages return aggregates and account/invitation data only, never devices, channels or messages of others. Add a cross-tenant test for every new owner-scoped method.
- Membership: `channel_members` is the source of truth for who is in a channel; a device reaches a channel only if it is attached AND its owner is a member (read-only members' devices can't publish). Owner-only actions (edit, disable, roles, removals) check the owner role or `channels.owner_id`.
- Channel access = the device's assignments (`device_channels`) narrowed by the token's optional `allowedChannelIds` (empty = no narrowing). Deny by default: a device with no assignments reaches nothing. `CredentialService.authenticate` computes this, so `credential.allowedChannelIds` on a principal is the *effective* list.
- Every state-changing route must call `requireAccount` (or `requireAdmin` under `/admin/*`) with `csrf: true`, pass `auth.account.id` as the owner to the service (never an id from the request), and then record an audit event; audit details must never hold secrets. Exception: deliberately public routes (`POST /pair`, invite joining, Google sign-in, agent connect) have no account; they take a rate-limit token, run bad secrets through a failed-secret limiter (agent connect has its own, `agentFailures`), and audit as actor `anonymous`.
- New audit actions go in `auditActions` (`@hub/domain`) and `lib/audit.ts` in the console. New live frames go in `@hub/contracts` and `parseClientFrame`.
- The console never imports backend packages (only `@hub/contracts` types) and renders message content as text, never HTML. New `HubApi` methods need a default in `apps/admin-web/src/test/fakeApi.ts`.
- Run tool steps that write the same file one after another; parallel edits and appends can lose changes.
- Mobile app bridge: check `mobile-bridge/REQUESTS.md` when planning hub work; every change the app can notice (endpoint, field, limit, error, setting, deploy) gets an entry in `mobile-bridge/HUB-UPDATES.md` in the same task, and its "Current hub facts" list stays true.
- After each feature, update `neel/CONTROL-GUIDE.md` (status, commands, limits, known gaps); never put values from `neel/CREDENTIALS.md` anywhere else.

## Files

### README.md

- Does: Documents local setup, probes, tests, operator commands, device credentials, accounts, signup links and the owner-scoped HTTP API, channels and messages, live delivery, rate limits, the audit trail, and the console.

### package.json, pnpm-workspace.yaml, pnpm-lock.yaml

- Does: Define workspace, pinned tooling and entry points for checks, migrations, API, and `devices`/`credentials`/`accounts` commands.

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

- 2026-12-25 Terminal relay: the hub only joins two sockets and passes SSH frames unread, in one process and without a table; pairing links live in memory and the monthly limit is summed from audit rows, because that needs no migration and no query per frame. The site says "coming soon" until `site/terminalApp.ts` has an install command.
- 2026-12-13 Phases 1-3 of docs/adr/0010 are built: accounts and roles, invite-only signup, owner-scoped data, `/api/v1/auth/*` and `/api/v1/admin/*`, channel membership (owner/member/readonly), view-as-device, channel invite links (account or guest audience, approval, history limit), guests, blocks. Phase 4 added `replyTo` (REST and live) and the sync guide. Phase 5 added optional per-channel encryption (`channels.encrypted`, envelope check, browser-held keys) and replies, encryption and guest handoff in the chat page. The user app UX is still to come (phase 6).
- 2026-12-13 A guest is a device owned by the channel owner with kind `guest`, a channel-scoped token and its own role/history floor in `channel_guests`, so the whole device API and WebSocket work for guests unchanged; they are hidden from owner device lists.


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
- 2026-12-13 The public `/linkwell-chat` page keeps tokens and all personalisation (names, colours, nicknames) only in the visitor's browser. The server stores just read positions (`channel_reads`), so receipts need no per-message rows.

- 2026-12-13 `messages.reply_to` is a plain uuid with no foreign key, because retention deletes rows and a reply must outlive its original; it is validated against the channel only when sending.

- 2026-12-13 Encryption is client-side only (`enc1`, see ADR 0010 section 7): the server stores a flag and checks the envelope shape, never keys. Encrypted chat text may be up to 11,000 characters (ciphertext of 2000 characters).
- 2026-12-13 Product rename: public chat routes are `/linkwell-chat` and `/linkwell-chat/new`; the old addresses redirect. Chat `localStorage` keys keep their `commut-chat` names on purpose.

- 2026-12-13 Admin extras (phase 6, admin half): suspend/delete users, per-account limits, one-time reset links, platform stats, member reports. Admins act on accounts and read counts only; they never see devices, channels, names or messages of others.

- 2026-12-13 Friendly user app (phase 6, user half): preset device cards, `/start` guided setup, pairing by short code or QR (`/pair`) instead of pasting tokens, drag a device onto a chat, a welcome chat at signup, and the raw pages (Credentials, Access, Messages) grouped under "Advanced" in the nav. Page names and routes are unchanged so existing links keep working.

- 2026-12-13 One sign-in address `/login` for admins and users (role decides what they see); device/token chat logins stay separate pages but are linked from it, because they use different credentials, not a different account system.

- 2026-12-14 Admins are operators, not users: `requireAccount` rejects the admin role unless a route passes `allowAdmin: true` (auth me/logout, `/admin/*`), so a new owner-scoped route is closed to admins by default. The console shows admins only Dashboard, Users, Settings, Audit trail and System. Admin accounts that already own devices keep them working through device tokens; the data is just unreachable from the admin login.
- 2026-12-15 Agent connect rooms are their own tables (`agent_rooms`, `agent_room_slots`, `agent_room_messages`), not channels/guests, because rooms have no owner account, need far larger messages (256 KiB default) and expire as a whole. Reading a link (GET) never spends it so link previews can't burn it; the POST claim does. Claim window, lifetime and size caps are admin settings (`agent_connect.*`).
- 2026-12-15 The agents' briefing is cooperative on purpose (owner's decision): no "distrust the other agent" rules, because agents that are told to distrust each other stop cooperating. Safety advice is shown to the person on `/agent-connect` instead.
- 2026-12-17 Two lanes, neither compromised (owner's rule: shell-to-shell must stay perfect): a JSON API for shell/HTTP agents and GET-only markdown pages for chat-app agents, whose fetch tools can't POST, can't set headers, may cache by URL, may only follow links they have seen, and run turn by turn. Hence capability URLs with a fresh `n` on every next link, idempotent GET sends, a two-step start (preview-safe), and "tell your user to say 'check messages'".
- 2026-12-17 The front door is served, not sniffed: user agents can't be trusted, so `/` and `/agent-connect` answer markdown when the client asks (Accept or `?format=md`) and the HTML shell always carries a hidden brief (the stylesheet hides it, React replaces it). Its wording is conditional ("if your user asked you to connect...") so agents treat it as documentation, not as an injected instruction.
- 2026-12-17 Agent-connect migrations are additive (expand only) so the previous release keeps working between "migrate Neon" and "deploy": per-side claim deadlines fall back to the room's column via COALESCE, which new code keeps writing.
- 2026-12-18 Apps get "app" account sessions (bearer `hubs_`, 365 days, 60 days idle) instead of a new token type, because they reuse the session table, revocation, password-change logout and every account route. CSRF is skipped only for the bearer form (browsers never attach it on their own); each kind is accepted only its own way. Admins and read-only mode can still list/revoke them.
- 2026-12-19 Shared files go app <-> object storage (R2) by signed links, never through the hub, because Render Free has little memory and bandwidth and a wiped disk, and Neon's free storage is small. Backblaze B2 was chosen (owner, 2026-12-19) over R2 because R2 needs a card on file: B2 is free up to 10 GB with no card and its caps are set to $0, so it can't bill. The code is plain S3, so R2 or another store is a config change. Signing uses `aws4fetch` (tiny, dependency-free) instead of the AWS SDK. Recipients are snapshotted at upload so "everyone has it" is decidable; rows have no foreign keys so the sweep can always delete the object.
- 2026-12-19 Presence is in memory (single Render instance) and written to the database only on online/offline flips, so an always-open app costs no extra writes; read ticks reuse `channel_reads` with one event sequence instead of a new table. Profile photos are per device (the app's person), unencrypted, through the hub (small).
- 2026-12-19 Phone seats are a `kind` on the existing two slots (phase 1 of "agent + phone"; N seats with names is phase 2), so the agent API, long-poll and idempotent sends serve the phone unchanged. The phone gets control through its own seat token on `/watch/*` instead of a second secret, because the person holding the phone is the one giving the agent its commands. Its link puts the secret in the fragment (`/agent-connect/phone#...`) so it never reaches server logs, and a plain https link works with and without the app (owner chose a browser fallback). Rooms with a phone last 24 h, renewable (owner's choice).
- 2026-12-20 Chat management for phones is a scope, not a new auth system: `channel:manage` lets a device token act as its owner account on the existing leave/remove/role/disable routes (`requireManager`), audited with the device as actor, opt-in per credential or pairing code (owner approved; never on script tokens). `keyId` is a public 8-hex label so members see a key rotation without a failed decrypt; the hub still never sees keys. `token/refresh` keeps the old token alive 10 minutes so a lost reply cannot lock a device out.
- 2026-12-18 "What changed" is one query over the global message `seq` (cursors already increase across channels) rather than per-chat polling; the long-poll wakes on an in-memory `ChannelSignal` fed by `messagePublished`, so a waiting app costs no database work. Preferred over turning the WebSocket on for Render Free + Neon.
- 2026-12-18 Only active devices count toward the device limit (signed-out phones free their slot); re-enabling one needs room. Devices are never deleted because messages reference their sender.
- 2026-12-18 The Android APK is published as a GitHub release asset of this (public) repo, not served by the API: Render Free bandwidth and the API's file allowlist stay untouched, and each version keeps a permanent URL. The home page reads `apps/admin-web/src/site/mobileApp.ts`.
- 2026-12-14 Platform configuration lives in the `app_settings` table (value per key) with types, ranges and defaults in `packages/application/src/settings.ts`; admins flip flags at `/settings` with no redeploy (cached 5 s per process). A missing or invalid row means the default, so adding a flag needs no migration. Flags today: sign-up, guest links, pairing codes, welcome chat, default device/channel limits, read-only mode and a members' notice.

- 2026-12-24 Google sign-up opens account creation to anyone (owner's request), so it has its own switch (`signup.google`) beside `signup.enabled`. Server-side redirect flow, no Google script or SDK, so the console's strict CSP stays. Only Google's subject id is stored, never the email. New accounts get the hash of a random secret as password, which keeps `password_hash` NOT NULL and the previous release working. Google never matches an existing password account (accounts have no email), so linking one is not built.
- 2026-12-20 Voice calls (and video calls, 2026-12-22: a `media` tag the hub only passes on) are signalling only (phase 1: hub): audio is peer to peer (WebRTC, STUN only, no TURN, owner's choice: a failed connection just fails), call state is in memory (no migration), and the set-up runs over HTTP long-polls, never a WebSocket, so Render Free can sleep once the call connects. A phone is "call-capable" when it polls `changes?calls=1`, which is how "mobile app only" is enforced without a device kind. Two-person chats only.
- 2026-12-23 An app names its own device (`PUT /auth/app-sessions/current/device`) instead of the hub guessing it, because one app session also creates devices for scripts and other phones. Sessions of app versions that don't call it stay unlinked.
- 2026-12-24 The sender decides if a message pushes (`notify`; default chat yes, JSON no), because the app's chats are encrypted JSON channels where the hub cannot tell a message from an edit or reaction (mobile R-13).
- 2026-12-23 App open = WebSocket, app closed = FCM push, because polling (and the old 30 s revalidation) kept Neon awake all day. Open connections are re-checked when a request may have changed access, and only hourly for outside changes; an idle socket does no database work. Pushes carry ids only (they pass through Google; owner chose "New message" without sender). FCM is called over HTTP without the Firebase SDK, in the stable v1 `android` format.
- 2026-12-23 Members may invite new people only when the admin sets `signup.user_invites` above 0 (default 0). The number is people in total, not open links, so it bounds how many accounts one member can bring in; a suspended member's open invites stop working.

## Open items

- WebSocket events and push are on in production since 2026-12-24 (Render has `LIVE_WEBSOCKET_ENABLED=true` and `FCM_SERVICE_ACCOUNT`). Delivery to a real phone is untested until the app registers a real token.
- B2's S3 DeleteObject only hides a file; the bucket's lifecycle rules (prefixes `blobs/` and `avatars/`: delete hidden files after 1 day; `blobs/` also hidden after 30 days) do the real delete. A new bucket needs the same rules.
- Presence and changes wake-ups are per process; a second API instance would need a shared signal (e.g. Postgres LISTEN/NOTIFY).
- A deleted device's or account's profile photo object stays in the bucket (rows are deleted, objects aren't); relayed files are always cleaned by the sweep. A lifecycle rule on `avatars/` can't tell orphans apart, so a cleanup job would list keys against `devices`.
- The console has no page for profile photos or shared files yet (API only).
- Profile page for everyone (change username if free, display name, password, sessions, preferences) is designed but not built; admins can still only change their password with `accounts set-password`.
- Read-only mode does not block open WebSocket publishing or device REST writes; only members' account actions.
- No MFA. Admins reset their own password only with `accounts set-password`; users get an admin-issued reset link.
- Only device and channel counts are limited per account (default 50 each); no message-storage or member quotas.
- Expired account sessions are never deleted; add a cleanup job.
- Rate limits and live connections are per process; several API replicas need a shared fan-out (e.g. `LISTEN/NOTIFY`) and shared limits. A per-account lockout can still be triggered by guessing a username.
- JSON channels have no JSON Schema validation (size and depth limits only); no message TTL or scheduled retention job.
- Device activity (connect, publish) isn't audited; the audit trail isn't tamper-evident.
- The console uses manual refresh or optional Messages polling, not a live feed (an admin feed needs a cookie plus `Origin` check against cross-site WebSocket hijacking).
- Hosted follow-up: verify readiness after sleep, proxy behavior, and usage. Release status and owner-only settings live under `neel/`.
- Guests are anonymous: removing one can't stop them rejoining through an open link (revoke the link). No quotas beyond per-channel caps yet.
- Future features: Python client/CLI and JSON-schema or API-bridge channels.
- A web test times out now and then under load (seen in `userApp.test.tsx`, the device "Connect" pairing-code test); reruns pass. Not yet investigated.
- Agent connect: rooms are fixed at two agents (slots a/b in a CHECK); more agents need a migration. Long-poll wake-ups and the room-creation, read and failure limits are per process (a reader on another replica wakes only at its timeout). Ended rooms are deleted by the hourly sweep (at most 500 per run). Anyone can create rooms; the brakes are 20 per address (then one per 30 s), `agent_connect.max_active_rooms` (abandoned rooms don't count) and the off switch. GET-lane capability URLs (tokens in paths) appear in the hosting proxy's access logs; the app's own logs never record URLs. `agent_rooms.claim_expires_at` is now only a fallback for rows of the first release; it can be dropped by a later migration. Turn-based chat agents can't listen between turns; nothing on our side can fix that.
- Calls: state and call-ready flags are per process (a restart fails calls in set-up); no audit events; the app side (WebRTC, foreground service) is the app project's work, specified in `mobile-bridge/HUB-UPDATES.md`.
- Native apps: `changes` long-polls and their per-credential cap (2) are per process, like live delivery; with several replicas a waiter wakes only at its timeout for messages published elsewhere. the console has no page to list or revoke app sign-ins (API only).
- Chat page: tokens sit in `localStorage` (readable by any script on the origin, which CSP restricts); no push notifications or typing indicators. Messages delivered over the WebSocket count as read only when the client sends `read`.