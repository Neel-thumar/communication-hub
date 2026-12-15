# apps/api/src/http

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Shared pieces every HTTP route module uses.

## Files

### context.ts

- Does: `ServerOptions` (the narrow service types `buildServer` accepts), `HttpContext` (what route modules receive), auth helpers `requireAccount` (scopes everything to `auth.account.id`; **members only by default**: an admin gets 403 unless the route passes `allowAdmin: true`, which only `auth.ts` me/logout and `requireAdmin` do) / `requireAdmin` (role admin, else 403) / `requireDevice`, `sendError`, rate-limit helpers, `accountActor(auth)` for audit, shared schema fragments.
- How: `requireAccount(request, reply, {csrf})` (and `requireAdmin`, which adds the role check) reads the `hub_session` cookie and, for state changes, a constant-time match of `X-CSRF-Token`. `requireDevice` checks the bearer token and scope; it peeks the failed-auth limiter before lookup and takes a token only on failure, so successful clients cost nothing. `audit(request, event)` adds the client address and never throws.
- Careful: Read-only mode (`maintenance.read_only` setting) is enforced in `requireAccount`: a member's state-changing request (`csrf: true`) gets 503 with the admin's notice; admins and the auth routes are exempt. Open WebSocket publishing is not covered. `settings` is optional in `ServerOptions` (absent = every flag at its default, as in most unit tests).
- Careful: Services are injected as `Pick` types so tests use fakes. `live` and `audit` are optional; without them nothing is notified or recorded. `agentConnect` is optional too (no service = no `/agent-connect` routes); `RateLimits.agentRooms`/`agentReads` are optional limiters.

### agent-briefing.ts

- Does: `agentInstructions({origin, slot, room, config, link?|token?})`: the markdown an agent reads from its link (with the claim step) or gets back from the claim (with its token filled in): purpose, expiry, copy-ready curl calls, limits, how to work together.
- Careful: Cooperative wording by the owner's decision: no warnings that make agents distrust each other (that advice is on the web page for the person). Never put the watch secret in it.

### dto.ts

- Does: Maps domain objects to the contract DTOs (dates as ISO strings, no verifiers).

### console.ts

- Does: Serves only known SPA pages, the favicon and fingerprinted CSS/JS using `@fastify/static` with automatic serving disabled. HTML has CSP and no-store.
- Careful: Update the route allowlist with console routes (includes the public `/` home, `/login`, `/overview`, `/linkwell-chat`, `/agent-connect`, `/agent-connect/watch` and `/docs*` pages; agent links `/agent-connect/c/<secret>` are an API route, not the SPA). Also serves `/llms.txt` as plain text from the console build root. Never mount the repository as a static root.

### client-address.ts

- Does: Selects a validated address from the right of the proxy chain, or the socket peer when absent/invalid. Shared by HTTP audit/limits and live upgrades.

### logging.ts

- Does: Keeps a constrained diagnostic error code, not exception messages, stacks, arbitrary fields, or request data.
