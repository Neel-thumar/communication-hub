# packages/auth/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Generate and verify credential secrets and admin passwords.

## Files

### index.ts

- Exposes: `HmacCredentialSecrets` (implements `CredentialSecrets`), `ScryptPasswordHasher` (implements `PasswordHasher`), and `minPepperLength`.
- How: Secrets are 256 random bits with an HMAC-SHA256 verifier keyed by the pepper, compared with `timingSafeEqual`. Passwords use scrypt (default N=2^15, r=8, p=1), NFKC-normalized, stored as `scrypt$N$r$p$salt$key` so each hash carries its parameters.
- Careful: No KDF for secrets on purpose (high entropy). Changing the pepper invalidates every issued credential and admin session. `verify` returns false for malformed hashes and caps N at 2^17 and p at 4, so a bad stored value can't exhaust memory.
