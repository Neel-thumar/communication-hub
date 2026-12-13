# apps/api/src/http
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Shared pieces every HTTP route module uses.

## Files

### context.ts

- Does: `ServerOptions` (the narrow service types `buildServer` accepts), `HttpContext` (what route modules receive), auth helpers `requireAdmin`/`requireDevice`, `sendError`, rate-limit helpers, `adminActor(auth)` for audit, shared schema fragments.
- How: `requireAdmin(request, reply, {csrf})` reads the session cookie and, for state changes, a constant-time match of `X-CSRF-Token`. `requireDevice` checks the bearer token and scope; it peeks the failed-auth limiter before lookup and takes a token only on failure, so successful clients cost nothing. `audit(request, event)` adds the client address and never throws.
- Careful: Services are injected as `Pick` types so tests use fakes. `live` and `audit` are optional; without them nothing is notified or recorded.

### dto.ts

- Does: Maps domain objects to the contract DTOs (dates as ISO strings, no verifiers).

### console.ts

- Does: Serves only known SPA pages, the favicon and fingerprinted CSS/JS using `@fastify/static` with automatic serving disabled. HTML has CSP and no-store.
- Careful: Update the route allowlist with console routes (includes the public `/` home, `/overview`, `/commut-chat` and `/docs*` pages). Also serves `/llms.txt` as plain text from the console build root. Never mount the repository as a static root.

### client-address.ts

- Does: Selects a validated address from the right of the proxy chain, or the socket peer when absent/invalid. Shared by HTTP audit/limits and live upgrades.

### logging.ts

- Does: Keeps a constrained diagnostic error code, not exception messages, stacks, arbitrary fields, or request data.
