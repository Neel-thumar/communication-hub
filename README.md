# Personal Communication Hub

Private, API-first communication hub for trusted devices and scripts. The local
foundation has an API process, versioned health probes, a PostgreSQL
migration workflow, device registry, scoped device credentials, admin login
with an admin-only HTTP API, chat and JSON channels with REST publish/read and
bounded retention, and a web admin console. Live WebSocket delivery is a later
milestone.

## Local setup

Prerequisites: Node.js 24 (see [.nvmrc](./.nvmrc)), pnpm 10 (the exact
version is in [package.json](./package.json)), and Docker with Compose.
No host PostgreSQL server, Redis, or `psql` installation is required.

```sh
nvm install                     # If you use nvm
nvm use
npm install -g pnpm@10.34.10    # If this version is not already installed
pnpm install --frozen-lockfile
cp .env.example .env            # First run only; don't overwrite an existing .env
# Set CREDENTIAL_PEPPER in .env to a random value of 32+ characters, e.g.
# the output of: openssl rand -base64 48
pnpm db:up
pnpm db:migrate
pnpm build
pnpm --silent admin create <username>   # Prompts for a password (12+ characters)
pnpm dev
```

Compose runs PostgreSQL 16 with a named data volume. PostgreSQL and the API
bind to loopback by default. The example credentials are for local use only.
If port `5432` is occupied, set another `POSTGRES_PORT` and update the port
in `DATABASE_URL` in `.env`. If `3000` is occupied, change `PORT` and update
the URLs below. Restart `pnpm dev` after code or environment changes.

```sh
curl -fsS http://127.0.0.1:3000/api/v1/health
curl -fsS http://127.0.0.1:3000/api/v1/ready
```

Liveness returns `{"status":"ok"}` independently of PostgreSQL. Readiness
returns `{"status":"ready"}` only if the API can query the migrated schema;
otherwise it returns HTTP 503 with `{"status":"not_ready","requestId":"..."}`.
If readiness fails, check `docker compose ps`, `pnpm db:status`, and the API
logs. The API never runs migrations on startup.

Stop the API with Ctrl+C and stop PostgreSQL with `docker compose stop postgres`.
Stopping the container preserves the named volume.

## Local device registry

Run as a trusted operator with access to the configured local database.
Build once after changes and apply migrations before using the commands:

```sh
pnpm build
pnpm --silent devices register "Local laptop"
pnpm --silent devices get <uuid>
pnpm --silent devices disable <uuid>
```

Use the `id` returned by `register` for the next commands. Each successful
command prints one JSON device record. A disabled device remains in the
registry; repeating `disable` leaves it disabled. Registration does not issue
a credential, and these commands aren't exposed over HTTP.

## Device credentials

A credential is a revocable, expiring bearer token for one active device. It
carries scopes (`device:read`, `channel:read`, `channel:publish`,
`device:write`), an optional label, and an optional list of channel IDs that
only narrows the channels assigned to its device. Issue and revoke as the trusted operator:

```sh
pnpm --silent credentials issue <device-uuid> --scopes device:read [--channels <uuid,uuid>] [--ttl-days 30]
pnpm --silent credentials revoke <credential-uuid>
```

`issue` prints one JSON object with the `credential` metadata and the `token`.
The token is shown once; only a keyed HMAC verifier is stored, so a lost token
can't be recovered and must be replaced. Lifetime defaults to 90 days (maximum
365). Keep `CREDENTIAL_PEPPER` secret and stable: changing it invalidates every
issued credential, and the API and CLI refuse to start without it.

```sh
curl -fsS -H "Authorization: Bearer $TOKEN" http://127.0.0.1:3000/api/v1/devices/me
```

Unknown, malformed, expired, revoked, or disabled-device tokens all return the
same `401`. A valid token that lacks the required scope returns `403`.
Revocation applies on the next request; no restart is needed.

## Admin access

The first admin is created locally; there is no public signup. The password is
read from a hidden prompt, or from the first line of stdin when piped, so it
never appears in the process list or shell history:

```sh
pnpm --silent admin create <username>
pnpm --silent admin set-password <username>   # Recovery: also unlocks the account and ends all its sessions
```

Usernames are 3-32 characters (`a-z`, `0-9`, `.`, `_`, `-`). Passwords are
stored as salted scrypt hashes. Five consecutive failed logins lock the account
for 15 minutes; the response never reveals whether the username, password, lock
or account status was the cause.

Sign in over HTTP to get a session cookie (`HttpOnly`, `SameSite=Strict`,
8-hour limit, 30-minute idle timeout) and a CSRF token:

```sh
curl -sS -c jar -H 'Content-Type: application/json' \
  -d '{"username":"<username>","password":"<password>"}' \
  http://127.0.0.1:3000/api/v1/admin/login          # => {"admin":{...},"csrfToken":"..."}
curl -sS -b jar http://127.0.0.1:3000/api/v1/devices
curl -sS -b jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
  -d '{"name":"Phone"}' http://127.0.0.1:3000/api/v1/devices
```

| Method and path                            | Needs         | Purpose                                                                            |
| ------------------------------------------ | ------------- | ---------------------------------------------------------------------------------- |
| `POST /api/v1/admin/login`                 | -             | Start a session                                                                    |
| `GET /api/v1/admin/me`                     | session       | Current admin and CSRF token                                                       |
| `POST /api/v1/admin/logout`                | session, CSRF | End the session                                                                    |
| `GET /api/v1/devices?limit=`               | session       | List devices, newest first (default 50, maximum 100)                               |
| `POST /api/v1/devices`                     | session, CSRF | Register `{"name"}` (201)                                                          |
| `POST /api/v1/devices/{id}/disable`        | session, CSRF | Disable a device                                                                   |
| `GET /api/v1/credentials?limit=&deviceId=` | session       | List credentials, newest first (default 100, maximum 200); never includes tokens   |
| `POST /api/v1/credentials`                 | session, CSRF | Issue `{deviceId, scopes, allowedChannelIds?, ttlDays?, label?}`; token once (201) |
| `DELETE /api/v1/credentials/{id}`          | session, CSRF | Revoke (204)                                                                       |

State-changing requests need the `X-CSRF-Token` header from login or
`/admin/me`; without it they return `403`. Without a valid session they return
`401`. Request bodies are validated strictly: wrong types, unknown fields and
oversized values return `400`. Set `ADMIN_COOKIE_SECURE=true` (the default when
unset) behind TLS; `.env.example` sets `false` only for plain-HTTP local use.

## Channels and messages

A channel is a named, typed place to exchange messages. There are two types:
`chat` (each message is exactly `{"text": "..."}`, 1-2000 characters) and
`json` (any non-null JSON value up to the channel's `maxPayloadBytes`, at most
64 KiB and 32 levels deep). Each channel keeps only its newest
`retentionCount` messages (default 30, maximum 1000); older ones are deleted in
the same statement that stores a new message. Admins manage channels:

| Method and path                      | Needs         | Purpose                                                        |
| ------------------------------------ | ------------- | -------------------------------------------------------------- |
| `POST /api/v1/channels`              | session, CSRF | Create `{type, name, retentionCount?, maxPayloadBytes?}` (201) |
| `GET /api/v1/channels?limit=`        | session       | List channels, newest first (maximum 100)                      |
| `POST /api/v1/channels/{id}/disable` | session, CSRF | Disable a channel; devices lose access, admins can still read  |

Devices use bearer tokens. A token needs the scope **and** the channel must be
assigned to its device (a device with no assigned channels can use none; a
token's own `allowedChannelIds` can narrow further):

| Method and path                                     | Needs                                               | Purpose                                                                    |
| --------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------- |
| `POST /api/v1/channels/{id}/messages`               | bearer, `channel:publish`                           | Publish `{"payload": ...}` (201); returns the stored message               |
| `GET /api/v1/channels/{id}/messages?limit=&before=` | bearer with `channel:read`, **or** an admin session | Newest first; `limit` 1-100 (default 30)                                   |
| `GET .../messages?after=&peek=`                     | bearer with `channel:read`                          | `after`: oldest messages newer than a cursor; `peek=true`: don't mark read |

```sh
curl -sS -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"payload":{"text":"hello"}}' http://127.0.0.1:3000/api/v1/channels/$CHANNEL/messages
curl -sS -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:3000/api/v1/channels/$CHANNEL/messages?limit=10"
```

Pagination is cursor-based: when more messages exist the reply includes
`nextCursor`; pass it as `before` to get the next older page. A channel the
caller may not use returns `404`, the same as one that doesn't exist; a token
missing the scope returns `403`. Admins can read any channel but can't publish.
Messages are bounded storage, not an archive, and aren't written to logs.

**Read receipts.** A bearer-token `GET` counts as the device reading everything
it received (unless `peek=true`). The reply then carries `readers` (each
device's `lastReadCursor` and time) and `devices` (their names); a message sent
by device A is read once another device's `lastReadCursor` reaches its
`cursor`. Only the newest read position per device and channel is stored.

**Who may use which channel.** An admin assigns channels to a _device_
(`PUT /api/v1/devices/{id}/channels/{channelId}`, `DELETE` to remove,
`GET /api/v1/assignments` to list). A device's tokens reach exactly those
channels; a token's optional `allowedChannelIds` can only narrow that set
(empty means all assigned). Changes apply on the next request. Admins can
also edit: `PATCH /api/v1/devices/{id}` (name, status), `PATCH
/api/v1/channels/{id}` (name, retention, payload limit, status; not the type)
and `PATCH /api/v1/credentials/{id}` (label, scopes, narrowing, `ttlDays` to
renew). Tokens carry an optional `label`. The `device:write` scope lets a
device rename itself (`PATCH /api/v1/devices/me`).

**Commut Chat.** Two public pages with a messaging-app interface, no admin
login:

- `/commut-chat` signs in as a device (`POST /api/v1/device/login` with
  `{deviceName, token}`; a wrong name or token gives the same 401). It then
  lists every channel the device is assigned (`GET /api/v1/devices/me/channels`)
  and follows changes.
- `/commut-chat/new` takes any token plus a chat ID, with no sign-in.

Chat names, avatars, colours, nicknames and tokens are kept only in that
browser.

## Live delivery (WebSocket)

REST publishing and history work in every deployment. `LIVE_WEBSOCKET_ENABLED`
defaults to `false` in production and `true` elsewhere. In REST-only mode the
live upgrade returns `404` without authenticating or querying PostgreSQL.
Set `LIVE_WEBSOCKET_ENABLED=true` and restart to enable it. Clients should not
keep retrying a `404`; use REST or ask the operator to enable live delivery.

Devices can receive messages the moment they are published instead of polling.
Connect to `ws://127.0.0.1:3000/api/v1/live` with the same
`Authorization: Bearer <token>` header (a browser can't set it, and any request
carrying an `Origin` header is refused). Every frame is one JSON object with
`"version": 1`. On connect the server sends `hello` (device, heartbeat and frame
limits). The client then sends:

| Frame         | Fields                                     | Reply                                                                   |
| ------------- | ------------------------------------------ | ----------------------------------------------------------------------- |
| `subscribe`   | `requestId`, `channelId`, optional `after` | Missed messages, then `subscribed` (`replayed`, `truncated`)            |
| `unsubscribe` | `requestId`, `channelId`                   | `unsubscribed`                                                          |
| `publish`     | `requestId`, `channelId`, `payload`        | `published` (`messageId`, `cursor`); everyone subscribed gets `message` |
| `ping`        | `requestId`                                | `pong`                                                                  |

Subscribing needs `channel:read` and publishing `channel:publish`, each checked
against the credential's channel allowlist, exactly as over REST. Pass the last
`cursor` you saw as `after` to receive what you missed (up to 100; `truncated`
means fetch the rest from REST history). Replay is sent before `subscribed`, and
nothing is lost or duplicated between replay and live. A publisher also receives
its own message. When a credential is revoked or its device disabled through the
API the connection closes immediately (code 4401); a channel being disabled sends
`subscription.ended`. A revoke done with the `credentials` command is noticed
within 30 seconds. Limits: 5 connections per credential, 50 subscriptions per
connection, 80,000-byte frames, bursts of 30 frames then 10 per second; a client
that falls too far behind is disconnected (1008) and should reconnect and replay.
The periodic credential check can prevent a serverless database from sleeping;
disconnect live clients when not needed.

## Rate limits and proxies

Per process, with `429` and `Retry-After`: admin login 10 attempts then one per
6 seconds per client address; repeated bad bearer tokens 20 then one per 3
seconds per address; publishing 60 then 20 per second per credential. Behind a
reverse proxy, set `TRUST_PROXY_HOPS` (0–5, default 0) only after verifying the
proxy chain and blocking direct access to the origin. REST and WebSocket both
select that hop from the right of `X-Forwarded-For`; client-supplied values to
its left are ignored. Legacy `TRUST_PROXY=true` means exactly one trusted hop.
Do not set both variables.

## Audit trail

Sign-ins (including the reason a sign-in failed), sign-outs, and every change to
admin accounts, devices, credentials and channels are recorded with who did it,
what it was done to, and the client address. Operator commands appear as
`operator`. Passwords, tokens and verifiers are never recorded, and a failed
sign-in for an unknown username does not store the name typed. Admins read it at
`GET /api/v1/audit-events?limit=&before=&action=&prefix=` (newest first, cursor
paging; `prefix=device.` matches every device event) or on the console's Security
page. Entries older than `AUDIT_RETENTION_DAYS` (default 90) are deleted hourly.
A failure to write an audit row never blocks the action itself; it is logged.

## Admin console

A web console for everything above, so routine administration doesn't need
curl or direct database access. It is a React and Tailwind single-page app in
[apps/admin-web/](./apps/admin-web/) that talks only to the public `/api/v1`
API with the admin session cookie. Start the API, then in a second terminal:

```sh
pnpm web:dev        # http://127.0.0.1:5173 (Vite forwards /api to http://127.0.0.1:3000)
```

Sign in with an admin account (see Admin access). Pages:

| Page        | What you can do                                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| Overview    | Service health, counts, credentials expiring within 14 days, and a getting-started checklist                            |
| Devices     | Register and disable devices; issue a credential for one                                                                |
| Credentials | See every credential's permissions, channels, status and last use; filter; revoke                                       |
| Channels    | Create chat and JSON channels (retention, size limit); disable; jump to a channel's messages                            |
| Messages    | Read recent messages and load older pages, with manual refresh by default and optional 5-second refresh in visible tabs |
| Security    | Audit trail of sign-ins and changes, filterable, with older pages; Overview flags failed sign-ins                       |
| Operations  | WebSocket availability, connected devices and subscriptions, PostgreSQL table sizes, and channel/audit retention        |

New tokens are shown once in a dialog that can't be dismissed until you confirm
you saved the token. Destructive actions (disable, revoke) ask for confirmation.
If the server ends your session you are returned to sign-in with a notice.
Set `HUB_API_URL` if the API isn't on `http://127.0.0.1:3000`.
`pnpm web:preview` serves a local-only preview with the same proxy.

### Production

Build with `pnpm web:build`, then run `node apps/api/dist/main.js` with
`NODE_ENV=production` and deployment environment variables. Fastify serves the
built console and the API on the same origin; a missing console build prevents
startup. The HTML has a restrictive CSP and is not cached; hashed assets are
cacheable. Unknown API and asset URLs remain 404.

Terminate TLS at the hosting edge and keep the Node listener behind it.
Production requires secure cookies and `sslmode=verify-full` for remote
PostgreSQL. Apply migrations separately before deploying. Adjust
`DATABASE_CONNECT_TIMEOUT_MS` (500–30,000, default 2,000) only if connection
acquisition or remote cold starts require it; query limits are unchanged.
Use `/api/v1/health` for routine probes and `/api/v1/ready` for release checks.
Run one instance until live fan-out and rate limits can be shared.

`GET /api/v1/admin/operations` requires an admin session and returns a
non-cacheable snapshot. The console refreshes it on demand, lists at most 100
channels, and reports table/index sizes rather than the provider's disk quota.

## Checks

```sh
pnpm format:check
pnpm lint
pnpm build
pnpm test
pnpm test:integration   # Requires PostgreSQL running and migrations applied
pnpm web:test           # Admin console tests (no database or API needed)
pnpm web:build          # Typecheck and production build of the console
```

The integration test inserts a synthetic record in a transaction and rolls it
back. Run it only against a local or CI test database. See the
[migration workflow](./database/README.md) for schema changes.

## Design

- [Roadmap](./communication-hub-roadmap.md)
- [Developer implementation guide](./communication-hub-developer-guide.md)
- [Foundation architecture and protocol draft](./docs/architecture/foundation.md)
- [Architecture decisions](./docs/adr/)
