# packages/application/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Define device, credential, and admin operations independently of PostgreSQL and Fastify.

## Files

### index.ts

- Exposes: `DeviceRepository`, `DeviceRegistry` (register, get, list, disable), `DeviceInputError`; re-exports `admin.ts`, `channels.ts`, `credentials.ts`, and the error classes.
- Does: Trims and validates names, bounds list limits (default 50, maximum 100), and normalizes UUIDs before calling storage.
- Careful: Missing devices are `null`; disable keeps the record. `update` renames and/or enables/disables.
- Also: `ChannelService.update` edits name, limits, status (type is fixed); a taken name is a 400.

### access.ts

- Exposes: `AccessService` (`assign`, `unassign`, `list`, `channelsFor(auth)`) and the `AssignmentRepository` port.
- Careful: `channelsFor` returns only active channels in the principal's effective list. Missing device/channel and missing assignment are `NotFoundError`.

### credentials.ts

- Exposes: `CredentialService` (`issue`, `revoke`, `authenticate`, `list` with an optional device filter; default 100, maximum 200), the `CredentialRepository` and `CredentialSecrets` ports, `CredentialInputError`.
- How: Token is `hubt_<credential id without dashes>.<43-char secret>`; the ID selects the row and only the secret is verified. Lifetime defaults to 90 days, maximum 365.
- Also: `issue`/`update` take a `label` (1-60 chars); `update` changes scopes, channel narrowing, label or restarts the lifetime (`ttlDays`) and fails for revoked tokens. `authenticate` returns the principal with `credential.allowedChannelIds` = assigned channels narrowed by the token's own list.
- Careful: `authenticate` returns `null` for malformed, unknown, wrong, expired, revoked, and disabled-device cases alike. Raw secrets exist only in the `issue` return value.

### admin.ts

- Exposes: `AdminAuthService` (`createAdmin`, `setPassword`, `login(username, password, {ip})`, `authenticate`, `logout`; optional 5th constructor arg `audit`), the `AdminRepository` and `PasswordHasher` ports, `AdminInputError`, and the session and lockout constants.
- How: Session token is `hubs_<session id>.<secret>`, verified like device tokens. Session limits: 8 hours absolute, 30 minutes idle. Five failures lock the account for 15 minutes.
- Careful: `login` is `null` for every failure and always spends one hash verification (a dummy hash for unknown users) so timing doesn't reveal usernames. A locked account is not re-counted. `setPassword` revokes all sessions. The audit trail records the real failure reason (`unknown_user`, `bad_password`, `account_locked`, `account_disabled`) but never the attempted username for unknown accounts (a typo may be a password).

### channels.ts

- Exposes: `ChannelService` (create, list, disable), `MessageService` (`publish`, `readAsDevice`, `readAsAdmin`, `authorizeChannel`, `replayAsDevice`), the `MessageEvents` port, the `ChannelRepository`, `MessageRepository` and `ReceiptRepository` ports, and the limit constants.
- How: A device needs the scope first (403), then the channel in its credential's `allowedChannelIds`, then an active channel; the last two failures are both `NotFoundError`. Chat payloads must be exactly `{text}` (trimmed, 1-2000 characters). JSON payloads must be non-null, at most 32 levels deep (checked iteratively) and within the channel's UTF-8 byte limit. Pages fetch `limit + 1` rows to compute `nextCursor`.
- Read receipts: an optional 4th constructor arg `receipts`. A device read (not `before`, not `peek`) moves that device's read position to the newest message it received, then returns `readers` and device `names`. Receipt failures are swallowed so a read never fails. `after` returns the oldest `limit` messages newer than the cursor (listed newest first, `nextCursor` null).
- Careful: `MessageEvents.messagePublished` announces stored messages to the live hub; a throwing listener is swallowed so it never fails a publish. `replayAsDevice` returns messages after a cursor (up to `replayLimit` 100, with a truncated flag). An empty `allowedChannelIds` grants no channels. Admins read any channel (even disabled) but never publish. Retention itself is applied by the repository's `append`.

### errors.ts

- Exposes: `InputError` (400), `NotFoundError` (404), and `ForbiddenError` (403); the HTTP edge maps them.

### uuid.ts

- Exposes: `normalizeUuid` (lowercase or `null`), shared by the services.

### rate-limit.ts

- Exposes: `TokenBucketLimiter` (`take`, `peek`, `penalize`) with an injectable clock.
- Careful: Memory is bounded (idle full buckets are evicted). Counts are per process.

### audit.ts

- Exposes: `AuditService` (`record`, `list`, `purge`), the `AuditRepository` port, `NewAuditEvent`, `sanitizeDetails`, limits and `defaultAuditRetentionDays` (90).
- How: `record` validates the action against `auditActions` (domain), sanitizes details, and stores. `list` pages newest first by an opaque numeric cursor (`limit` 1-200, default 50). `purge` deletes in batches of 1000 older than the retention.
- Careful: `record` never throws (a lost audit row must not undo the action; failures are logged). `sanitizeDetails` drops secret-looking keys (token, secret, password, ...), clips text, allows one nested level and caps total size. Never put secrets in details anyway.
