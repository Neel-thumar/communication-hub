# packages/application/test
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Verify application rules without PostgreSQL.

## Files

### device-registry.test.mjs

- Does: Checks registry name boundaries, UUID normalization, and rejection before calling the port.

### credential-service.test.mjs

- Does: With in-memory fakes, checks issue validation, one-time token, authenticate rejecting bad, expired (at the boundary), revoked, and disabled-device tokens, and `list` validation and normalization.

### admin-service.test.mjs

- Does: With fakes, checks admin creation rules, login success and uniform failure (including hash spending), lockout and expiry, session secret, revocation, idle and absolute expiry, disabled admin, and `setPassword`.

### channel-service.test.mjs

- Does: With fakes, checks channel creation limits and duplicates, scope and allowlist enforcement (and that storage isn't touched), chat shape and normalization, JSON size/depth/null rules including 100,000-level nesting, paging and cursor validation, admin reads, and read receipts (marking, `peek`, `before`, `after`, a failing receipt store).

### access-service.test.mjs

- Does: Assignment id handling, effective channels for a device, and channel update validation and conflicts.

### rate-limit.test.mjs

- Does: Bucket refill with a fake clock, peek versus take, penalize, bounded memory.

### audit.test.mjs

- Does: With an in-memory repository: unknown actions, label clipping, secret-key stripping, size caps, `record` swallowing storage errors, list validation and paging, purge batching.
