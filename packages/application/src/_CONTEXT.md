# packages/application/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Define device, credential, and admin operations independently of PostgreSQL and Fastify.

## Files

### index.ts

- Exposes: `DeviceRepository`, `DeviceRegistry` (register, get, list, disable; every method takes `ownerId` first and another owner's device is "not found"), `DeviceInputError`; re-exports `admin.ts`, `channels.ts`, `credentials.ts`, and the error classes.
- Does: Trims and validates names, bounds list limits (default 50, maximum 100), and normalizes UUIDs before calling storage.
- Careful: Missing devices are `null`; disable keeps the record. `update` renames and/or enables/disables; re-enabling a disabled device calls `assertRoom`, because only active devices count toward the limit.
- Also: `ChannelService.update` edits name, limits, status (type is fixed); a taken name is a 400.

### access.ts

- Exposes: `AccessService` (`assign`, `unassign`, `list`, all with `ownerId` first; `channelsFor(auth)` for a device) and the `AssignmentRepository` port.
- Also: `viewAsDevice(accountId, deviceId)` builds a session principal (scopes device:read, channel:read, channel:publish; effective channels and read-only ids from `forDevice`) for "view as device"; null unless the device is theirs and active.
- Careful: A device may be attached to any channel its owner is a MEMBER of (checked in SQL, not only channels they own). `channelsFor` returns only active channels in the principal's effective list. Missing device/channel and missing assignment are `NotFoundError`.

### agent-connect.ts

- Exposes: `AgentConnectService` (`create` for a person (with `seats`), `start` for an agent that joins as "a" (with `with`), `startTicket`/`checkStartTicket`, `inspectLink`, `claim`, `authenticate`, `watch`, `controller`, `extend`, `renewLink`, `send`, `read`, `message`, `close`, `sweep`, `settings`), the `AgentRoomRepository` port, `RoomSignal`, `roomStatus`, `peerSlot`, `seatKind`, `hasPhoneSeat`, `AgentSeatKind`, `AgentController`, `utf8Bytes`, `agentConnectLimits`, `AgentConnectConfig`.
- How: Seats are `agent` or `phone`. A room with a phone seat lives `phoneLifetimeMinutes` and `extend` sets its end that far from now (never earlier; two-agent rooms refuse). `controller(secret)` accepts the watch secret or a phone seat's token (never an agent's), so the phone controls the room like the watch link; `renewLink(..., {bySlot})` stops a phone renewing or replacing itself.
- How: Secrets are `lwl_` (link), `lwa_` (agent token), `lww_` (watch) + 43 base64url chars; a wrong prefix or shape is refused before any lookup; only `createVerifier` hashes are stored. Start tickets (`lws_<exp>.<16>.<32>`) are stateless HMAC-signed and expire in 30 min; nothing is stored until one is used. Each side has its own claim deadline, capped by the room's end.
- How: `read` subscribes to `RoomSignal` BEFORE each query, so nothing landing in between is missed. A plain wait ends on any room change (message, join, renewal, close); with `waitFor` only a message from that side ends it (send-and-wait). Pages stop at `maxBytes` (default 2 MiB, always at least one message).
- How: `send` with an `idempotencyKey` stores `key:digest(text)`: the same key and text returns the first message (`duplicate`), a different text is a new message. `renewLink`: an agent may renew only an unclaimed side; the watcher may also `replace` a joined agent (its token dies).
- Careful: Message size is counted in UTF-8 bytes; NUL is refused (PostgreSQL text can't hold it). A closed room is still readable until it expires; an expired one is gone (401). `RoomSignal` is in memory, per process.

### credentials.ts

- Exposes: `CredentialService` (`issue` with `ownerId`, `revoke(ownerId, id)`, `authenticate` (token only), `list(ownerId, ...)` with an optional device filter; default 100, maximum 200), the `CredentialRepository` and `CredentialSecrets` ports, `CredentialInputError`.
- How: Token is `hubt_<credential id without dashes>.<43-char secret>`; the ID selects the row and only the secret is verified. Lifetime defaults to 90 days, maximum 365.
- Also: `issue`/`update` take a `label` (1-60 chars); `update` changes scopes, channel narrowing, label or restarts the lifetime (`ttlDays`) and fails for revoked tokens. `authenticate` returns the principal with `credential.allowedChannelIds` = assigned channels narrowed by the token's own list.
- Careful: `authenticate` returns `null` for malformed, unknown, wrong, expired, revoked, and disabled-device cases alike. Raw secrets exist only in the `issue` return value.
- Also: `refresh(ownerId, credentialId)` issues a token with the same device, scopes, label, STORED channel narrowing (read from the repository list, not the effective list) and lifetime, then cuts the old token to `refreshGraceMs` (10 min) so a lost reply cannot lock a device out.

### pairing.ts

- Does: `PairingService`: `create(ownerId, deviceId, {scopes?, ttlDays?})` makes an 8-character code (alphabet without 0/O/1/I/L, shown `ABCD-EFGH`, 10 minutes, at most 3 unused per device); `redeem(code)` spends it and issues a token through `CredentialService.issue`. Null for any bad, used or expired code.
- Careful: Only a keyed hash (`createVerifier`) of the code is stored. A code is burned even if issuing then fails.

### platform.ts

- Does: `PlatformService` (admin side beyond signup): `list` (accounts with limits and usage counts), `setStatus` (suspend or reactivate users, never yourself or admins), `setQuotas` (0-10000, null = default), `deleteAccount` (users only), `assertRoom(ownerId, "devices"|"channels")` (the quota gate used by `DeviceRegistry.register` and `ChannelService.create`; `ForbiddenError` at the limit), `stats`, `report`, `listReports`, `resolveReport`. Default limits come from the `limits.default_*` settings via `defaults()` (50 each without a settings service). `stats` also returns 14-day daily series, 7/30-day signups, active accounts, messages in 24 h, channel types and open invitations.
- Careful: Returns counts or the reporter's own words, never channel names or messages. The quota check is count-then-insert, not a lock: two simultaneous creates can overshoot by one.

### settings.ts

- Does: Platform flags as data. `settingDefinitions` is the registry (key, group, type boolean/integer/text, default, range, label, description); the DB stores values only. `SettingsService`: `get(key)` (cached 5 s per process; an invalid or missing row reads as the default; a DB failure keeps the last known value), `publicConfig`, `list` (fresh), `update(actorId, {key: value})` (validates the whole batch, saves together, returns only real changes for the audit trail).
- Also: `presence.enabled` and `files.*` (enabled, max MiB, keep days, per-account MiB) are in the features group. Groups are access, limits, features, agents (the `agent_connect.*` flags: on/off, claim minutes, lifetime minutes, phone room lifetime minutes, max message KiB, room MiB, open rooms) and maintenance; a new group also needs `SettingGroup` in `@hub/contracts` and an entry in the console's `SettingsPage` groups.
- Careful: Cache is per process, so another API replica sees a change within about 5 s. Adding a flag needs no migration (a missing row = default). Never put secrets in a setting.

### accounts.ts

- Reset links: `createResetLink(adminId, accountId)` (users only; token `hubr_<id>.<secret>`, 24 h, shown once) and `resetPassword(token, password)` (single use; also clears lockout and ends every session; null for any bad link; audited without the secret).
- Exposes: `AccountService` (`createAccount` with a role, `setRole`, `findByUsername`, `list`, `setPassword`, `login(username, password, {ip})`, `signUp(inviteToken, username, password)`, `authenticate`, `logout`, `createSignupLink`, `listSignupLinks`, `revokeSignupLink`; optional 5th constructor arg `audit`), the `AccountRepository` and `PasswordHasher` ports, `AccountInputError`, and the session and lockout constants.
- How: Session token is `hubs_<session id>.<secret>`, verified like device tokens. Session limits: 8 hours absolute, 30 minutes idle for `browser` sessions; `app` sessions (from `login(..., {app:{label?}})`) last 365 days and end after 60 days idle. `listAppSessions(accountId)` and `revokeAppSession(accountId, id)` only ever touch that account's app sessions. Five failures lock the account for 15 minutes. Invitation token is `hubi_<link id>.<secret>`; defaults 1 use, 7 days (max 1000 uses, 90 days).
- Careful: `login` is `null` for every failure and always spends one hash verification (a dummy hash for unknown users) so timing doesn't reveal usernames. A locked account is not re-counted. `setPassword` revokes all sessions. The audit trail records the real failure reason but never the attempted username for unknown accounts. `signUp` always makes a `user` (admin only via operator `setRole`), returns `null` for any bad invitation (unknown, wrong secret, expired, revoked, used up), validates username/password first, and the repository consumes a use only when the account is created.
- Google: `signInWithGoogle({subject,email})` returns a login, `refused` (suspended) or, for a new person, a signed 15-minute ticket (HMAC with the prefix `google-signup:`; nothing stored); `readGoogleTicket` and `signUpWithGoogle(ticket, username)` finish it (always a `user`; password = hash of a random secret; sent twice it just signs in). Both take `{ip, app:{label?}}` like `login` for an app session. Neither the subject nor the email is audited (`details.method: "google"`).
- Also: member invites `createPersonalInvite(accountId, limit, {label?})` (null at the limit), `listPersonalInvites` (with `remaining`), `revokePersonalInvite`; the limit counts used plus open invites. Creation runs one at a time per account in this process, because the SQL count alone would let simultaneous requests pass the limit; keep that queue. `linkAppSessionDevice(auth, deviceId)` for app sessions.

### members.ts

- Exposes: `MemberService` (`list`, `add`, `setRole`, `remove`, `leave`, each taking the acting account first), the `MemberRepository` port, `GrantableRole`.
- Careful: A non-member always gets `NotFoundError`; a plain member may list and leave; only the owner adds, changes roles or removes (403 otherwise). The owner's role never changes and the owner can't leave. `add` has no HTTP route on purpose: invitation links (`InviteService`) are how people join.

### invites.ts

- Exposes: `InviteService` (create/list/revoke links; `preview`, `accept`, `joinAsGuest`, `guestStatus`; owner-only `listRequests`, `decide`, `listGuests`, `removeGuest`, `block`, `unblock`, `listBlocks`), the `InviteRepository` port and `inviteLimits` (100 members, 50 guests, 20 live links, 50 pending requests, guest token 30 days).
- How: Tokens are `hubc_<id>.<secret>` (invite), `hubt_...` (guest, a normal credential) and `hubr_...` (approval request). `usable` returns the record only for a well-formed, correctly-signed, unexpired, unrevoked, not used-up link on an active channel; every other case is `null`. Owners and plain members create links, readonly members can't; the owner alone moderates.
- Careful: Guests are devices owned by the channel owner (kind `guest`); removing one must disable the device and revoke its credentials (the repository does it in one statement), or the owner's membership would let it back in. Guests have no identity, so a block can only target accounts.

### channels.ts

- Exposes: `MemberService.listForChannel(channelId)` lists members for an already authorized device. `ChannelService` (create, list, update, disable; all take `ownerId` first), `MessageService` (`publish(auth, channelId, payload, replyTo?)` rejects with `InputError` unless `replyTo` is a stored message of that channel; `readAsDevice`, `readAsMember(accountId, channelId)`, `authorizeChannel`, `replayAsDevice`), the `MessageEvents` port, the `ChannelRepository`, `MessageRepository` and `ReceiptRepository` ports, and the limit constants.
- How: A device needs the scope first (403), then the channel in its credential's `allowedChannelIds`, then an active channel; the last two failures are both `NotFoundError`. Chat payloads must be exactly `{text}` (trimmed, 1-2000 characters). JSON payloads must be non-null, at most 32 levels deep (checked iteratively) and within the channel's UTF-8 byte limit. Pages fetch `limit + 1` rows to compute `nextCursor`.
- Encryption: when `channel.encrypted`, `validatePayload` accepts only the `enc1` envelope (chat text `enc1.<8 hex>.<base64url>` up to `maxEncryptedTextChars` 11,000; json `{enc:"1",kid,ct}`), else `InputError`. `ChannelService.update` takes `encrypted` (owner only, via the repository).
- Read receipts: an optional 4th constructor arg `receipts`. A device read (not `before`, not `peek`) moves that device's read position to the newest message it received (when it moved, `MessageEvents.readMoved` fires, which wakes changes waits), then returns `readers` and device `names`. Receipt failures are swallowed so a read never fails. `after` returns the oldest `limit` messages newer than the cursor (listed newest first, `nextCursor` null).
- Also: `changesAsDevice(auth, after?, {waitMs, signal, aborted?}?, extras?)` returns `{cursor, channels:[{channelId,cursor,createdAt}], channelIds}` (plus `reads` with `extras.readsAfter` via the optional `ReceiptRepository.readEvents`, and `peersVersion` with `extras.peers`; a wait also ends on another device's read or a changed `peersVersion`, or `extras.pending()` true (a ringing call)) for the device's active channels via `MessageRepository.latest` (one global cursor, history floors applied); with a wait it subscribes to `ChannelSignal` BEFORE each query, so nothing landing in between is missed. `ChannelSignal` (`subscribe(ids)`, `notify(id)`, `wakeAll`) is in memory, per process; `maxChangesWaitSeconds` 25.
- Careful: `MessageEvents.messagePublished` announces stored messages to the live hub; a throwing listener is swallowed so it never fails a publish. `replayAsDevice` returns messages after a cursor (up to `replayLimit` 100, with a truncated flag). An empty `allowedChannelIds` grants no channels. An account reads any channel it is a member of (any role, even disabled) but never publishes; a channel it isn't in is "not found". `publish` refuses channels in `auth.readOnlyChannelIds` (403) on every transport. `ChannelService.list(accountId)` returns `{channel, role, historyFrom}` for every channel the account belongs to. History limits: `ChannelAccess.historyFrom` and `auth.historyFloors[channelId]` hide messages at or before that cursor on every read path (`recent` floor, and `after`/replay use the later of the caller's cursor and the floor). Retention itself is applied by the repository's `append`.
- Also: `ChannelService.setKeyId(owner, id, keyId|null)` (8 lowercase hex or null; owner only through `update`).

### presence.ts

- Exposes: `PresenceTracker` (`seen`, `hold` (online while a wait is open), `isOnline`, `lastSeen`, `sweep`, `onChange` listener for flips), `PeerService` (`list`, `version` (fingerprint of peers' id/online/photo/name; peer rows cached 30 s per device), `invalidate`), the `PeerRepository` port (`PeerRow.relation` own/other/guest is for calls only, not sent to clients), `presenceLimits` (online 45 s, 500 peers), `avatarVersion`.
- Careful: In memory, per process (like `ChannelSignal`); only flips are saved (`last_seen_at`). The `presence.enabled` setting makes everyone look offline with no last-seen.

### push.ts

- Exposes: `PushService` (`messagePublished`, `undelivered`, `ring`, `callEnded`, `callTarget`, `register`, `mute`, `test`, `stop`), ports `PushRepository` and `PushSender`, `pushLimits`.
- How: A push is a doorbell with ids only; the message stays in the database. The publisher decides with `notify` (default: chat messages yes, JSON no, because the hub can't tell an encrypted message from an edit or reaction); it is passed along with the event, never stored. Devices subscribed over the WebSocket are skipped (checked after the target lookup, so one that just left is not missed). Per device and chat: one push at once, then one for the newest message after 5 s.
- Careful: Fire and forget: errors are logged and never reach a publish. Held long-polls are NOT skipped (a frozen app can hold one).

### calls.ts

- How: `onChange` tells about ringing/accepted/ended (`unanswered` = still ringing when it ended) for live and push; a timer ends unanswered calls.
- Exposes: `CallService` (`markReady`/`isReady` (a phone polled `changes?calls=1` in the last 60 s), `start`, `incoming`, `get`, `accept`, `end`, `connected`, `signal`, `poll` (long-poll for the other side's offer/answer/ice), `wakeAll`), `callLimits`, `callSignalTypes`, `callMedia`.
- How: Voice and video call signalling for two phones (WebRTC, media is peer to peer; the hub never relays it). `media` (`audio` default, `video`) is only passed on to the callee; signals up to 32 KiB (video offers). In memory, per process, no database: a restart fails calls in set-up. A device can be in one call; ring 30 s, set-up 90 s; ended calls are kept 1 minute so the other side can read the reason. `start` wakes the callee's `changes` wait through the injected `notifyChannel`.
- Careful: Throws `ConflictError("busy")` when either phone is in a call. Only the two phones may see a call (others get `NotFoundError`).

### blobs.ts

- Exposes: `BlobService` (`create` (needs `channel:publish`, not read-only; size 1..max; quota), `complete` (uploader only; HEAD must match the size), `download` (any device that reads the chat now; signed GET), `ack` (deletes object + marks deleted when every recipient acked), `sweep` (expired files and abandoned uploads, then tombstones older than 30 days)), the `ObjectStore`, `BlobRepository` and `ChannelGate` ports, `blobLimits`, `BlobConfig`.
- How: Bytes go straight between app and store by signed links (PUT 15 min with the exact Content-Length signed, GET 10 min). The hub never sees plaintext (the app encrypts). Deleted or expired = `GoneError` (410); still uploading = `ConflictError` (409).

### avatars.ts

- Exposes: `AvatarService` (`set` (sniffed JPEG/PNG/WebP up to 512 KiB, new key each time, old object deleted), `remove`, `get` (self, or a device that `reaches` one of the caller's channels; else 404)), the `AvatarRepository` port, `sniffImage`, `avatarLimits`.
- How: Photo bytes are cached in memory by object key (32 MiB, least recently used first); keys are never rewritten, so the cache can't go stale, and each view no longer costs a storage read (B2 counts them).
- Careful: Photos are not encrypted on purpose (every chat peer must see them) and are permanent: only replaced or removed. A deleted device's photo object is not cleaned up (see Open items in the root note).

### errors.ts

- Exposes: `InputError` (400), `NotFoundError` (404), `ForbiddenError` (403), `ConflictError` (409) and `GoneError` (410); the HTTP edge maps them.

### uuid.ts

- Exposes: `normalizeUuid` (lowercase or `null`), shared by the services.

### rate-limit.ts

- Exposes: `TokenBucketLimiter` (`take`, `peek`, `penalize`) with an injectable clock.
- Careful: Memory is bounded (idle full buckets are evicted). Counts are per process.

### audit.ts

- Exposes: `AuditService` (`record`, `list`, `purge`), the `AuditRepository` port, `NewAuditEvent`, `sanitizeDetails`, limits and `defaultAuditRetentionDays` (90).
- How: `record` validates the action against `auditActions` (domain), sanitizes details, and stores. `list` pages newest first by an opaque numeric cursor (`limit` 1-200, default 50). `purge` deletes in batches of 1000 older than the retention.
- Careful: `record` never throws (a lost audit row must not undo the action; failures are logged). `sanitizeDetails` drops secret-looking keys (token, secret, password, ...), clips text, allows one nested level and caps total size. Never put secrets in details anyway.
