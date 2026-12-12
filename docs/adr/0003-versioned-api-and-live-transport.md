# ADR 3: Version REST and live messages independently

**Date:** 2026-12-12
**Status:** Accepted for the local foundation

## Context

Trusted devices need an API that works for both scripts and live clients.

## Decision

Expose request/response APIs under `/api/v1` and use standard WebSocket
connections with versioned message envelopes for live delivery. REST and
WebSocket handlers will invoke the same application use cases. Only health
probes are implemented in the foundation.

## Alternatives

WebSocket-only access would complicate basic scripting and operational probes.
Polling alone would omit push-based delivery and presence.

## Consequences

Clients can use REST independently, but the later WebSocket transport needs its
own contract tests, reconnection semantics, validation, and authorization.
