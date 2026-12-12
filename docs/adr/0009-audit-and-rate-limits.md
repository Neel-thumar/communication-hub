# ADR 9: Audit trail and rate limiting

**Date:** 2026-12-12
**Status:** Accepted for the local foundation

## Context

An administrator must be able to see who signed in, who failed to, and what was
changed, and the API must resist password guessing and floods. Until now only
per-account lockout existed, which a stranger could use to lock an admin out.

## Decision

**Audit.** A small `AuditService` stores events in `audit_events`: action, actor
(admin, operator, device, anonymous), target, client address, and a few sanitized
details. Events are recorded at the HTTP edge, where the actor and address are
known, and inside `AdminAuthService.login`, which alone knows why a sign-in
failed. Operator commands record events too. Recording never throws, so a
failure to write cannot undo an action that already happened; it is logged.
`sanitizeDetails` drops secret-looking keys, clips text and caps size. The
username typed for an unknown account is never stored, since it may be a
password typed in the wrong box. Old events are deleted hourly after
`AUDIT_RETENTION_DAYS` (default 90). Read access is admin-only.

**Rate limits.** An in-memory token-bucket limiter protects admin login (per
address), repeated bad bearer tokens (per address; successes are free), and
publishing (per credential). Limited requests get 429 with `Retry-After` and
never reach the credential check. The client address comes from the socket
unless `TRUST_PROXY=true`, because `X-Forwarded-For` is forgeable otherwise.

## Alternatives

Logging to files would not be queryable in the console. A database trigger audit
would miss the actor and address. Redis-backed limits are unnecessary for one
process.

## Consequences

Rate limits reset on restart and are not shared between replicas. A flood from
many addresses is not stopped here (use the proxy or firewall). The audit trail
is not tamper-evident: anyone with database access can edit it. Device actions
(publishing, connecting) are not audited yet to avoid volume; add sampled or
aggregated events if needed.
