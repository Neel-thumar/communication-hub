# apps/api/test
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Verify API behavior without a database.

## Files

- Production checks cover secure configuration, SPA deep links/headers, non-public paths, log omission, admin-only Operations, and REST-only mode.

### google.test.mjs

- Does: Google sign-in end to end with the real `AccountService`, an in-memory repository and a pretend Google (`fetch`): new and returning people, PKCE, cookies, bad state, ID tokens for someone else, switches, suspended accounts, forged tickets, not configured. Phone app routes with really signed ID tokens: forged/foreign/expired ones, key rotation, outage, limits, capabilities.

### config.test.mjs, server.test.mjs

- Does: Exercise config validation (pepper, cookie flag) and the HTTP surface with Fastify injection and fake services: probes, `devices/me`, admin login cookie and strict body validation, cookie parsing, CSRF on every state-changing route, device list bounds, credential list, issue and revoke, logout, channel management, error mapping (400/403/404), device publish and read, the bearer-versus-cookie rule for reading messages, the `after`/`peek` query options, admin edit routes (CSRF, audit), assignments, device login (uniform failure), device self-rename, and credential labels.

### app.test.mjs

- Does: Native-app routes with fakes: `app-login` (token, no cookie, strict body), app bearer without CSRF vs cookie with CSRF, each session kind only its own way, message reads with an app token taking the account path, app-session list/revoke/audit, logout, `devices/me/changes` (scope, query validation, 25 s cap, two waits per credential), sign-out (scope, disable, live cut, audit), `/capabilities`.

### limits.test.mjs

- Does: Checks the per-address login limit and `Retry-After`, the failed-auth limiter (successes are free), the per-credential publish limit, and that a limited attempt never reaches the check.

### terminal.test.mjs

- Does: The terminal relay with real `ws` clients and a fake computer: links, order and size of frames, back-pressure, who may open what, late or missing computers, limits, instant cuts, and that a `terminal:host` token opens nothing else.

### live.test.mjs

- Does: Real `ws` clients on an ephemeral port: REST-only rejection without authentication, upgrade failures (401/403/404/429, browser `Origin`), subscribe/publish/replay, instant close on REST revocation, revalidation, connection cap, clean shutdown.

### server.test.mjs (accounts)

- Also: Admin-role matrix (401 without a session, 403 for `user`, ok for `admin`) over every `/admin/*` route; owner scoping for 16 routes (services always receive the caller's own account id); signup and signup-link routes.

### server.test.mjs (membership)

- Also: Member routes (401, CSRF, caller id first, strict role body, audit, error mapping) and view-as-device routes (404 for a foreign device, forwarding of the principal, CSRF on POST, per-device publish limit, `readOnly` flags).

### invites.test.mjs

- Does: Invite routes with a mocked `invites` service: auth/CSRF matrix, caller id first, strict schemas, error mapping, DTOs without secrets, audits (no tokens), guest join statuses, `live.deviceDisabled` on guest removal, and the public routes' rate-limit and generic-400 behaviour.

### audit.test.mjs

- Does: Every state-changing admin route records one event with the admin actor and client address and no token; rejected requests record nothing; the list route is admin-only and passes filters and cursor; malformed queries are 400.

### settings.test.mjs

- Does: With an in-memory settings repository: admins get 403 on every owner-scoped route but still use `/auth/me`, logout and `/admin/*`; settings routes are admin-only, CSRF-protected, validated all-or-nothing and audited only on a real change; `signup.enabled` off is 403 before the invitation is touched; read-only mode returns 503 with the notice for members' changes but not reads, admins or sign-out.
- Careful: `audit.test.mjs` now acts as a member (`hubs_user`) for device/credential/channel actions, because admins cannot do those.

### agent-connect.test.mjs

- Does: Both lanes over the real `AgentConnectService` with the in-memory repository (`packages/application/test/agent-rooms-memory.mjs`). JSON: person flow, `start`, lenient bodies (no body, empty JSON, curl -d form encoding), send-and-wait, `Idempotency-Key`, renew/replace, bad input, long-poll wake-up, switched off, creation and failure limiters (agent failures never touch `authFailures`). Front door (temp console dir): hidden brief in HTML, markdown negotiation, Host header not reflected, `rootMarker` still in `index.html`. GET lane: tickets (HEAD creates nothing), join, send/check (repeat stores once, fresh links, waits for reply, markdown errors), fenced messages, long messages in parts, renewal.
