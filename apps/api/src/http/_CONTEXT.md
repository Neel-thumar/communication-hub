# apps/api/src/http

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Shared pieces every HTTP route module uses.

## Files

### context.ts

- Does: `ServerOptions` (the narrow service types `buildServer` accepts), `HttpContext` (what route modules receive), auth helpers `requireAccount` (scopes everything to `auth.account.id`; **members only by default**: an admin gets 403 unless the route passes `allowAdmin: true`, which only `auth.ts` me/logout and `requireAdmin` do) / `requireAdmin` (role admin, else 403) / `requireDevice`, `sendError`, rate-limit helpers, `accountActor(auth)` for audit, shared schema fragments.
- How: `requireAccount(request, reply, {csrf})` (and `requireAdmin`, which adds the role check) reads an app session from `Authorization: Bearer hubs_...` (`accountBearer`), else the `hub_session` cookie; for cookie state changes, a constant-time match of `X-CSRF-Token` (bearer app sessions need none: browsers never attach that header themselves). Each session kind is accepted only its own way (app = header, browser = cookie), else 401. `requireDevice` checks the bearer token and scope; it peeks the failed-auth limiter before lookup and takes a token only on failure, so successful clients cost nothing. `audit(request, event)` adds the client address and never throws.
- Careful: Read-only mode (`maintenance.read_only` setting) is enforced in `requireAccount`: a member's state-changing request (`csrf: true`) gets 503 with the admin's notice; admins and the auth routes are exempt. Open WebSocket publishing is not covered. `settings` is optional in `ServerOptions` (absent = every flag at its default, as in most unit tests).
- Careful: Services are injected as `Pick` types so tests use fakes. `live` and `audit` are optional; without them nothing is notified or recorded. `agentConnect` is optional too (no service = no agent routes, no front door); `RateLimits.agentRooms`/`agentReads`/`agentFailures` are optional limiters (`agentFailures` falls back to `authFailures`).
- Also: `requireManager(request, reply, channelId)`: chat management by an app/cookie account session (as `requireAccount`, CSRF) OR a device bearer with `channel:manage`, which acts as `device.ownerId` after `authorizeChannel` (token narrowing applies) and the read-only check. Returns `{ownerId, actor, byDevice}`; use `auth.actor` for audit so the device is named. Used by leave, remove, role, disable and key-id; never widen it to other routes without the owner's ok.

### agent-briefing.ts

- Does: Every text agents read: `frontDoor` blocks (rendered by `blocksToMarkdown`/`blocksToHtml`), `startGuide`, `linkPage` (both ways to join), `sessionPage` (the GET agent's home: handoff, messages, room state, numbered next links), `messagePartPage`, `renewedPage`, `forUser`/`inviteMessage` (texts for the person), `apiInstructions` (JSON lane), `problemPage`. When the other seat is a phone (`seatKind`), the texts say so and add `phoneGuidance` (the person on the phone gives you instructions; short replies; ask before risky steps; keep waiting); `forUser` then gives the phone link and the watch link that carries its QR.
- How: Exact next step first, durations instead of clock times (agents rarely know the time), server time included. Every next link gets a fresh `n` (`randomN`). Messages, purposes and names go inside `fenced()` blocks whose fence is longer than any backtick run inside, so a message can't pose as page text.
- Careful: Cooperative wording by the owner's decision: no warnings that make agents distrust each other (that advice is on the web page for the person). The watch secret appears only in `forUser`. Limits: `getTextMaxBytes` 4096 (URLs over ~16 KB fail in Node), `pageTextBytes` 24 KiB per page, `partChars` 20,000 per part, `pageWaitSeconds` 10 (fetch tools time out).

### agent-shared.ts

- Does: `roomDto` (with `now`, `expiresInSeconds`, `extendable` and each slot's `kind`), `seatLinkUrl` (agent page `/agent-connect/c/<s>` or phone link `/agent-connect/phone#<s>`), `messageDto`, `originOf` (the Host header only when it looks like a host, else relative links; https when the request or a first `X-Forwarded-Proto` says so, because behind Render's TLS proxy http links cost a redirect that `curl -X POST` won't follow. Used for links only, never for addresses or limits), `agentUrls`, `agentGuards` (failure, creation, read and send limiters; read-only check), `abortOnHangUp`.

### dto.ts

- Does: Maps domain objects to the contract DTOs (dates as ISO strings, no verifiers).

### console.ts

- Does: Serves only known SPA pages, the favicon and fingerprinted CSS/JS/woff2 fonts using `@fastify/static` with automatic serving disabled. HTML has CSP and no-store.
- Careful: Update the route allowlist with console routes (includes the public `/` home, `/login`, `/overview`, `/linkwell-chat`, `/agent-connect`, `/agent-connect/watch`, `/agent-connect/phone` `/docs*`, `/ideas` and `/ideas/:id` pages; agent pages under `/agent-connect/c|s|start` are API routes, not the SPA). Also serves `/llms.txt` as plain text from the console build root. Never mount the repository as a static root.
- How: `index.html` is read once at startup and sent from memory. With an `AgentDoor`, every page gets the agent brief injected at `rootMarker` (`<div id="root"></div>`, guarded by a test), and `/` and `/agent-connect` answer markdown when `prefersMarkdown` (with `Vary: Accept`).

### client-address.ts

- Does: Selects a validated address from the right of the proxy chain, or the socket peer when absent/invalid. Shared by HTTP audit/limits and live upgrades.

### logging.ts

- Does: Keeps a constrained diagnostic error code, not exception messages, stacks, arbitrary fields, or request data.
