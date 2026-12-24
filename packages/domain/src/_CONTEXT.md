# packages/domain/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Define transport-independent business types.

## Files

### index.ts

- Exposes: `Device`; `Credential` (metadata only, never a verifier or token); `credentialScopes`, `isCredentialScope`, and `hasScope`; `Account` (role `user`|`admin`; `accountRoles`, `isAccountRole`) and `AccountSession` (includes the readable `csrfToken`, `kind` browser|app, the app's `label` and its linked `deviceId`; never a token or verifier); `SignupLink` (never the secret; `personal` = made by a member, `createdBy` null once that account is deleted).
- Also: scope `channel:manage` (opt-in; chat management as the owner account), `Channel.keyId` (public key label), audit action `credential.refreshed`.
- Also: scope `terminal:host` (a computer waiting for its owner's phones; grants nothing else), audit actions `terminal.opened|closed`.
- Also: `memberRoles`/`MemberRole` (`owner`|`member`|`readonly`, `isMemberRole`) and `ChannelMember`; audit actions `channel.member_*`.
- Also: `ChannelInvite`, `ChannelGuest`, `JoinRequest`, `ChannelBlock`, `inviteAudiences`, `historyModes`; audit actions `channel.invite_*`, `channel.joined`, `channel.guest_*`, `channel.join_*`, `channel.member_blocked|unblocked`.
- Careful: `Device.ownerId` and `Channel.ownerId` are the owning account; every management query is scoped to it. Audit actions are `account.*` / `signup_link.*`; actor type `account` replaced `admin`.
- Also: scope `device:write` (rename own device); `Credential.label`; the extra device/credential/channel audit actions.
- Careful: Adding a scope means editing `credentialScopes` here; rows with unknown scopes grant nothing.
- Also exposes: `Channel` (type `chat`|`json`, retention count, payload byte limit, `encrypted`), `channelTypes`/`isChannelType`, and `Message` (payload, an opaque increasing `cursor`, and `replyTo`: id of the answered message or null).
- Also exposes: `auditActions` / `AuditAction` (add new actions here; includes `agent_room.created|claimed|link_renewed|closed|extended`, all by actor `anonymous`, plus `account.app_session_revoked` and `device.signed_out` (actor = the device)), `AuditActorType` (`admin`, `device`, `operator`, `anonymous`), and `AuditEvent`.
