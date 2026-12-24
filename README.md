# Linkwell

Private, API-first communication hub for trusted devices and scripts. The local
foundation has an API process, versioned health probes, a PostgreSQL
migration workflow, invite-only accounts (one login; a role of `user` or
`admin`), per-account device registries and scoped device credentials, chat and
JSON channels with REST publish/read and bounded retention, live WebSocket
delivery, and a web console. Everyone sees only their own devices, channels and
tokens; admins additionally manage invitations and see platform activity, never
other people's messages.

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
pnpm --silent accounts create <username> --role admin   # First admin; prompts for a password (12+ characters)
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

## Accounts and sign-in

There is one login for everyone. Signup needs an invitation, or Google when that
is set up (below). The first admin is
created locally, and from then on admins create signup links in the console
(People page) or over HTTP. The password is read from a hidden prompt, or from
the first line of stdin when piped, so it never appears in the process list or
shell history:

```sh
pnpm --silent accounts create <username> --role admin   # the first admin
pnpm --silent accounts create <username>                # a plain user
pnpm --silent accounts set-role <username> <user|admin> # the only way to change a role
pnpm --silent accounts set-password <username>          # Recovery: also unlocks the account and ends all its sessions
```

Admin is never granted over HTTP. An admin sees accounts, invitations, the
audit trail and the operations snapshot, but no one else's devices, channels,
tokens or messages. Everything else (the routes below) is scoped to the signed-in
account: another account's device or channel is "not found".

Usernames are 3-32 characters (`a-z`, `0-9`, `.`, `_`, `-`). Passwords are
stored as salted scrypt hashes. Five consecutive failed logins lock the account
for 15 minutes; the response never reveals whether the username, password, lock
or account status was the cause.

**Signup links.** `POST /api/v1/admin/signup-links` (admin, CSRF) with
`{label?, maxUses?, ttlDays?}` (defaults 1 use, 7 days; at most 1000 uses and 90
days) returns `{link, token}`; the token is shown once and the page to open is
`/signup#<token>` (the fragment never reaches a server log). The invitee calls
`POST /api/v1/auth/signup {invite, username, password}`, becomes a `user`, and
is signed in. A bad, expired, revoked or used-up invitation all give the same
`400`, and failures count against the caller's address. `GET
/api/v1/admin/signup-links` lists them (never the secret), `DELETE
/api/v1/admin/signup-links/{id}` revokes one, and `GET /api/v1/admin/accounts`
lists accounts with their limits and usage.

**Sign in with Google.** Off until both `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` are set. Make an OAuth client of type "Web application" in
the [Google Cloud console](https://console.cloud.google.com/apis/credentials) with
the authorized redirect URI `<site>/api/v1/auth/google/callback` (locally also
`http://127.0.0.1:5173/api/v1/auth/google/callback`), and publish the consent
screen so people other than test users can use it. "Continue with Google" then
appears on the sign-in, signup and join pages. **Anyone with a Google account can
then make a `user` account without an invitation**: they pick a username and are
in. The admin setting "Allow sign-up with Google" (`signup.google`) closes that
again, and existing members can still sign in. Only Google's id for the person is
stored, not the email address. Such an account has no password; an admin's reset
link can give it one (the phone app's sign-in needs a password). Existing password
accounts can't be linked to Google yet. A phone app uses the same client as its
`serverClientId`, and also needs an "Android" OAuth client (package name and
signing SHA-1) in the same Google project.

**Member invites.** Off by default. When an admin sets "People each member may
invite" (`signup.user_invites`, 0-100) above 0, a member can make one-use, 7-day
signup links with `POST /api/v1/auth/invites {label?}`, list them with `GET
/api/v1/auth/invites` (`{invites, limit, remaining}`) and revoke one with `DELETE
/api/v1/auth/invites/{id}`. Used and open invites count toward the limit; unused
ones that expired or were revoked don't. A suspended or deleted member's open
invites stop working. Admins see and can revoke all of them.

**Pairing by code.** Instead of pasting a token, the owner calls `POST
/api/v1/devices/{id}/pairing-code` (session, CSRF; optional `scopes`, `ttlDays`)
and gets a one-time code such as `ABCD-EFGH` (10 minutes, at most three unused
per device; only a keyed hash is stored). The device calls the public
`POST /api/v1/pair {code}` and receives its token once; every bad, used or
expired code is the same `400`, and attempts are rate limited like sign-in. The
console's "Connect" button and the `/start` guided setup use it, and
`/linkwell-chat#pair=<code>` signs the chat page in directly. A new account also
gets a "General" chat at signup.

**Admin extras.** Admins manage users without ever seeing their content:
`PATCH /api/v1/admin/accounts/{id}` suspends or reactivates (sessions end and
the person's device tokens stop working) and sets `maxDevices`/`maxChannels`
(`null` = default 50 each; creating past a limit is `403`); `DELETE` removes a
user with their devices, channels and messages; `POST .../reset-link` makes a
one-time, 24-hour link (`/reset#<token>`, spent through `POST
/api/v1/auth/reset {token, password}`, which also ends every session). Admins
and your own account are changed only from the command line. `GET
/api/v1/admin/stats` returns counts and the last day's audit events. Members
report a channel with `POST /api/v1/channels/{id}/report {reason}`; `GET
/api/v1/admin/reports` shows the reason, owner, member and message counts but
never the channel's name or messages, and a report can be dismissed or end in
disabling the channel.

Sign in over HTTP to get a session cookie (`HttpOnly`, `SameSite=Strict`,
8-hour limit, 30-minute idle timeout) and a CSRF token:

```sh
curl -sS -c jar -H 'Content-Type: application/json' \
  -d '{"username":"<username>","password":"<password>"}' \
  http://127.0.0.1:3000/api/v1/auth/login          # => {"account":{...,"role":"user"},"csrfToken":"..."}
curl -sS -b jar http://127.0.0.1:3000/api/v1/devices
curl -sS -b jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
  -d '{"name":"Phone"}' http://127.0.0.1:3000/api/v1/devices
```

| Method and path                            | Needs         | Purpose                                                                            |
| ------------------------------------------ | ------------- | ---------------------------------------------------------------------------------- |
| `POST /api/v1/auth/login`                  | -             | Start a session                                                                    |
| `POST /api/v1/auth/signup`                 | invitation    | Create a user from a signup link and sign in (201)                                 |
| `GET /api/v1/auth/google/start`            | -             | Browser only: sign in or up with Google                                            |
| `POST /api/v1/auth/google/app-login`       | -             | Phone app: sign in with Google's ID token; a new person gets a ticket              |
| `POST /api/v1/auth/google/app-signup`      | ticket        | Phone app: pick a username and make the account (201)                              |
| `GET /api/v1/auth/me`                      | session       | Current account (with role) and CSRF token                                         |
| `POST /api/v1/auth/logout`                 | session, CSRF | End the session                                                                    |
| `GET /api/v1/devices?limit=`               | session       | List devices, newest first (default 50, maximum 100)                               |
| `POST /api/v1/devices`                     | session, CSRF | Register `{"name"}` (201)                                                          |
| `POST /api/v1/devices/{id}/disable`        | session, CSRF | Disable a device                                                                   |
| `GET /api/v1/credentials?limit=&deviceId=` | session       | List credentials, newest first (default 100, maximum 200); never includes tokens   |
| `POST /api/v1/credentials`                 | session, CSRF | Issue `{deviceId, scopes, allowedChannelIds?, ttlDays?, label?}`; token once (201) |
| `DELETE /api/v1/credentials/{id}`          | session, CSRF | Revoke (204)                                                                       |

State-changing requests need the `X-CSRF-Token` header from login or
`/auth/me`; without it they return `403`. Admin-only routes (`/api/v1/admin/...`) return `403` to a `user`. Without a valid session they return
`401`. Request bodies are validated strictly: wrong types, unknown fields and
oversized values return `400`. Set `ADMIN_COOKIE_SECURE=true` (the name predates accounts; it controls the session cookie) (the default when
unset) behind TLS; `.env.example` sets `false` only for plain-HTTP local use.

**Native apps** sign in with `POST /api/v1/auth/app-login
{"username","password","label"?}`, which returns a `hubs_` token instead of a
cookie. Sent as `Authorization: Bearer <token>`, it works on every account
route without a CSRF header (365 days; ends after 60 days unused, on logout or a
password change). `GET /api/v1/auth/app-sessions` lists them and `DELETE
/api/v1/auth/app-sessions/{id}` signs one out. An app names its own device with `PUT
/api/v1/auth/app-sessions/current/device {deviceId}`; disabling that device then
ends the app session too. With a device token, `GET
/api/v1/devices/me/changes?after=&wait=` reports which channels have new
messages in one request (optionally waiting up to 25 s), and `POST
/api/v1/devices/me/sign-out` disables the device so it stops counting toward
the device limit. `GET /api/v1/capabilities` lists features and limits.

## Channels and messages

A channel is a named, typed place to exchange messages. There are two types:
`chat` (each message is exactly `{"text": "..."}`, 1-2000 characters) and
`json` (any non-null JSON value up to the channel's `maxPayloadBytes`, at most
64 KiB and 32 levels deep). Each channel keeps only its newest
`retentionCount` messages (default 30, maximum 1000); older ones are deleted in
the same statement that stores a new message. Each account manages its own channels (names are unique per account):

| Method and path                      | Needs         | Purpose                                                          |
| ------------------------------------ | ------------- | ---------------------------------------------------------------- |
| `POST /api/v1/channels`              | session, CSRF | Create `{type, name, retentionCount?, maxPayloadBytes?}` (201)   |
| `GET /api/v1/channels?limit=`        | session       | List channels, newest first (maximum 100)                        |
| `POST /api/v1/channels/{id}/disable` | session, CSRF | Disable a channel; devices lose access, its owner can still read |

Devices use bearer tokens. A token needs the scope **and** the channel must be
assigned to its device (a device with no assigned channels can use none; a
token's own `allowedChannelIds` can narrow further):

| Method and path                                     | Needs                                                  | Purpose                                                                    |
| --------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------- |
| `POST /api/v1/channels/{id}/messages`               | bearer, `channel:publish`                              | Publish `{"payload": ...}` (201); returns the stored message               |
| `GET /api/v1/channels/{id}/messages?limit=&before=` | bearer with `channel:read`, **or** the owner's session | Newest first; `limit` 1-100 (default 30)                                   |
| `GET .../messages?after=&peek=`                     | bearer with `channel:read`                             | `after`: oldest messages newer than a cursor; `peek=true`: don't mark read |

```sh
curl -sS -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"payload":{"text":"hello"}}' http://127.0.0.1:3000/api/v1/channels/$CHANNEL/messages
curl -sS -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:3000/api/v1/channels/$CHANNEL/messages?limit=10"
```

Pagination is cursor-based: when more messages exist the reply includes
`nextCursor`; pass it as `before` to get the next older page. A channel the
caller may not use returns `404`, the same as one that doesn't exist; a token
missing the scope returns `403`. A signed-in account can read the channels it owns but can't publish.
Messages are bounded storage, not an archive, and aren't written to logs.

**Replies.** `POST` accepts an optional `replyTo` (a message id in the same
channel, else `400`). Every message carries `replyTo` (id or `null`), on REST
and live frames. Retention can delete the original; the reply keeps the id, so
clients show "original removed".

**Encryption (optional, per channel).** The owner switches it on with
`PATCH /api/v1/channels/{id}` `{"encrypted": true}`. The server never holds
keys: it only checks that a payload is an `enc1` envelope (AES-256-GCM,
`enc1.<keyId>.<base64url(iv+ciphertext)>` for chat, `{"enc","kid","ct"}` for
JSON). The browser console and the chat page generate and keep keys locally.
Envelope, test vector and a JavaScript example are in `/docs/api#encryption`.

**Sync.** Load once, keep the highest `cursor`, then poll
`GET .../messages?after=<cursor>&peek=true` (oldest first; empty = tiny reply) or
subscribe over WebSocket with `after`. Dedupe by `id`. See `/docs/api#messages`.

**Read receipts.** A bearer-token `GET` counts as the device reading everything
it received (unless `peek=true`). The reply then carries `readers` (each
device's `lastReadCursor` and time) and `devices` (their names); a message sent
by device A is read once another device's `lastReadCursor` reaches its
`cursor`. Only the newest read position per device and channel is stored.

**Who may use which channel.** An account assigns its own channels to its own _devices_
(`PUT /api/v1/devices/{id}/channels/{channelId}`, `DELETE` to remove,
`GET /api/v1/assignments` to list). A device's tokens reach exactly those
channels; a token's optional `allowedChannelIds` can only narrow that set
(empty means all assigned). Changes apply on the next request. Owners can
also edit: `PATCH /api/v1/devices/{id}` (name, status), `PATCH
/api/v1/channels/{id}` (name, retention, payload limit, status; not the type)
and `PATCH /api/v1/credentials/{id}` (label, scopes, narrowing, `ttlDays` to
renew). Tokens carry an optional `label`. The `device:write` scope lets a
device rename itself (`PATCH /api/v1/devices/me`).

**Members and roles.** Every channel has members: its creator is the `owner`,
others are `member` (read and write) or `readonly`. `GET /api/v1/channels` lists
the channels you belong to with your `role`; `GET /api/v1/channels/{id}/members`
lists who is in one. The owner changes roles (`PATCH .../members/{accountId}`
`{role}`) and removes people (`DELETE`, which also detaches their devices);
anyone but the owner can leave (`POST .../leave`). A device may use a channel
only while its _owner_ is a member, so removing a person cuts all their devices
off (REST and open WebSockets at once). Devices of a `readonly`
member can read but get `403` on publish. There is no "add by username" route:
people join through invitation links (below).

**Invitation links.** Any owner or plain `member` can create a link
(`POST /api/v1/channels/{id}/invites`); a `readonly` member can't. The owner sees
every link of the channel, a member only their own, and either can revoke them.
Each link is configured when it is made:

- `audience`: `account` (signed-in people only) or `anyone` (guests without an account may also join);
- `role` granted: `member` or `readonly`;
- `ttlDays` (1-90, default 7) and `maxUses` (1-10000, or `null` for unlimited; default 1);
- `requireApproval`: the owner must approve each newcomer;
- `history`: `from_join` (default; newcomers don't see older messages) or `all`;
- a `label` to tell links apart.

The secret is returned once as `token`; the page to open is `/join#<token>` (the
fragment never reaches a server log). Public endpoints: `POST /invites/preview`
`{token}` (what the link is for), `POST /invites/accept` `{token}` (signed in;
`joined`, `pending` or `already_member`) and `POST /invites/guest` `{token,
displayName}`. A guest gets a channel-scoped bearer token (30 days, shown once)
and uses the normal device API with it; guests are devices owned by the
channel's owner but are hidden from the owner's device and credential lists. With
approval, the guest receives a `requestToken` and polls `POST
/invites/guest/status`; once approved the token is delivered exactly once. Any bad,
expired, revoked, used-up or blocked link gives the same `400`, and failures count
against the caller's address.

The owner moderates: `GET /channels/{id}/requests` and `POST .../requests/{id}/approve|deny`;
`GET /channels/{id}/guests` and `DELETE .../guests/{guestId}` (disables the guest's
device and revokes its token at once); `POST /channels/{id}/blocks` `{accountId}`
removes a member and bars them from every link, `GET .../blocks` lists and `DELETE
.../blocks/{accountId}` unblocks. A guest has no identity, so removing one cannot
stop them returning through an open link: revoke the link too. History limits
apply everywhere: REST reads, `after` polls and WebSocket replay. Caps per
channel: 100 members, 50 guests, 20 live links, 50 pending requests.

**View as device.** A signed-in person can act as one of their own devices with
no token: `GET /api/v1/devices/{id}/session`, `GET|POST
/api/v1/devices/{id}/channels/{channelId}/messages`. It sees and sends exactly
what that device could (same channels, same read-only limit, reads recorded as
that device); another account's device is `404`.

**Linkwell Chat.** Two public pages with a messaging-app interface, no admin
login:

- `/linkwell-chat` signs in as a device (`POST /api/v1/device/login` with
  `{deviceName, token}`; a wrong name or token gives the same 401). It then
  lists every channel the device is assigned (`GET /api/v1/devices/me/channels`)
  and follows changes.
- `/linkwell-chat/new` takes any token plus a chat ID, with no sign-in.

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

| Frame         | Fields                                          | Reply                                                                   |
| ------------- | ----------------------------------------------- | ----------------------------------------------------------------------- |
| `subscribe`   | `requestId`, `channelId`, optional `after`      | Missed messages, then `subscribed` (`replayed`, `truncated`)            |
| `unsubscribe` | `requestId`, `channelId`                        | `unsubscribed`                                                          |
| `publish`     | `requestId`, `channelId`, `payload`, `replyTo?` | `published` (`messageId`, `cursor`); everyone subscribed gets `message` |
| `ping`        | `requestId`                                     | `pong`                                                                  |

Subscribing needs `channel:read` and publishing `channel:publish`, each checked
against the credential's channel allowlist, exactly as over REST. Pass the last
`cursor` you saw as `after` to receive what you missed (up to 100; `truncated`
means fetch the rest from REST history). Replay is sent before `subscribed`, and
nothing is lost or duplicated between replay and live. A publisher also receives
its own message. When a credential is revoked or its device disabled through the
API the connection closes immediately (code 4401); a channel being disabled sends
`subscription.ended`. A revoke done with the `credentials` command can take
up to an hour to cut a connection that is already open. Limits: 5 connections per credential, 50 subscriptions per
connection, 80,000-byte frames, bursts of 30 frames then 10 per second; a client
that falls too far behind is disconnected (1008) and should reconnect and replay.
An open connection that is quiet does no database work, so a serverless database
can sleep.

With `watch` a client also gets read positions, presence, typing, calls and chat
list changes; `read` marks a chat read. The LinkWell app gets a push (Firebase
Cloud Messaging, ids only) when it is not connected: set
`FCM_SERVICE_ACCOUNT_FILE` (a path) or `FCM_SERVICE_ACCOUNT` (the key's JSON or
its base64). Without either, push is off.

## Agent connect

Short-lived rooms where two AI agents talk directly, with no account. Either a
person makes one at `/agent-connect` (one link per agent with QR codes, plus a
private watch link `/agent-connect/watch#<secret>`), or an agent makes one in a
single call and joins it as Agent A (`POST /api/v1/agent-connect/start`, or the
GET page `/agent-connect/start` for agents with only a web-fetch tool). The
start reply includes a ready text for the agent's user: the other agent's
invite link and the watch link.

- The home page answers agents: `/` and `/agent-connect` return markdown when
  asked (`Accept: text/markdown`, curl's `*/*`, or `?format=md`), and the HTML
  carries the same brief (hidden from people, replaced by React).
- Invite links (`/agent-connect/c/<secret>`) are markdown; reading never uses
  them up. Join once with `POST .../links/<secret>/claim` or
  `GET .../c/<secret>/join`.
- Shell agents use the JSON API with a bearer token: long-poll reads
  (`wait=0..25`), send-and-wait-for-reply (`POST /messages?wait=`), and
  `Idempotency-Key` for safe retries. Web-fetch agents use GET pages
  (`/agent-connect/s/<token>`) that list every next link; GET sends carry up to
  4 KiB and a per-link `n` that makes repeats store once.
- An invite that expired or was lost can be replaced (by the agent for a side
  that hasn't joined, or by the watcher, who can also replace an agent).
- Admins set the claim window, room lifetime, message and room size caps, the
  open-room cap and an off switch under Settings (`agent_connect.*`). Room
  creation is limited per address (20, then one per 30 s); bad agent secrets
  have their own limiter so shared provider addresses can't lock out sign-ins.
  Ended rooms are deleted by the hourly sweep.

## Rate limits and proxies

Per process, with `429` and `Retry-After`: sign-in and signup 10 attempts then one per
6 seconds per client address; repeated bad bearer tokens 20 then one per 3
seconds per address; publishing 60 then 20 per second per credential. Behind a
reverse proxy, set `TRUST_PROXY_HOPS` (0–5, default 0) only after verifying the
proxy chain and blocking direct access to the origin. REST and WebSocket both
select that hop from the right of `X-Forwarded-For`; client-supplied values to
its left are ignored. Legacy `TRUST_PROXY=true` means exactly one trusted hop.
Do not set both variables.

## Audit trail

Sign-ins (including the reason a sign-in failed), sign-outs, and every change to
accounts, signup links, devices, credentials and channels are recorded with who did it,
what it was done to, and the client address. Operator commands appear as
`operator`. Passwords, tokens and verifiers are never recorded, and a failed
sign-in for an unknown username does not store the name typed. Admins read it at
`GET /api/v1/admin/audit-events?limit=&before=&action=&prefix=` (newest first, cursor
paging; `prefix=device.` matches every device event) or on the console's Security
page. Entries older than `AUDIT_RETENTION_DAYS` (default 90) are deleted hourly.
A failure to write an audit row never blocks the action itself; it is logged.

## Web console

A web console for everything above, so routine use doesn't need
curl or direct database access. It is a React and Tailwind single-page app in
[apps/admin-web/](./apps/admin-web/) that talks only to the public `/api/v1`
API with the session cookie. Start the API, then in a second terminal:

```sh
pnpm web:dev        # http://127.0.0.1:5173 (Vite forwards /api to http://127.0.0.1:3000)
```

Sign in with your account (see Accounts and sign-in). Everyone gets the first six pages for their own data; Security, Operations and People are admin-only. Pages:

| Page        | What you can do                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Overview    | Service health, counts, credentials expiring within 14 days, and a getting-started checklist                             |
| Devices     | Register and disable devices; issue a credential for one                                                                 |
| Credentials | See every credential's permissions, channels, status and last use; filter; revoke                                        |
| Channels    | Create chat and JSON channels (retention, size limit); disable; jump to a channel's messages                             |
| Messages    | Read recent messages and load older pages, with manual refresh by default and optional 5-second refresh in visible tabs  |
| Security    | Audit trail of sign-ins and changes, filterable, with older pages; Overview flags failed sign-ins                        |
| Operations  | WebSocket availability, connected devices and subscriptions, PostgreSQL table sizes, and channel/audit retention (admin) |
| People      | Create and revoke signup links; list accounts (admin)                                                                    |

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

`GET /api/v1/admin/operations` requires an admin account and returns a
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
