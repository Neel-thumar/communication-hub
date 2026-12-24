# apps/admin-web/src/lib

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Shared state and helpers used by pages and components.

## Files

### invites.ts

- Does: `inviteLinkStatus` (active, used up, expired, revoked; handles unlimited uses) and role labels.

### auth.tsx

- Exposes: `AuthProvider({ api })`, `useAuth()` (holds `account {id, username, role}`; `login`, `signup`, `googleSignup`, `logout`), `useApi()`.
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

### access.ts, access.test.ts

- Does: Pure helpers for the device-channel relation: `pairKey`, `channelIdsOf`, `deviceIdsOf`, and `effectiveChannelIds` (a token reaches the device's assigned channels, narrowed by its own list; empty means no narrowing).

### useAssign.ts

- Does: Hook that assigns/unassigns a channel for a device through `HubApi`, toasts success or the server's reason, and calls `onChanged`.

### format.test.ts

- Does: Boundary tests for status, expiry window, relative time, and labels.

### audit.ts

- Exposes: `describeAuditEvent` (readable title and badge tone; unknown actions show their raw name; covers device enable/rename/assign/unassign, credential update, channel update/enable and agent room created/claimed/closed), `auditActor`, `auditSubject` (target, readable failure reason, scopes), and `auditFilters` for the Security page.
- Careful: Keep titles in step with `auditActions` in `@hub/domain`.

### crypto.ts, keystore.ts

- Does: `crypto.ts` is the `enc1` envelope (AES-256-GCM via Web Crypto; `generateKey`, `keyIdOf`, `encryptText`/`decryptText`, `encryptJson`/`decryptJson`, `envelopeKeyId`); spec and test vector in `/docs/api#encryption`. `keystore.ts` keeps channel keys in this browser only (`localStorage` key `linkwell:keys:v1` when remembered, in memory otherwise) with `useChannelKey`.
- Careful: Keys must never reach the server, logs or saved chat state. Keep `crypto.ts` byte-compatible with the docs example (`crypto.test.ts` pins the key-id vector `630dcd29`).
