# packages/contracts/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Define shared API response shapes.

## Files

### index.ts

- Also exposes: `OperationsResponse` for WebSocket availability (`liveEnabled`), the process-local live snapshot, and PostgreSQL storage/retention summary.

- Exposes: `HealthResponse`, `ReadyResponse`, `NotReadyResponse`, `ErrorResponse`, device and credential DTOs (dates as ISO strings), `DeviceMeResponse`, `DeviceListResponse`, `CredentialListResponse`, `IssueCredentialResponse`, `AdminSessionResponse`, `ChannelDto`, `ChannelListResponse`, `MessageDto`, and `MessageListResponse` (`nextCursor` pages to older messages; bearer reads add optional `readers` and `devices` for read receipts, see `ReaderDto`).
- Also exposes: `AssignmentDto`/`AssignmentListResponse` (device-to-channel access) and `DeviceSessionResponse` (device login: device, scopes, expiry, channels), and `label` on `CredentialDto`.
- Also exposes: live protocol types (`LiveClientFrame`, `LiveServerFrame`, `liveProtocolVersion`, `liveCloseCodes`), the shared `toMessageDto`, the `rate_limited` error code, and `AuditEventDto` / `AuditEventListResponse` (`nextCursor` pages to older events).
