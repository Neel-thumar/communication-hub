# packages/application/test
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Verify application rules without PostgreSQL.

## Files

### calls.test.mjs

- Does: `CallService` with a fake clock: ready flag expiry, ring/accept/signals/connected, long-poll wake-up, busy/decline/missed, only the two phones see a call, video media and the 32 KiB signal size.

### device-registry.test.mjs

- Does: Also checks that every owner-scoped method (devices, channels, credentials, assignments, `readAsOwner`) validates and forwards the owner. Checks registry name boundaries, UUID normalization, and rejection before calling the port.

### credential-service.test.mjs

- Does: With in-memory fakes, checks issue validation, one-time token, authenticate rejecting bad, expired (at the boundary), revoked, and disabled-device tokens, and `list` validation and normalization.

### account-service.test.mjs

- Does: With fakes, checks account creation and roles, login success and uniform failure (including hash spending), lockout and expiry, session secret, revocation, idle and absolute expiry, disabled accounts, app sessions (kind, label validation, 60-day idle, listing and revoking only your own), `setPassword`, signup links (validation, one-time secret), and signing up (users only, every bad invitation is `null`, input errors never use an invitation).

### invite-service.test.mjs

- Does: With fakes: who may create, list and revoke links, validation, one-time token formats, every bad link being `null`, guest vs account audience, approval and request-token flow, owner-only moderation (403/404), and history floors on reads and replay (also in channel-service tests).

### member-service.test.mjs

- Does: Roles for list/add/setRole/remove/leave (stranger 404, member 403 on owner actions, owner untouchable), plus id validation.

### changes.test.mjs

- Does: `changesAsDevice` with a fake global sequence: scope and cursor checks, all-channels vs `after`, disabled channels skipped, history floors, and `ChannelSignal` waits (wake on own channel only, deadline, `wakeAll`/abort, no leaked subscriptions).

### channel-service.test.mjs

- Does: With fakes, checks channel creation limits and duplicates, scope and allowlist enforcement (and that storage isn't touched), chat shape and normalization, JSON size/depth/null rules including 100,000-level nesting, paging and cursor validation, admin reads, and read receipts (marking, `peek`, `before`, `after`, a failing receipt store).

### access-service.test.mjs

- Does: Assignment id handling, effective channels for a device, and channel update validation and conflicts.

### rate-limit.test.mjs

- Does: Bucket refill with a fake clock, peek versus take, penalize, bounded memory.

### audit.test.mjs

- Does: With an in-memory repository: unknown actions, label clipping, secret-key stripping, size caps, `record` swallowing storage errors, list validation and paging, purge batching.

### settings-service.test.mjs

- Does: Default fallback for missing or invalid rows, batch validation before saving, change detection, last-known value when the database fails, and `PlatformService.assertRoom` using the settings default but a personal limit first.

### agent-connect.test.mjs, agent-rooms-memory.mjs

- Does: `AgentConnectService` policy: times, caps, one-time claims, secret kinds, expiry, size limits, cursor paging, `start` (A joined), abandoned rooms freeing the cap, link renewal and replacement, idempotent sends, start tickets (signature, expiry), `waitFor` vs wake-on-any-change, no leaked waiters, `message`, sweep. `agent-rooms-memory.mjs` is an in-memory `AgentRoomRepository` also used by the API tests; it is not a test file (no `.test.`), so the glob skips it.
