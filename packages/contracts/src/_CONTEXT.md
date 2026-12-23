# packages/contracts/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Define shared API response shapes.

## Files

### index.ts

- Also: native-app DTOs: `AppLoginResponse` (token shown once), `AppSessionDto`, `AppSessionListResponse`, `MemberInviteListResponse`, `ChannelChangesResponse`/`ChannelChangeDto`, `CapabilitiesResponse` (`features` names are a contract with the mobile app: add, never rename).

- Also exposes: `OperationsResponse` (per-channel rows carry `owner`, never a name) for WebSocket availability (`liveEnabled`), the process-local live snapshot, and PostgreSQL storage/retention summary.

- Also: app DTOs `ChannelChangesResponse` (with optional `reads` and `peersVersion`), `ReadEventDto`, `PeersResponse`/`PeerDto`, `AvatarResponse`, `BlobCreateResponse`, `BlobStatusResponse`, `BlobDownloadResponse`; `ErrorResponse` codes include `conflict`, `gone`, `too_large`; `CapabilitiesResponse.limits` has presence/avatar/blob limits.
- Also: agent connect DTOs (`AgentRoomDto` with `now`/`expiresInSeconds`/`extendable` and per-side `kind` (`AgentSeatKind`: agent|phone) and `claimExpiresAt` in `AgentSlotDto`, `CreateAgentRoomRequest` (`seats`), `AgentExtendResponse`, `CreateAgentRoomResponse` with the link/watch secrets, `AgentStartResponse`, `AgentClaimResponse`, `AgentSendResponse`, `AgentInviteResponse` (with the link secret), `AgentMessagesResponse`, `AgentConnectConfigResponse`); the console builds full URLs from the secrets.
- Also: `SettingDto`/`SettingsResponse` (admin flags with type, range, default) and `PublicConfigResponse`; `PlatformStatsResponse` carries the dashboard numbers incl. a 14-day `daily` series.
- Exposes: `HealthResponse`, `ReadyResponse`, `NotReadyResponse`, `ErrorResponse`, device and credential DTOs (dates as ISO strings), `DeviceMeResponse`, `DeviceListResponse`, `CredentialListResponse`, `IssueCredentialResponse`, `AccountSessionResponse` (`{account:{id,username,role}, csrfToken}`), `AccountDto`/`AccountListResponse`, `SignupLinkDto`/`SignupLinkListResponse`/`CreateSignupLinkResponse`, `ChannelDto`, `ChannelListResponse`, `MessageDto`, and `MessageListResponse` (`nextCursor` pages to older messages; bearer reads add optional `readers` and `devices` for read receipts, see `ReaderDto`).
- Also exposes: invite DTOs (`InviteDto`, `CreateInviteResponse`, `InvitePreviewResponse`, `AcceptInviteResponse`), `GuestJoinResponse`, `JoinRequestDto`, `GuestDto`, `BlockDto` and their list responses.
- Also exposes: `MemberRole`, `MemberDto`/`MemberListResponse`, and optional `role` (account lists) and `readOnly` (device lists) on `ChannelDto`.
- Also exposes: `AssignmentDto`/`AssignmentListResponse` (device-to-channel access) and `DeviceSessionResponse` (device login: device, scopes, expiry, channels), and `label` on `CredentialDto`.
- Also: `MessageDto.replyTo` (id or null) is set only by `toMessageDto`.
- Also exposes: live protocol types (`LiveClientFrame`, `LiveServerFrame`, `liveProtocolVersion`, `liveCloseCodes`), the shared `toMessageDto`, the `rate_limited` error code, and `AuditEventDto` / `AuditEventListResponse` (`nextCursor` pages to older events).
