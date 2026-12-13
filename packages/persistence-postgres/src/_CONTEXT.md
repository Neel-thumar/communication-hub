# packages/persistence-postgres/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Isolate PostgreSQL details from application operations.

## Files

### access.ts

- Exposes: `PostgresAssignmentRepository` (`assign` is a guarded `INSERT ... SELECT` so unknown ids insert nothing; `unassign`; `list` capped at 5000).

### operations.ts

- Does: `readPostgresStorage` returns message/audit table plus index sizes and retained message counts for the newest 100 channels (including disabled). Reads only, on demand; reports if more channels exist.

### index.ts

- Exposes: `createPostgresPool`, `checkPostgres`, `PostgresDeviceRepository` (create, find, list, disable), `PostgresCredentialRepository` (create, authenticate lookup, revoke, record use, list), and `PostgresAdminRepository`.
- How: Parameterized SQL maps rows to domain types. Credential creation is one `INSERT ... SELECT` that succeeds only for an active device. Login failure counting, lock start, and bulk session revocation (`setPassword`) are single statements.
- Careful: Credential lookups also fetch the device's assigned channel ids. Readiness requires the devices, `device_channels`, credentials, admin accounts, sessions, channels, messages, and audit_events tables. `recordUse` and `touchSession` skip writes within 5 minutes and 1 minute of the last one. Unknown scopes in rows are dropped, never granted. Verifiers are returned only from the lookup methods.

### channels.ts

- Exposes: `PostgresChannelRepository`, `PostgresMessageRepository` and `PostgresReceiptRepository` (re-exported from `index.ts`).
- Receipts: `markRead` upserts `channel_reads` and writes only when the position advances; `readers` lists up to 100 devices; `deviceNames` maps ids to names.
- How: Channel names are unique on `lower(name)` (`ON CONFLICT` returns null). `append` is one statement: a data-modifying CTE inserts the message and deletes the channel's rows beyond `OFFSET retention - 1`. `recent` pages by the `seq` identity value (returned as the string `cursor`), newest first; `after` returns messages newer than a cursor, oldest first (live replay).
- Careful: Payloads are sent as `JSON.stringify(...)::jsonb` (a bare JS array would be read as a PostgreSQL array). Concurrent publishes can briefly exceed retention by one; the next publish trims.

### audit.ts

- Exposes: `PostgresAuditRepository` (`record`, `list`, `deleteOlderThan`), re-exported from `index.ts`.
- How: `list` filters by exact action or action prefix (`LIKE` with escaped wildcards) and pages by the `seq` identity value; `deleteOlderThan` deletes at most `batchSize` rows through a `seq IN (subselect)`.
- Careful: Details are sent as `JSON.stringify(...)::jsonb`. Inside one transaction `now()` is constant, so order by `seq`, never by time.
