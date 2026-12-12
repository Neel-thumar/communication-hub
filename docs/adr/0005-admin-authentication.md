# ADR 5: Cookie-session admin authentication

**Date:** 2026-12-12
**Status:** Accepted for the local foundation

## Context

Administrators manage devices and credentials. Their authority is higher than
a device's, so their sessions must be short-lived, revocable, and resistant to
cross-site request forgery. The system has no public signup.

## Decision

Admin accounts are created only by the local operator command. Passwords are
hashed with scrypt (N=2^15, r=8, p=1, per-password salt) with the parameters
stored in each hash. A login creates a server-side session whose token is
`hubs_<session-id>.<secret>`; only the peppered HMAC verifier is stored, as for
device credentials. The token travels in an `HttpOnly`, `SameSite=Strict`
cookie scoped to `/api/v1`, with `Secure` when `ADMIN_COOKIE_SECURE` is true.
Sessions end after 8 hours, after 30 minutes without activity, on logout, or
when the password is reset. State-changing requests must also send the
session's CSRF token in `X-CSRF-Token`. Five consecutive failed logins lock an
account for 15 minutes. Every login failure returns the same response and
spends one hash verification, so neither content nor timing reveals which
usernames exist. Admin endpoints call the same application services as the
operator CLI.

## Alternatives

JWT sessions can't be revoked promptly without server state. Bearer tokens in
browser storage are readable by injected scripts. `SameSite` alone leaves
older or unusual browsers without a second defence, so the CSRF token is kept.
Per-IP throttling needs a trustworthy client address and shared state that a
single-process personal deployment doesn't yet have.

## Consequences

An attacker who can guess usernames can lock an admin out for 15 minutes;
`pnpm admin set-password` is the recovery path. Passwords can't be reset over
HTTP. MFA is not implemented. Expired sessions remain in the table until a
cleanup job is added.
