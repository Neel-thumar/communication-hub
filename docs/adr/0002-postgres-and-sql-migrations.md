# ADR 2: PostgreSQL with explicit SQL migrations

**Date:** 2026-12-12
**Status:** Accepted for the local foundation

## Context

The hub needs durable records and a reproducible schema, with a practical path
from a local machine to a managed database.

## Decision

Use PostgreSQL 16 via Docker Compose for development, `pg` in the persistence
adapter, and dbmate for ordered SQL in `database/migrations/`. Run migrations
explicitly and track them in the database. Keep SQL and row mapping out of the
domain and application packages.

## Alternatives

SQLite would simplify installation but would not validate PostgreSQL semantics.
An ORM or schema synchronization at startup adds a tooling or deployment
contract that the project does not need for this slice.

## Consequences

Integration tests need real PostgreSQL. Replacing the database will still require
a new adapter and schema/data migration. The application port prevents SQL
changes from automatically leaking into other packages.
