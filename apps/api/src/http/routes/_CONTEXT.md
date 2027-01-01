# apps/api/src/http/routes

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: One module per route group; `server.ts` registers them.

## Files

### auth.ts

- Does: `POST /auth/login`, `POST /auth/signup` (invite + username + password; makes a signed-in `user`; a bad invitation is one generic 400 that costs an auth-failure token), `GET /auth/me`, `POST /auth/logout`. Body is `{account:{id,username,role}, csrfToken}`.
- Also: `POST /auth/app-login {username,password,label?}` (same login limiter and checks; returns `{account, token, session, idleTimeoutSeconds}`, no cookie), `GET /auth/app-sessions` (`current` marks the caller), `DELETE /auth/app-sessions/:id` (CSRF for cookies; audited `account.app_session_revoked`). All three allow admins and are not blocked by read-only mode, so a lost phone can always be signed out. `PUT /auth/app-sessions/current/device {deviceId}` (members, app session only; audited `account.app_session_linked`) links the session to its device; disabling that device anywhere then ends the session (done in the repository).

### google.ts

- Does: Sign in / sign up with Google, registered only with `ServerOptions.google`: `GET /auth/google/start?next=join` (302 to Google), `GET /auth/google/callback` (always redirects: a session and `/overview` or `/join`, a new person to `/signup/google`, trouble to `/login?google=cancelled|expired|busy|closed|failed`), `GET|POST /auth/google/signup` (suggested username; make the account).
- How: Two cookies under `/api/v1/auth/google`: `hub_google_flow` (state, nonce, PKCE verifier; Lax because Google's return is cross-site) and `hub_google_signup` (signed ticket, Strict, 15 min). Nothing is stored before the username is chosen. The redirect URI comes from `originOf(request)`; Google only accepts registered ones, so a forged Host gets nowhere.
- Careful: `next` is an enum, never a URL (no open redirect). `signup.enabled` and `signup.google` block new people only and are checked in both the callback and the POST. Shares `createWelcomeChat`, `sessionBody` and `appLoginBody` with `auth.ts`; `googleSignupOpen(ctx)` is also used by `settings.ts` and `app.ts`.
- Apps: `POST /auth/google/app-login {idToken,label?}` (`signed_in` + the app-login body, or `username_needed` + ticket) and `POST /auth/google/app-signup {ticket,username,label?}`. No cookies, app sessions; same limiters and switches. `/capabilities` then has the feature `google-app-login` and `google{serverClientId,signup}`.

### member-invites.ts

- Does: `GET|POST /auth/invites`, `DELETE /auth/invites/:id`: a member's own one-use signup links, up to the `signup.user_invites` setting (0 = off). 403 when off or sign-ups are paused, 409 at the limit. Audited as `signup_link.*`.
- Exposes: `memberInviteLimit(ctx)`, also used by `/capabilities` (feature `user-invites`).

### app.ts

- Does: Native-app routes. Device token: `GET /devices/me/changes?after&wait` (`channel:read`; which channels have messages newer than one global cursor, plus `channelIds`; `wait` 0-25 s long-polls on `changeSignal`; optional `readsAfter` (empty = bootstrap) adds `reads` and `peersVersion` ends a wait when the peers' version changes; a waiting device is held online in `presence`), `POST /devices/me/sign-out` (`device:write`; disables the calling device, `live.deviceDisabled`, audited `device.signed_out` by the device). Public `GET /capabilities` (features incl. `read-events`, `presence`, and `avatars`/`blobs` only when configured; limits from the application constants and the files settings).
- Careful: At most 2 waiting changes requests per credential (in memory); more answer at once. Without `changeSignal` in `ServerOptions` nothing waits and `changes-wait` is not advertised. `onClose` wakes every waiter so shutdown isn't held up. Keep `features` names stable: the mobile app feature-detects on them. The global cursor is a hint: concurrent inserts can commit out of `seq` order, so clients should also check without `after` now and then (documented in llms.txt and the bridge).

### calls.ts

- Does: Peer-to-peer voice and video call signalling for the app, device token only: `POST /channels/:id/calls` (optional body `{media:"audio"|"video", deviceId}`, checked by hand because the body may be absent; needs exactly two members, or one member with another own device in the chat; with two members the other person is rung unless `deviceId` names an own device; guests are never rung; the other phone online and call-ready (`calls=1` poll or a socket that watches `calls`) or else registered for push (rings 45 s), neither busy; 409 `offline`/`busy`), `GET /calls/:id`, `POST /calls/:id/accept|end|connected`, `POST|GET /calls/:id/signals` (offer/answer/ice, long-poll). Registered only with `ServerOptions.calls` and `peers`.
- Careful: Plain HTTP on purpose (production has no WebSocket; nothing stays open after connect, so Render can sleep). No TURN anywhere. `app.ts` ties in: `changes?calls=1` marks the phone call-ready, a ringing call ends the wait and adds `incomingCall`; `/capabilities` adds features `calls`, `video-calls` and `own-device-calls` + `calls{stunServers,signalMaxBytes,...}` when the `calls.enabled` setting is on. `CALL_STUN_SERVERS` (comma-separated `stun:` urls) overrides the default Google STUN servers.

### terminal.ts

- Does: Pairing links for the computer terminal: `POST /terminal/links` (public, 10 at once then one a minute per address, 403 when switched off), `PUT /terminal/links/:id` (phone, `channel:publish`, once), `GET /terminal/links/:id?wait=` (the link's secret as bearer, long-poll). The byte streams are WebSockets in `src/terminal.ts`.
- Careful: A `terminal:host` token may only open its host and stream sockets and call `POST /devices/me/token/refresh` (`devices.ts`). `requireDeviceLogin` has no scope, so it refuses such tokens itself; a new route without a scope must do the same.

### push.ts

- Does: Device token: `GET|PUT|DELETE /devices/me/push`, `POST /devices/me/push/test`, `PUT|DELETE /devices/me/channels/:id/mute`. Registered only with `ServerOptions.push` (a Firebase key is configured).

### files.ts

- Does: Device-token routes: `GET /devices/me/peers` (peers with `online`, `lastSeenAt`, `avatarVersion`, plus `version`); `PUT|DELETE /devices/me/avatar` (`device:write`, raw image body via an `image/*` buffer parser in its own scope, publish limiter keyed `avatar:<device>`), `GET /devices/:id/avatar?v=` (`device:read`; immutable cache when `v` matches, else ETag/304); file relay `POST /channels/:id/blobs {size}` (201 with signed PUT), `POST /blobs/:id/complete`, `GET /blobs/:id` (signed GET link), `POST /blobs/:id/ack`.
- Careful: Photo and file routes exist only when `ServerOptions.avatars`/`blobs` are set (object storage configured). A photo change invalidates the peers cache and wakes the device's chats. File bytes never pass through here: the app talks to the store with the signed links. No audit events (like message publishing).

### admin.ts

- Does: Admin-role-only `GET /admin/accounts`, `GET|POST /admin/signup-links`, `DELETE /admin/signup-links/:id` (revoke). The create reply carries the one-time invitation token.

### members.ts

- Does: `GET /channels/:id/members` (any member), `PATCH .../members/:accountId {role}` and `DELETE .../members/:accountId` (owner only), `POST /channels/:id/leave`. Audited as `channel.member_*`.
- Careful: No "add member" route; people join through invitation links (`invites.ts`).
- Also: leave, remove, role PATCH use `requireManager`, so a device token with `channel:manage` can call them (no CSRF), audited with the device as actor. `channels.ts`: `POST /channels/:id/disable` likewise, plus `PUT /channels/:id/key-id {keyId|null}` (owner; `channel.updated` with `changed:["keyId"]`). `devices.ts`: `POST /devices/me/token/refresh` (`device:write`, 201 `{credential, token}`, audited `credential.refreshed`).

### invites.ts

- Does: Channel-scoped link management (`POST|GET /channels/:id/invites`, `DELETE .../:inviteId`), the joining endpoints (`POST /invites/preview|accept|guest|guest/status`) and owner moderation (requests, guests, blocks).
- Careful: The joining endpoints are public (accept needs the session): every attempt takes a `limits.login` token and a bad link also takes an `authFailures` token and returns one generic 400. A removed guest's device is closed on open sockets with `live.deviceDisabled`. Never put a token into an audit event.

### view.ts

- Does: "View as device" with the account cookie: `GET /devices/:id/session`, `GET|POST /devices/:id/channels/:channelId/messages`. `access.viewAsDevice` builds the principal; POST needs CSRF and uses the publish limiter keyed `view:<deviceId>`. Another account's device is 404.

### agent-connect.ts

- Does: The JSON lane (people's pages and shell agents), under `/api/v1/agent-connect`: `GET config`; `POST rooms {purpose?, seats?:{a?,b?:"agent"|"phone"}}` (a person; both links once); `POST start {name?,purpose?,with?}` (an agent joins as A; `with:"phone"` makes B its person's phone; returns token, invite, watchUrl, `forUser`, sessionUrl, instructions); `POST links/:secret/claim {name?}`; agent bearer `GET room`, `GET messages` (`after`, `limit`, `wait` long-poll), `POST messages` (`?wait&after` waits for the other side's reply; `Idempotency-Key`; 200 + `duplicate` on a retry), `POST invite` (new link for the side that hasn't joined); controller bearer (watch secret OR a phone seat's token, via `controller`) `GET watch/messages`, `POST watch/invite {slot, replace?}` (a phone can't target its own slot), `POST watch/close`, `POST watch/extend` (rooms with a phone).
- How: Registered in its own Fastify scope with lenient body parsers: an empty JSON body is "no body", any other content type (curl -d sends form encoding) is text, and `{"text":...}` sent without a JSON type is still the JSON form (text/plain is taken literally).
- Careful: Bad secrets go through `agentGuards` (own failure limiter) and get one uniform 404 (links) or 401 (tokens); no secret enters the audit trail (`agent_room.created` with `by` and `phone`, `claimed`, `link_renewed` (by agent|watcher|phone), `closed`, `extended`; actor `anonymous`). Creation is refused in read-only mode, when switched off (403) and past `agentRooms` (shared by `rooms` and `start`). Send body limit 7 MiB (escaped JSON); the real cap is the setting, in the service.

### agent-web.ts

- Does: The GET-only lane for web-fetch agents (markdown pages): `/agent-connect/start` (guide + signed ticket, creates nothing), `/agent-connect/start/:ticket?name&purpose` (creates the room, joins as A, shows the handoff), `/agent-connect/c/:secret` (invite page; JSON by `Accept`), `.../c/:secret/join?name`, `/agent-connect/s/:token?after&wait` (inbox), `.../send?after&wait&n&text` (up to 4 KiB), `.../invite`, `.../m/:id?part=N`. Also `prefersMarkdown`, `sendMarkdown` and `createAgentDoor` (the front door used by `console.ts`).
- Careful: Nothing that creates or spends runs on the first pasted link (previews) or on HEAD (Fastify answers HEAD with the GET handler: `headOnly` guards every side-effect route). `n` becomes the idempotency key `get:<n>`, so a repeated send link stores once. Errors are markdown (`page()` maps Input/Forbidden/NotFound errors); 429s stay JSON. Tokens are in paths: keep them out of logs (the logger records only the method). Path params are capped at 100 characters by Fastify, so tickets stay short.

### operations.ts

- Does: Admin-only `GET /api/v1/admin/operations`, uncached, using the injected live and storage snapshot.

### access.ts

- Does: Device-to-channel access. Account (own devices and channels only): `GET /assignments`, `PUT|DELETE /devices/:id/channels/:channelId`. Device: `POST /device/login` (`{deviceName, token}`, same 401 for any mismatch, counted by the failed-auth limiter), `GET /devices/me/channels`, `PATCH /devices/me` (rename self, needs `device:write`).
- Careful: Unassigning isn't pushed to open WebSockets; the hub's periodic revalidation applies it. REST checks run per request, so it is immediate there.

### pairing.ts

- Does: `POST /devices/:id/pairing-code` (session + CSRF, own device) and public `POST /pair` (rate limited by the login limiter, bad codes count as auth failures, one uniform 400). Neither the code nor the token enters the audit trail (`device.pairing_code_created`, `device.paired`).
- Also: `auth.ts` signup creates a "General" chat for the new account (best effort, audited, never fails the signup).

### admin.ts (platform part)

- Does: `GET /admin/accounts` (overviews + defaults), `PATCH|DELETE /admin/accounts/:id`, `POST /admin/accounts/:id/reset-link`, `GET /admin/stats`, `GET /admin/reports`, `POST /admin/reports/:id/resolve` (all `requireAdmin`; changes need CSRF and are audited; the reset secret never enters the audit trail). `auth.ts` adds public `POST /auth/reset`; `members.ts` adds `POST /channels/:id/report`.
- Careful: Own-account and admin-account guards live in `PlatformService`, not here. Deleting or disabling channels calls `live.channelDisabled`.

### health.ts, devices.ts, credentials.ts, channels.ts, messages.ts, admin.ts, audit.ts

- `messages.ts` GET and `members.ts` GET pick the device path for any `Authorization` header EXCEPT an app session (`accountBearer`, `Bearer hubs_...`), which takes the account path.
- `members.ts` GET `/channels/:id/members` also accepts a device bearer token (`channel:read`, `MessageService.authorizeChannel` then `MemberService.listForChannel`): accounts only, guests excluded.
- `channels.ts` PATCH accepts `encrypted` (boolean; owner only through the service); the audit event is `channel.updated` with `changed: ["encrypted"]`.
- `messages.ts` and the view-as-device POST accept optional `replyTo` (uuid, schema-checked; the service checks it belongs to the channel, else 400) and pass it to `MessageService.publish`.

- Does: `health` (`/health`, `/ready`); `devices` (`/devices/me`, list, create, `PATCH /:id` rename/enable/disable, `/:id/disable`); `credentials` (list, issue with `label`, `PATCH /:id` edit/renew, `DELETE /:id`); `channels` (create, list of the account's member channels with its role, `PATCH /:id` edit, `/:id/disable`); `messages` (`/channels/:id/messages`: POST by device bearer, GET by bearer else the owner's account cookie (`readAsOwner`); query `limit`, `before`, `after`, `peek`); `audit` (admin-only `GET /admin/audit-events`, filters `action`, `prefix`, `limit`, `before`).
- Careful: Every state-changing route calls `requireAccount` (or `requireAdmin` for `/admin/*`) with `{csrf: true}` and then `ctx.audit(...)` with `accountActor(auth)`, and passes `auth.account.id` to the service as the owner; never take an owner from the request. Revoke/disable routes also call the `live` notifier. A bearer GET counts as a read (read receipts) unless `peek=true`; `after` returns the oldest messages newer than a cursor, for cheap polling. GET messages uses the bearer path whenever an `Authorization` header exists, so a bad token is never rescued by a cookie. Login and signup are rate limited per address and pass `{ip}` so `AccountService` can audit the real failure reason.

### settings.ts

- Does: `GET /api/v1/public-config` (public: `signupEnabled`, `readOnly`, `notice`, `googleSignIn` (configured), `googleSignup` (open to new people) only), admin-only `GET /api/v1/admin/settings` and `PATCH /api/v1/admin/settings {changes:{key:value}}` (CSRF, all-or-nothing, audited as `settings.changed` with `{key, from, to}` only when something really changed).
- Careful: Flags are read in place by their routes: `signup.enabled` (`auth.ts` signup, 403), `welcome_chat.enabled` (`auth.ts`), `guests.enabled` (`invites.ts` guest join), `pairing.enabled` (`pairing.ts`, both the code creation and `POST /pair`), `agent_connect.*` (read through `AgentConnectService`'s config in `main.ts`), `limits.default_*` (`PlatformService.defaults`), `maintenance.*` (`context.ts`). A new flag = add a definition in `packages/application/src/settings.ts` and read it where it matters.
- Careful: Admins are blocked from every owner-scoped route (devices, channels, credentials, access, invites, view-as-device, pairing, messages by cookie) by `requireAccount`'s default; only `/auth/*` and `/admin/*` accept them.
