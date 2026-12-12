# ADR 6: Typed channels with per-credential channel allowlists and bounded retention

**Date:** 2026-12-12
**Status:** Accepted for the local foundation

## Context

Devices need to exchange text and JSON through named channels. Storage must
stay bounded, a leaked or over-broad token should reach as little as possible,
and the logic must not depend on HTTP or on PostgreSQL.

## Decision

A channel has a fixed type (`chat` or `json`), a unique case-insensitive name,
a retention count (1-1000, default 30), and a payload byte limit (at most
64 KiB). `chat` messages must be exactly `{"text": string}`; `json` messages
may be any non-null JSON within the size and 32-level depth limits, which the
service checks iteratively so hostile nesting can't overflow the stack.

A device may publish or read only on channels listed in its credential's
`allowedChannelIds`, and only with the matching scope (`channel:publish`,
`channel:read`); an empty list means no channels. A channel outside that list
looks identical to a missing one (404), so a token can't probe for channel IDs.
Admins can read any channel but publish nothing.

Retention is enforced in the application's storage port: one SQL statement
inserts the message and deletes the channel's messages beyond the retention
count. Messages carry an increasing sequence value used as an opaque cursor;
pages are newest first, and the service fetches one extra row to report
`nextCursor` exactly. Bodies are limited by the HTTP edge as well, and message
payloads never reach logs.

## Alternatives

Per-channel membership tables give finer control but need extra admin flows
for a handful of devices. A scheduled cleanup job alone would let storage
exceed its bound between runs. Offset pagination shifts as messages are
trimmed. Unbounded JSON risks memory and CPU abuse.

## Consequences

Two publishes at the same instant can briefly leave a channel one message over
its count; the next publish trims it. Retention has no TTL or scheduled
cleanup yet, and JSON channels are not checked against a JSON Schema. Changing
a channel's type or limits after creation isn't supported. Live WebSocket
delivery and presence build on the same services later.
