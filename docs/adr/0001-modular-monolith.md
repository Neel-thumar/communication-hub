# ADR 1: Start with a modular monolith

**Date:** 2026-12-12
**Status:** Accepted for the local foundation

## Context

The hub starts as a small private deployment, but its database and transports
should not dictate how business rules are tested or implemented.

## Decision

Use a pnpm TypeScript workspace, with Node.js 24 and Fastify at the API edge.
Domain code holds shared business types. Application code declares the ports
it needs. PostgreSQL implements those ports, and the API assembles the pieces.
Shared API contracts sit outside the transport. The React/TypeScript admin UI
will consume the API rather than importing persistence or server code.

## Alternatives

Separate services would add network and operational overhead now. A single
package with no explicit dependency boundaries would make coupling harder to
detect as the project grows.

## Consequences

One backend process keeps local operation simple. TypeScript project references
make the compile-time build order explicit. Splitting services or introducing
a broker remains a separate decision if actual deployment needs warrant it.
