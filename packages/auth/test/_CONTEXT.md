# packages/auth/test
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Verify secret generation and verification.

## Files

### hmac-secrets.test.mjs

- Does: Checks secret format and uniqueness, own-verifier-only verification, truncated verifier rejection, pepper separation, and the minimum pepper length.

### password-hasher.test.mjs

- Does: Checks salted self-describing hashes, wrong-password rejection, Unicode normalization, cost read from the stored hash, and rejection of malformed or unsafe stored hashes. Uses a low cost for speed.
