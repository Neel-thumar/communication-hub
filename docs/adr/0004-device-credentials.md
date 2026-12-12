# ADR 4: Selector-plus-secret device credentials with a keyed verifier

**Date:** 2026-12-12
**Status:** Accepted for the local foundation

## Context

Devices and scripts need revocable credentials with explicit scopes and
expiry. The server must never keep a raw token, and every failed attempt
should look the same to the caller.

## Decision

A token is `hubt_<credential-id>.<secret>`. The ID selects one row; the
secret is 256 random bits. The database stores only `HMAC-SHA256(pepper,
secret)`, compared in constant time. The pepper is a required environment
secret outside the database. Credentials always expire (default 90 days,
maximum 365), carry scopes and an optional channel allowlist, and are revoked
by timestamp. A credential authenticates only while its device is active.
`last_used_at` is written at most every five minutes per credential. Devices
send the token as `Authorization: Bearer`; there is no token-exchange route.

## Alternatives

A slow password hash (argon2/bcrypt) protects low-entropy passwords but adds
CPU cost per request without benefit for random 256-bit secrets. Plain
SHA-256 without a pepper would let a database leak be checked offline against
guesses of leaked secrets. Signed self-contained tokens (JWT) cannot be
revoked promptly without extra state. Unscoped static API keys grant too much.

## Consequences

Revocation, expiry, and device disabling take effect on the next request.
A database leak alone does not yield usable tokens; the pepper must be
protected and rotating it invalidates all credentials. Scope names live in the
domain and need a code change to extend. Brute-force protection beyond the
secret's entropy (rate limiting) is not yet implemented.
