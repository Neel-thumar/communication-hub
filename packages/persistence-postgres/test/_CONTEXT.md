# packages/persistence-postgres/test
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Verify PostgreSQL behavior against the migrated schema.

## Files

### devices.test.mjs

- Does: Tests readiness and registration, lookup, repeat disable, and missing devices in a rolled-back transaction.

### credentials.test.mjs

- Does: Rolled-back transaction covering credential create, lookup, throttled `last_used_at`, first-wins revoke, refusal for disabled or unknown devices, and newest-first listing with a device filter and no verifiers.

### admin.test.mjs

- Does: Rolled-back transactions covering unique usernames, lockout start, no extension during a lock, counter reset, session create, lookup, throttled touch, first-wins revoke, bulk revoke on `setPassword`, and newest-first device listing.

### channels.test.mjs

- Also tests the Operations snapshot after retention trimming and channel disable.

- Does: Rolled-back transactions covering case-insensitive unique channel names, database CHECK constraints, retention trimming (including retention 1 and other channels untouched), cursor paging, jsonb round-tripping of every JSON kind, and read positions (forward-only, device names).

### audit.test.mjs

- Does: Rolled-back transactions covering newest-first listing, action and prefix filters (a `%` prefix matches literally), cursor paging, and batched deletion of old events.
