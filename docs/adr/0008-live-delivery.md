# ADR 8: WebSocket live delivery

**Date:** 2026-12-12
**Status:** Accepted for the local foundation

## Context

ADR 3 chose a versioned API with live transport. Devices need to receive
messages immediately, and a script must be able to resume after a dropped
connection without losing or duplicating messages.

## Decision

`/api/v1/live` is a WebSocket endpoint using the existing device bearer tokens.
Authentication happens during the HTTP upgrade, so a bad token never gets a
socket (401/403/404/429). Requests with an `Origin` header are refused: devices
are not browsers, and refusing them closes the cross-site WebSocket hijacking
door. Frames are strict JSON objects with `version: 1`; unknown types and extra
fields are rejected.

The logic lives in `packages/transport-websocket` (`LiveHub`) behind a tiny
socket interface, so it is tested without sockets; `apps/api/src/websocket.ts`
adapts the `ws` library. `MessageService` announces stored messages through a
`MessageEvents` port; the hub delivers them. A failing listener never fails a
publish, because the message is already stored.

Subscribing re-checks scope, allowlist and channel status through the same
`MessageService.authorizeChannel` REST uses. A subscribe may carry the last
cursor seen: missed messages are read from storage and sent before `subscribed`,
while live messages arriving meanwhile are queued and deduplicated by cursor, so
nothing is lost or repeated. The replay is capped (100); `truncated` tells the
client to page REST history. Revoking a credential or disabling a device or
channel through the API closes or ends affected connections at once; changes
made by the operator commands are caught by a 30-second revalidation.

Each connection has a frame rate limit, subscription cap, per-credential
connection cap, heartbeat, and a send-buffer ceiling beyond which the slow
client is disconnected rather than buffered without bound.

## Alternatives

Server-sent events would not allow publishing on the same connection. A message
broker (Redis, NATS) would be needed for several API processes; with one process
it only adds moving parts.

## Consequences

Delivery is at-least-once with client-side resume, not exactly-once, and only
within one API process: running several replicas needs a shared fan-out (for
example PostgreSQL `LISTEN/NOTIFY`) first. The admin console still polls; an
admin live feed needs a cookie-based, origin-checked variant. Plain `ws://` is
for local use; production needs TLS in front.

## Update 2026-12-23

The 30-second re-check of every connection is gone: it kept serverless
PostgreSQL awake for as long as anyone was connected. Connections are now
re-checked after each request that may change access, expiry is checked in
memory, and an hourly re-check covers changes made outside the process (the
command line). So a command-line revocation can take up to an hour to cut a
connection that is already open; REST requests are refused at once as before.
Clients can opt in to more events with `watch`, and phones that are not
connected get a push (FCM) with ids only.
