# apps/api/src/http/routes
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: One module per route group; `server.ts` registers them.

## Files

### operations.ts

- Does: Admin-only `GET /api/v1/admin/operations`, uncached, using the injected live and storage snapshot.

### health.ts, devices.ts, credentials.ts, channels.ts, messages.ts, admin.ts, audit.ts

- Does: `health` (`/health`, `/ready`); `devices` (`/devices/me`, list, create, `/:id/disable`); `credentials` (list, issue, `DELETE /:id`); `channels` (create, list, `/:id/disable`); `messages` (`/channels/:id/messages`: POST by device bearer, GET by bearer else admin cookie); `admin` (`login`, `me`, `logout`); `audit` (`GET /audit-events`, filters `action`, `prefix`, `limit`, `before`).
- Careful: Every state-changing admin route calls `requireAdmin(..., {csrf: true})` and then `ctx.audit(...)` with `adminActor(auth)`. Revoke/disable routes also call the `live` notifier. GET messages uses the bearer path whenever an `Authorization` header exists, so a bad token is never rescued by a cookie. The login route is rate limited per address and passes `{ip}` so `AdminAuthService` can audit the real failure reason.
