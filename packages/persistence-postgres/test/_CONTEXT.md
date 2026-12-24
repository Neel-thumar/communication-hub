# packages/persistence-postgres/test
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Verify PostgreSQL behavior against the migrated schema.

## Files

### devices.test.mjs

- Does: Cross-tenant tests live here and in the credentials, channels (names unique per owner) and assignment tests: one owner never reads or changes another's rows. Also: Tests readiness and registration, lookup, repeat disable, and missing devices in a rolled-back transaction.

### credentials.test.mjs

- Does: Rolled-back transaction covering credential create, lookup, throttled `last_used_at`, first-wins revoke, refusal for disabled or unknown devices, and newest-first listing with a device filter and no verifiers.

### accounts.test.mjs

- Also: Google identities (one account each, gone with the account) and a real race of four sign-ups on committed rows, cleaned up afterwards.
- Does: Rolled-back transactions covering unique usernames, roles, lockout start, no extension during a lock, counter reset, session create, lookup, throttled touch, first-wins revoke, bulk revoke on `setPassword` (app sessions too), app sessions (kind/label stored, listed per account and kind, newest first, expired left out, revoked only by their own account), and signup links (verifier hidden, revoke, atomic `signUp`: uses, expiry, revoked, a taken username never burns a use).

### invites.test.mjs

- Does: Rolled-back transactions for invitations: live-link cap, atomic account and guest joins (a failed attempt never uses the link), approval and one-time guest collection, history floors (including a regression for the per-channel floor), guests hidden from device/credential/assignment lists, `removeGuest`, `block`/`unblock`, and floors in credential lookups.

### members.test.mjs

- Does: Rolled-back transactions for channel membership: owner row created with the channel, `findForMember`/`listForMember`, `PostgresMemberRepository`, assignment through membership, `forDevice`, and credential lookups that drop or flag channels as membership changes.

### channels.test.mjs

- Also tests the Operations snapshot after retention trimming and channel disable.

- Does: Rolled-back transactions covering case-insensitive unique channel names, database CHECK constraints, retention trimming (including retention 1 and other channels untouched), cursor paging, jsonb round-tripping of every JSON kind, read positions (forward-only, device names), and `latest()` (newest per channel above its cursor, empty channels left out).

### audit.test.mjs

- Does: Rolled-back transactions covering newest-first listing, action and prefix filters (a `%` prefix matches literally), cursor paging, and batched deletion of old events.

### platform.test.mjs (settings and stats)

- Does: The seeded settings table, atomic batch upsert with the changer's name, new keys without a migration, bad key rejected; dashboard stats (14 daily buckets, 24 h messages, channel types).

### agent-connect.test.mjs

- Does: `PostgresAgentRoomRepository` in rolled-back transactions: create (also with A joined), one-time claim, per-side deadlines, renewal and replace, `countActive` skipping abandoned rooms, caps, client-key duplicates, numeric cursor order across a digit boundary, rows written by the first release, sweep cascade. One test commits on separate connections to prove concurrent sends never overshoot the cap and a raced retry stores once (it deletes its rows).
