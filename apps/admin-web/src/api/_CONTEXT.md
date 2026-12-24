# apps/admin-web/src/api

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The only code that talks to the hub over HTTP.

## Files

### client.ts

- Exposes: the `HubApi` interface, `createHttpApi(fetchImpl?)`, `ApiError`, request types, and re-exported contract DTOs.
- Needs: `/api/v1/auth/login|signup|google/signup|me|logout` (all `session: false` except logout), admin-only `/admin/operations`, `/admin/audit-events`, `/admin/accounts` and `/admin/signup-links`. Also `signup`, `listAccounts`, `listSignupLinks`, `createSignupLink`, `revokeSignupLink`.
- How: One `request()` helper sends JSON with `credentials: "same-origin"`, adds `X-CSRF-Token` to every non-GET request when set, maps the server's `{error}` body into `ApiError` (`status` 0 means unreachable), and treats 204 as no body. `status()` probes health and ready separately and never throws.
- Careful: A 401 calls the `onUnauthorized` listeners only for session-backed calls; `login()` and the startup `me()` pass `session: false` so a wrong password or missing session isn't reported as expiry. Never log tokens or request bodies.

### client.test.ts

- Does: Checks CSRF header rules, error mapping, the 401 expiry rules, unsubscribe, query building (messages and audit events), and status probes with a mocked `fetch`.
