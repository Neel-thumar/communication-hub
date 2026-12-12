# Foundation architecture

## Glossary

| Term       | Meaning                                                    |
| ---------- | ---------------------------------------------------------- |
| Device     | Registered client identity, distinct from its credentials. |
| Credential | Revocable secret with a verifier and explicit grants.      |
| Channel    | Configured place to exchange messages, with access rules.  |
| Message    | Bounded payload published to a channel.                    |
| Session    | Live interaction, separate from durable message history.   |

## API and protocol draft

`GET /api/v1/health` and `GET /api/v1/ready` are unauthenticated probes.
Device clients use `Authorization: Bearer <token>`; `GET /api/v1/devices/me`
needs the `device:read` scope. Administrators use a session cookie plus an
`X-CSRF-Token` header on state-changing requests: `/api/v1/admin/{login,me,
logout}`, `/api/v1/devices` (list, register, `/{id}/disable`), and
`/api/v1/credentials` (list, issue, `DELETE /{id}` to revoke), and `/api/v1/channels`
(create, list, `/{id}/disable`); the README tabulates them. Devices publish
and read messages on `/api/v1/channels/{id}/messages` (admins may also read).
Errors use `{"error":{"code","message","requestId"}}`; authentication failures
are deliberately indistinguishable (`401`), a missing scope or CSRF token is
`403`, a channel the caller may not use is `404`, and invalid input is `400`.
Message history uses bounded cursor pagination (`limit`, `before`, and
`nextCursor`); the device and channel lists currently have only a limit.

The live protocol (implemented; see the README and ADR 8) uses an envelope with `version`, `type`, `requestId`,
`channelId` (for channel events), and `payload`. A publish is acknowledged with
the assigned message ID or a correlated error. Authorize subscription and
publish independently, cap frame size, apply heartbeat/idle limits, and require
clients to resubscribe after reconnecting. Durable history comes from the REST
API; live delivery is not a history replay guarantee.

## Trust and retention

Development exposes only loopback health probes and PostgreSQL. Keep
credentials out of logs and probe responses. Production access will require TLS
and separate admin and device authentication. Trust neither client-supplied
identity fields nor message bodies. Authorize every channel action, enforce
payload and rate limits, and treat future outbound integrations as a separate
network trust boundary.

Chat channels keep the latest 30 messages by default and JSON channels use the
same bounded count (1-1000, set per channel); a TTL and a scheduled cleanup job
are still to come. The backend enforces the count in the same statement that
stores a message. Routine logs must not contain message bodies.

## Admin navigation

Implemented: Overview, Devices, Credentials, Channels, and Messages (see
ADR 7). Still planned: Live Sessions, Integrations, Storage & Retention,
Security events, and Settings. Overview shows operational health; message
bodies, credential issuance, and security events stay in authorized views.
