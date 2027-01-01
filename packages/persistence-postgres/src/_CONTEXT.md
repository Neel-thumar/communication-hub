# packages/persistence-postgres/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Isolate PostgreSQL details from application operations.

## Files

### access.ts

- Exposes: `PostgresAssignmentRepository` (`assign` is a guarded `INSERT ... SELECT` that inserts nothing unless the device AND channel belong to the owner; `unassign`; `list` capped at 5000; `forDevice` for view-as-device).

### agent-connect.ts

- Exposes: `PostgresAgentRoomRepository`.
- How: `create` inserts the room and both sides in one statement (optionally with side A already joined, for `start`); `claim` is one `UPDATE ... RETURNING` (unclaimed, inside that side's deadline, room open) then a reload; `renewLink` swaps a side's claim hash and deadline (and with `replace` clears its token). `append` locks the room row (`FOR UPDATE`) while checking open + caps, inserts with `ON CONFLICT DO NOTHING` on `(room_id, slot, client_key)`, and moves the counters only if a row was inserted, so caps hold and a raced retry stores once (both proven by a concurrent test). `countActive` skips rooms nobody joined whose links all expired. `extend` moves an open room's end with `GREATEST` (never earlier). `sweep` deletes ended rooms in batches. Each slot has a `kind` (agent|phone; a missing kind is stored as agent).
- Careful: A side's deadline is `COALESCE(slot.claim_expires_at, room.claim_expires_at)`: rows from the first release have no per-side value, and new code keeps writing the room column for the previous release during a deploy. Queries select `seq::text AS seq`, so ORDER BY must name the table column (`m.seq`); a bare `seq` sorts the text alias ("10" before "9").

### members.ts

- Exposes: `PostgresMemberRepository` (`add` is idempotent and only for real channels and active accounts, `list` owner first, `setRole` never touches the owner, `remove` deletes the membership and that account's device attachments in one statement).

### invites.ts

- Exposes: `PostgresInviteRepository`.
- How: `joinAsAccount` and `joinAsGuest` are single data-modifying statements: the link is used up only when the person (or flagged guest device + credential + guest row + attachment, or a pending request) is really created; blocked, full, duplicate, revoked, expired and used-up attempts change nothing. `collectGuest` turns an approved request into a guest once. `removeGuest` and `block` delete, detach, revoke and disable in one statement.
- Careful: A from_join link stores the channel's newest `seq` as the person's history floor. Guest devices are excluded from device, credential and assignment lists (`kind = 'guest'`).

### operations.ts

- Does: `readPostgresStorage` (channels appear with their owner's username, never their name) returns message/audit table plus index sizes and retained message counts for the newest 100 channels (including disabled). Reads only, on demand; reports if more channels exist.

### index.ts

- Exposes: `createPostgresPool`, `checkPostgres`, `PostgresDeviceRepository` (owner-scoped create, findOwned, list, disable, update), `PostgresCredentialRepository` (owner-scoped create, revoke, update, list; authenticate lookup is by token), and `PostgresAccountRepository` (accounts with role, sessions with `kind` browser|app and `label`, `listSessions`/`revokeOwnedSession` scoped by account and kind, signup links, atomic `signUp`).
- How: Parameterized SQL maps rows to domain types. Credential creation is one `INSERT ... SELECT` that succeeds only for an active device. `PostgresDeviceRepository.disable`/`update` end the app sessions linked to a device in the same statement that disables it. `createPersonalInvite` checks the limit, deletes the member's dead unused invites and inserts in one statement. Login failure counting, lock start, and bulk session revocation (`setPassword`) are single statements.
- How: `signUpWithIdentity` makes the account and its Google identity in one statement; a lost race on the identity's primary key rolls the account back and reads as `identity_taken`.
- Careful: `signUp` is one statement (a CTE) so a taken username never burns an invitation; a rare same-name race can still use one. Unknown roles read as `user`. Credential lookups fetch the device's assigned channels joined to the device OWNER's membership (so removing a member cuts their devices off) plus the read-only subset (a guest's own role wins) and per-channel history floors. Readiness requires the devices, `device_channels`, credentials, accounts, account sessions, signup links, channels, messages, and audit_events tables. `recordUse` and `touchSession` skip writes within 5 minutes and 1 minute of the last one. Unknown scopes in rows are dropped, never granted. Verifiers are returned only from the lookup methods.

### files.ts

- Exposes: `PostgresPeerRepository` (`peers`: active devices that can read any of the caller's channels, via `device_channels` + `channel_members` of the device owner; `saveLastSeen` only moves forward), `PostgresAvatarRepository` (`set` returns the replaced photo through a self-join on the pre-update row; `reaches`), `PostgresBlobRepository` (`create` = quota check + insert + recipient snapshot in one statement; `ack` decides "all done" from the pre-statement snapshot; `expired`, `markDeleted`, `purgeDeleted`).
- Careful: `blobs` and `blob_recipients.device_id` have no foreign keys to channels/devices/accounts on purpose (the sweep must still find and delete the object after those rows are gone). Cast `$5::bigint` in `create`: size is compared with `sum(size)` (numeric).

### channels.ts

- Exposes: `PostgresChannelRepository` (`create` also inserts the owner membership; `findForMember`/`listForMember` return the role), `PostgresMessageRepository` and `PostgresReceiptRepository` (re-exported from `index.ts`).
- Also: `PostgresMessageRepository.latest(list)` is one statement: `unnest` of (channel, after) pairs with a `LATERAL ... ORDER BY seq DESC LIMIT 1` per channel (an index probe each on `messages_channel_seq_idx`).
- Replies: `append` stores optional `replyTo`; `existsInChannel(channelId, messageId)` backs the service check. Rows keep `reply_to` after the original is trimmed.
- Channels carry the `encrypted` flag (`update` takes it; owner only).
- Receipts: `markRead` upserts `channel_reads` and writes only when the position advances (each move takes `nextval('channel_read_event_seq')` as `event_seq` and returns true); `readEvents` lists rows with `event_seq` above a cursor (other devices only, cursor counts all; null = current max); `readers` lists up to 100 devices; `deviceNames` maps ids to names.
- How: Channel names are unique per owner on `(owner_id, lower(name))` (`ON CONFLICT` returns null). `append` is one statement: a data-modifying CTE inserts the message and deletes the channel's rows beyond `OFFSET retention - 1`. `recent` pages by the `seq` identity value (returned as the string `cursor`), newest first; `after` returns messages newer than a cursor, oldest first (live replay).
- Careful: Payloads are sent as `JSON.stringify(...)::jsonb` (a bare JS array would be read as a PostgreSQL array). Concurrent publishes can briefly exceed retention by one; the next publish trims.
- Also: `channels.key_id` (public key label); `update` sets it only when `patch.keyId !== undefined`, so `null` clears and omission keeps it.

### audit.ts

- Exposes: `PostgresAuditRepository` (`record`, `list`, `deleteOlderThan`, `terminalBytesSince` for the monthly terminal limit), re-exported from `index.ts`.
- How: `list` filters by exact action or action prefix (`LIKE` with escaped wildcards) and pages by the `seq` identity value; `deleteOlderThan` deletes at most `batchSize` rows through a `seq IN (subselect)`.
- Careful: Details are sent as `JSON.stringify(...)::jsonb`. Inside one transaction `now()` is constant, so order by `seq`, never by time.

### settings.ts

- Exposes: `PostgresSettingsRepository` (`loadAll` joins the changer's username; `saveMany` is one upsert statement from a JSON array, so a batch is atomic).

### platform.ts

- Exposes: `PostgresPlatformRepository`.
- How: `deleteAccount` is ONE statement of chained data-modifying CTEs (foreign keys are checked at its end, so parents and children go together): the person's devices, tokens, channels, messages (including ones their devices sent into other people's channels), memberships, guests and sessions; signup links they made are revoked and kept with `created_by` NULL (accounts that joined through them reference them); invites they made in other people's channels are handed to that channel's owner and revoked. `setStatus` revokes sessions in the same statement; credential lookups join the owner and require `accounts.status = 'active'`, so a suspended owner's tokens stop at once. Limits: a flag/value pair per column so `null` can reset to the default. Device counts (admin overview and quota `usage`) count only active, non-guest devices, so signed-out phones free their slot.
- Careful: Only `role = 'user'` can be deleted. Device counts exclude guest devices. Report listings select no channel name and no message content.

### push.ts

- Exposes: `PostgresPushRepository`. `reachable` repeats the sign-in rule of `findForAuthentication` (active device and owner, attached, member, a working `channel:read` credential for the chat): keep the two in step. `callTarget` skips the caller and guests, and the caller's own account unless `own`. A token is unique and moves to the device that sent it last.

### pairing.ts

- Exposes: `PostgresPairingRepository`. `create` is one `INSERT ... SELECT` that only succeeds for the owner's own active, non-guest device with fewer than 3 open codes; `consume` is one `UPDATE ... RETURNING` (unused, unexpired, device and owner active).
