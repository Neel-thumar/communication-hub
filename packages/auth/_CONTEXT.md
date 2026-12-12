# packages/auth
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Provide the cryptographic implementation behind the application's credential ports.

## Files

### package.json, tsconfig.json

- Does: Depends only on `@hub/application` for the `CredentialSecrets` port; no database or HTTP code.
