# apps/admin-web/src/lib
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Shared state and helpers used by pages and components.

## Files

### auth.tsx

- Exposes: `AuthProvider({ api })`, `useAuth()`, `useApi()`.
- How: States are loading, unavailable (server unreachable), anonymous (with an optional notice), and authenticated. Restores the session with `api.me()`, keeps the CSRF token inside the api object, and subscribes to `onUnauthorized` to return to sign-in with a notice.
- Careful: `logout` clears local state even if the server call fails.

### toast.tsx

- Exposes: `ToastProvider`, `useToast()` for short success and error messages (5 seconds, `aria-live`).

### useResource.ts

- Exposes: `useResource(load)` returning `{ data, error, loading, reload }`. `reload` has a stable identity for effects such as polling.
- Careful: Pass a stable `load` (`useCallback`). Old data stays visible only while reloading the same `load`; a different `load` (for example another channel) shows nothing until it arrives, which `App.test.tsx` guards. Responses from superseded requests are ignored.

### format.ts

- Exposes: date and relative-time formatting, `credentialStatus` (revoked beats expired; the exact expiry instant counts as expired, as on the server), `expiresSoon` (14 days), scope labels, `formatBytes`.
- Careful: Scope names must match `credentialScopes` in `@hub/domain`; unknown scopes display as-is.

### format.test.ts

- Does: Boundary tests for status, expiry window, relative time, and labels.

### audit.ts

- Exposes: `describeAuditEvent` (readable title and badge tone; unknown actions show their raw name), `auditActor`, `auditSubject` (target, readable failure reason, scopes), and `auditFilters` for the Security page.
- Careful: Keep titles in step with `auditActions` in `@hub/domain`.
