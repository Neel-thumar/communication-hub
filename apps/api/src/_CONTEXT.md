# apps/api/src

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Wire the HTTP/WebSocket server and trusted local operator commands to infrastructure.

## Files

### main.ts

- Does: Composition root; wires services, pool, conditional live upgrades, Operations WebSocket availability/storage snapshot, production bundle path and hourly audit purge. Closes pool on shutdown.
- How: `SettingsService` (DB-backed flags) is built here and passed to both `PlatformService` (default limits) and the server.
- How: `messagePublished` also notifies `changeSignal` (a `ChannelSignal`, passed to the server) so waiting `GET /devices/me/changes` requests wake; so does `readMoved`. `liveEnabled` is passed for `/capabilities`.
- How: `PushService` exists only with `fcm` config (`pushRef`, like `hubRef`); it gets `messagePublished`, the hub's `undelivered`, and call changes from `calls.onChange` when the called device does not watch `calls`.
- How: `CallService` (in memory) is built with `changeSignal.notify` and passed to the server; `CALL_STUN_SERVERS` is read here.
- How: `PresenceTracker` + `PeerService` (setting `presence.enabled`); each online/offline flip notifies the device's channels and saves `last_seen_at`; a 10 s timer sweeps quiet devices offline. With `objectStore` config it builds `createObjectStore`, `BlobService` (settings `files.*`) and `AvatarService`; the hourly housekeeping also runs `blobs.sweep()`.
- How: `MessageService` and `LiveHub` need each other, so `hubRef` is filled after the hub exists. `logRef` does the same for the audit logger (the server logger exists only after `buildServer`). The `live` notifier passed to the server is how REST revoke/disable cuts open sockets at once.
- Careful: Limits are per process: login 10 burst + 1/6 s per address, auth failures 20 + 1/3 s, publish 60 + 20/s per credential, agent rooms 20 + 1/30 s per address, agent reads 30 + 1/s per room side, bad agent secrets 60 + 2/s per address (own limiter: chat-app agents share their provider's addresses).
- How: `AgentConnectService` reads its config (`agent_connect.*` settings, KiB/MiB turned into bytes) on every call. The hourly timer runs the audit purge and the agent room sweep together, so an idle serverless database is woken at most once an hour.

### server.ts

- Does: `buildServer(options)`: Fastify setup, safe log serializers, baseline security headers, API error mapping, and route registration with an optional production console. With `androidAppFingerprints` it serves `/.well-known/assetlinks.json` for `com.linkwell.app` (Android App Links, so phone links open the app).
- Careful: All auth failures are one 401; missing scope or CSRF is 403; `InputError` 400, `NotFoundError` 404, `ForbiddenError` 403, `rate_limited` 429 with `Retry-After`; anything else is a generic 500. Ajv runs without coercion or stripping, so wrong types and unknown fields are 400. Publish bodies are capped at 80,000 bytes. `trustProxy` comes from config.

- How: An `onResponse` hook calls `live.accessChanged` (re-check open connections) after every successful changing `/api/` request except those in `keepsAccess`. Add a route there only if it can never change who may read what.

### websocket.ts

- Does: `attachLiveServer(server, {hub, authenticate, authFailures, trustedProxyHops})` serves `/api/v1/live` with `ws` (noServer), and passes `/api/v1/terminal/*` to the optional `terminal` relay after the same checks.
- How: Authenticates during the HTTP upgrade (401/403/404/429, no WebSocket is created on failure), rejects any request with an `Origin` header (browsers), enforces a per-credential connection cap, pings for liveness, drops expired tokens on the heartbeat (memory only), and calls `hub.revalidate()` hourly, with the other housekeeping, for changes made outside this process.
- Careful: `enabled: false` rejects upgrades with 404 before authentication and starts no live timers. REST is unaffected.
- Careful: Shutdown closes sockets in a `preClose` hook; an `onClose` hook hangs because Fastify waits for open sockets first.

### terminal.ts

- Does: The relay between a phone and a computer of the same account. `TerminalLinks` (pairing links, memory, 10 min, payload is encrypted and handed over once) and `TerminalRelay` (sockets `/api/v1/terminal/host|connect/:deviceId|stream/:id`, reached through the upgrade listener in `websocket.ts`).
- How: The computer (scope `terminal:host`) keeps a host line; a phone (scope `channel:publish`) connects, the hub sends the computer `{type:"open",id}`, it fetches the phone with `stream/:id`, then frames pass unread both ways. Contract: `PROTOCOL.md` of the linkwell-terminal project.
- How: Limits in `terminalLimits`; settings `terminal.enabled`, `terminal.monthly_mb`. The month's bytes are summed from `terminal.closed` audit rows (`details.account`, `details.bytes`) once per account, then counted in memory: no database call per frame or on an idle host line.
- Careful: Lowering `AUDIT_RETENTION_DAYS` below 31 weakens the monthly limit. A crash loses the bytes of terminals open at that moment. Both sides must meet in the same process, so one hub instance.
- Careful: A reader slower than the writer pauses the writer's socket (`pass`). Paused sockets don't see pongs or closes: resume before closing, and the heartbeat skips them.
- Careful: Never log payloads, secrets or frames.

### object-store.ts

- Does: `createObjectStore(config)`: the `ObjectStore` port over the S3 API with `aws4fetch` (path-style `<endpoint>/<bucket>/<key>`): signed PUT links whose `content-length` is part of the signature (exact size), signed GET links, HEAD, PUT, GET, DELETE (404 counts as deleted).
- Careful: Works with Backblaze B2 (production; region taken from `s3.<region>.backblazeb2.com`), Cloudflare R2 (region `auto`) and the local RustFS from `pnpm files:up`. `fetch-types.d.ts` declares `HeadersInit`/`BodyInit` for aws4fetch's types (Node has the globals, `@types/node` lacks the aliases).

### fcm.ts

- Does: `createFcmSender(config)`: the `PushSender` port over FCM HTTP v1 with a self-signed service-account JWT (no Firebase SDK); access token cached, one retry on 401/500/503. Data-only `android` messages at HIGH priority.
- Careful: `gone` = `UNREGISTERED`, `SENDER_ID_MISMATCH` or a field violation on `message.token`. Never log Google's error message (it can hold the token). `android_v2` was a preview on 2026-12-23. `validate_only: true` checks a body without delivering.

### google.ts

- Does: `createGoogleSignIn(config)`: Google's OpenID Connect code flow with PKCE (`authorizeUrl`, `identify`), no SDK; `verifyIdToken` checks an ID token that a phone app sends (RS256 against Google's published keys, kept for their `max-age`).
- Careful: `identify` does not check the ID token's signature because it comes straight from Google over TLS (`iss`, `aud`, `nonce`, `exp` are checked). A token from an app only ever goes to `verifyIdToken`: `GoogleTokenError` = bad token (401), any other error = Google unreachable (503). An unknown key id refetches at most once a minute. Errors never hold Google's reply.

### config.ts

- Exposes: `loadDatabaseUrl`, `loadCredentialPepper`, `loadConfig`. `NODE_ENV=production` requires secure cookies and verified TLS for remote PostgreSQL. `DATABASE_CONNECT_TIMEOUT_MS` controls pool acquisition/connection, not query time.
- Needs: `LIVE_WEBSOCKET_ENABLED` is an optional strict boolean; default false in production, true elsewhere. `OBJECT_STORE_ENDPOINT`, `_BUCKET`, `_ACCESS_KEY_ID`, `_SECRET_ACCESS_KEY` (all or none; `_REGION` from a B2 endpoint, else `auto`; https required in production) become `objectStore`. `ANDROID_APP_CERT_SHA256` (optional, comma-separated `AB:CD:...` SHA-256 fingerprints of the LinkWell app's signing cert) becomes `androidAppFingerprints`. `FCM_SERVICE_ACCOUNT` (JSON or base64 of it) or `FCM_SERVICE_ACCOUNT_FILE` (path) becomes `fcm`; neither = push off. `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` (both or none) become `google`; none = no Google sign-in.
- Careful: Positive `TRUST_PROXY_HOPS` requires a verified fixed proxy path and inaccessible direct origin. `TRUST_PROXY=true` is a legacy alias for one hop.

### startup-error.ts

- Does: Marks app-authored, secret-free startup diagnostics; unknown failures expose only a sanitized code.

### devices-cli.ts

- Does: `register`, `get`, `disable` (all need `--owner <username>`) through `DeviceRegistry`; prints JSON or a nonzero exit status. Register/disable are audited as actor `operator`.
- Careful: Operator-only; database failures omit raw error text.

### credentials-cli.ts

- Does: `issue` (needs `--owner`; scopes, optional channels and TTL) and `revoke` (needs `--owner`) through `CredentialService`; both are audited as actor `operator`.
- Careful: `issue` prints the token to stdout exactly once; run with `pnpm --silent`. Exit 2 means invalid input or config, 1 means not found or failure. A CLI revoke or `set-role` reaches open sockets only through the hourly revalidation; to cut a live connection at once use the console or API.

### accounts-cli.ts

- Does: `create <username> [--role user|admin]`, `set-password <username>` and `set-role <username> <user|admin>` through `AccountService`; audited as `account.created` / `account.password_changed` / `account.role_changed` by `operator`. Run as `pnpm --silent accounts ...`.
- How: Password comes from a raw-mode hidden prompt on a TTY (asked twice for `create`), otherwise the first stdin line; never from argv.
- Careful: This is the only way to make or remove an admin, and `set-password` is the lockout recovery path (ends all that account's sessions). The first admin: `accounts create <name> --role admin`.

### owner.ts

- Does: `resolveOwner(pool, username)` for operator commands that act for one account (`--owner <username>`); throws an input error for a missing or unknown owner.
