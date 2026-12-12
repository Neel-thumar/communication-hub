# database/migrations
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Hold the canonical ordered dbmate migrations.

## Files

### 20261212000100_create_devices.sql

- Does: Creates `public.devices` with generated UUID, active/disabled status, and creation timestamp.
- Careful: This migration is already applied locally. Its down migration drops the table.

### 20261212000200_create_credentials.sql

- Does: Creates `public.credentials` (device FK, 32-byte verifier, non-empty scopes, channel allowlist, mandatory expiry, revoke and last-use timestamps).
- Careful: Stores only the verifier, never the token. Its down migration drops the table.

### 20261212000300_create_admin_auth.sql

- Does: Creates `public.admin_accounts` (unique lowercase username, password hash, status, failed-attempt counter, `locked_until`) and `public.admin_sessions` (account FK, 32-byte verifier, CSRF token, expiry, last-seen, revocation).
- Careful: Sessions are never deleted yet; expired rows stay until a cleanup job exists. Its down migration drops both tables.

### 20261212000400_create_channels_messages.sql

- Does: Creates `public.channels` (type chat/json, unique `lower(name)`, retention 1-1000, payload limit up to 64 KiB, status) and `public.messages` (identity `seq` cursor, device and channel FKs, jsonb payload capped at 64 KiB, index on `(channel_id, seq DESC)`).
- Careful: Message volume is bounded only by the retention the application enforces on insert. Its down migration drops both tables and all messages.

### 20261212000500_create_audit_events.sql

- Does: Creates `public.audit_events` (identity `seq` cursor, action, actor type/id/label, target type/id/label, ip text, jsonb details, `occurred_at`) with indexes for newest-first and per-action listing.
- Careful: Rows are removed by the application's purge job (`AUDIT_RETENTION_DAYS`), not by the database. Never store secrets in `details`. Its down migration drops the table.
