# apps/api/src/http/routes
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: One module per route group; `server.ts` registers them.

## Files

### operations.ts

- Does: Admin-only `GET /api/v1/admin/operations`, uncached, using the injected live and storage snapshot.

### access.ts

- Does: Device-to-channel access. Admin: `GET /assignments`, `PUT|DELETE /devices/:id/channels/:channelId`. Device: `POST /device/login` (`{deviceName, token}`, same 401 for any mismatch, counted by the failed-auth limiter), `GET /devices/me/channels`, `PATCH /devices/me` (rename self, needs `device:write`).
- Careful: Unassigning isn't pushed to open WebSockets; the hub's periodic revalidation applies it. REST checks run per request, so it is immediate there.

### health.ts, devices.ts, credentials.ts, channels.ts, messages.ts, admin.ts, audit.ts

- Does: `health` (`/health`, `/ready`); `devices` (`/devices/me`, list, create, `PATCH /:id` rename/enable/disable, `/:id/disable`); `credentials` (list, issue with `label`, `PATCH /:id` edit/renew, `DELETE /:id`); `channels` (create, list, `PATCH /:id` edit, `/:id/disable`); `messages` (`/channels/:id/messages`: POST by device bearer, GET by bearer else admin cookie; query `limit`, `before`, `after`, `peek`); `admin` (`login`, `me`, `logout`); `audit` (`GET /audit-events`, filters `action`, `prefix`, `limit`, `before`).
- Careful: Every state-changing admin route calls `requireAdmin(..., {csrf: true})` and then `ctx.audit(...)` with `adminActor(auth)`. Revoke/disable routes also call the `live` notifier. A bearer GET counts as a read (read receipts) unless `peek=true`; `after` returns the oldest messages newer than a cursor, for cheap polling. GET messages uses the bearer path whenever an `Authorization` header exists, so a bad token is never rescued by a cookie. The login route is rate limited per address and passes `{ip}` so `AdminAuthService` can audit the real failure reason.
