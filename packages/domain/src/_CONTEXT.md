# packages/domain/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Define transport-independent business types.

## Files

### index.ts

- Exposes: `Device`; `Credential` (metadata only, never a verifier or token); `credentialScopes`, `isCredentialScope`, and `hasScope`; `AdminAccount` and `AdminSession` (includes the readable `csrfToken`, never a token or verifier).
- Also: scope `device:write` (rename own device); `Credential.label`; the extra device/credential/channel audit actions.
- Careful: Adding a scope means editing `credentialScopes` here; rows with unknown scopes grant nothing.
- Also exposes: `Channel` (type `chat`|`json`, retention count, payload byte limit), `channelTypes`/`isChannelType`, and `Message` (payload plus an opaque, increasing `cursor`).
- Also exposes: `auditActions` / `AuditAction` (add new actions here), `AuditActorType` (`admin`, `device`, `operator`, `anonymous`), and `AuditEvent`.
