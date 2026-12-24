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

### 20261213000100_create_channel_reads.sql

- Does: Creates `public.channel_reads` (channel and device FKs, primary key `(channel_id, device_id)`, `last_read_seq`, `last_read_at`): the newest message each device has fetched.
- Careful: A message is "read" once another device's `last_read_seq` reaches its `seq`; retention deleting old messages doesn't affect this. Its down migration drops the table.

### 20261213000200_device_access.sql

- Does: Creates `public.device_channels` (device and channel FKs, primary key `(device_id, channel_id)`) and adds `credentials.label` (1-60 chars). Backfills assignments from every existing token's `allowed_channel_ids`.
- Careful: Tokens with an empty list now reach all channels assigned to their device. Its down migration drops the table and column.

### 20261213000500_channel_invites.sql

- Does: Adds `devices.kind` (device|guest), `channel_members.history_from_seq`, and the tables `channel_invites`, `channel_guests`, `channel_join_requests` (one pending account request per channel) and `channel_blocks`.
- Careful: Additive, safe on Neon. A guest is a device owned by the channel owner; its role and history floor live in `channel_guests`.

### 20261213000400_channel_members.sql

- Does: Creates `channel_members` (channel, account, role owner|member|readonly, joined_at; one owner per channel via a partial unique index) and backfills each channel's owner.
- Careful: A device may use a channel only while its owner is a member; removing a member must also delete their `device_channels` rows (done in one statement by the repository). Down drops the table.

### 20261213000300_accounts.sql

- Does: Renames `admin_accounts`/`admin_sessions` to `accounts` (new `role` user|admin, existing rows become admin, `invited_via`) and `account_sessions` (`account_id`); adds `owner_id` (NOT NULL, FK) to `devices` and `channels`; makes channel names unique per owner; changes the audit actor type `admin` to `account`; creates `signup_links` (verifier, max uses, use count, expiry, revoke).
- Careful: Deliberately TRUNCATES messages, reads, assignments, credentials, channels, devices and audit events (test data) so `owner_id` can be NOT NULL. Accounts and sessions survive. The down path fails if two owners share a channel name.

### 20261213000600_message_reply_to.sql

- Does: Adds nullable `messages.reply_to uuid` (the answered message's public `id`).
- Careful: No foreign key on purpose: retention deletes old rows and the reply must keep its pointer. Additive, safe on Neon. Down drops the column.

### 20261213000700_channel_encrypted.sql

- Does: Adds `channels.encrypted boolean NOT NULL DEFAULT false`.
- Careful: A client hint plus the envelope check on publish; the server holds no keys. Additive, safe on Neon. Down drops the column.

### 20261213000800_admin_extras.sql

- Does: `accounts.max_devices`/`max_channels` (NULL = default), `password_reset_links` (verifier only, single use, cascades with the account), `channel_reports` (reason up to 500 chars, one OPEN report per person and channel, cascades with the channel).
- Careful: Additive, safe on Neon. Down drops all three.

### 20261213000900_device_pairing.sql

- Does: `pairing_codes` (keyed hash of the code, owner, device, scopes, ttl, expiry, used_at); cascades with the account and the device.
- Careful: Additive, safe on Neon. Down drops the table.

### 20261214000100_app_settings.sql

- Does: `app_settings(key, value jsonb, updated_at, updated_by)` seeded with today's behaviour (sign-up, guests, pairing, welcome chat on; default limits 50; read-only off).
- Careful: Additive, safe on Neon. Keys are validated by the application, not the table, so new flags need no migration. Down drops the table.

### 20261215000100_agent_rooms.sql

- Does: `agent_rooms` (purpose up to 500 chars, watch hash, claim and room expiry, closed_at, bytes_used, message_count), `agent_room_slots` (room, slot a|b, claim hash, token hash, name, claimed_at) and `agent_room_messages` (identity `seq`, slot, text body); slots and messages cascade with the room.
- Careful: Additive, safe on Neon. No account or device foreign keys: rooms are anonymous. Down drops all three.

### 20261217000100_agent_connect_invites.sql

- Does: `agent_room_slots.claim_expires_at` (per-side claim deadline, backfilled from the room) and `agent_room_messages.client_key` with a partial unique index on `(room_id, slot, client_key)` (idempotent sends).
- Careful: Additive only, so the previous release keeps working between migrate and deploy; the room's `claim_expires_at` stays as the fallback. Down drops the index and both columns.

### 20261219000100_agent_room_seat_kinds.sql

- Does: `agent_room_slots.kind` (`agent` default | `phone`, CHECK).
- Careful: Additive only: the previous release keeps writing agent seats through the default. Down drops the column.

### 20261219000200_reads_presence_files.sql

- Does: `channel_read_event_seq` + `channel_reads.event_seq` (partial index) for read events; `devices.last_seen_at` and `avatar_key|type|bytes|updated_at` (profile photo); `blobs` (file relay: channel, uploader, owner, object key, size, pending|ready, upload and file expiry, `deleted_at` tombstone) and `blob_recipients` (blob, device, acked_at).
- Careful: Additive only. `blobs` has no foreign keys on purpose (the sweep must outlive deleted channels/devices/accounts to delete the stored object). Down drops all of it.

### 20261218000100_app_sessions.sql

- Does: `account_sessions.kind` (`browser` default | `app`, CHECK) and `label` (1-60 chars or NULL), plus partial index `account_sessions_app_idx (account_id, created_at DESC) WHERE kind = 'app'` for listing an account's app sign-ins.
- Careful: Additive only: the previous release keeps writing `browser` rows through the default. Down drops the index and both columns.

### 20261220000100_channel_key_id.sql

- Does: `channels.key_id` text NULL, CHECK 8 lowercase hex: the public id of the chat's current key (never the key).
- Careful: Additive only (previous release ignores it). Down drops the column.


### 20261223000100_user_invites_session_device.sql

- Does: `signup_links.personal` (made by a member) with a partial index, `signup_links.created_by` nullable (its account can be deleted), `account_sessions.device_id` (the phone an app session runs on, SET NULL on delete) with a partial index.
- Careful: Safe for the previous release. Down gives ownerless links to the oldest admin before restoring NOT NULL.

### 20261224000100_account_identities.sql

- Does: `account_identities` (provider + subject is the key; cascades with its account): which Google person owns which account. No email is stored.
- Careful: Additive only (previous release ignores it). Down makes Google-only accounts unreachable until a reset link sets a password.

### 20261223000200_push_tokens.sql

- Does: `push_tokens` (one FCM token per device, unique) and `channel_mutes` (device, channel, `muted_until` NULL = until unmuted); both cascade with the device and channel.
- Careful: Additive only (previous release ignores it). Down drops both.
