# Personal Communication Hub --- Developer Implementation Guide

**Document type:** Engineering implementation plan and contributor
guide\
**Status:** Proposed baseline\
**Audience:** Developers and technical leads\
**Last updated:** 2026-12-12

------------------------------------------------------------------------

## 1. Purpose of this document

This guide explains how to build the Personal Communication Hub
incrementally. It defines the repository layout, module boundaries,
database migration workflow, API conventions, testing expectations,
local development and deployment process.

The project must remain loosely coupled. The initial implementation
should be simple to run, but its core logic must not depend directly on
a specific database, hosting provider, transport framework or UI.

Read this alongside `ROADMAP.md`. If an implementation choice conflicts
with the roadmap, record the decision in an Architecture Decision Record
(ADR) rather than silently changing the architecture.

## 2. Development rules

1.  Build a modular monolith first. Do not split modules into
    microservices without a demonstrated need.
2.  Keep domain and application code framework-independent.
3.  Put database-specific code in persistence adapters.
4.  Keep HTTP and WebSocket transport code at the edge.
5.  All important business operations must be application use cases
    callable by both API controllers and admin UI.
6.  The admin UI must not query the database directly.
7.  Device clients must use documented APIs, not internal database
    structures.
8.  Use versioned contracts and explicit payload validation.
9.  Every schema change must have a committed migration.
10. No secrets in Git, frontend bundles, screenshots, fixtures or logs.
11. Keep message retention bounded and tested.
12. Prefer small pull requests that complete one vertical feature.
13. Add dependencies only when they solve a concrete problem.
14. Document operational changes and update examples when APIs change.

## 3. Recommended repository layout

Use a monorepo with workspaces. The exact package manager can be
selected by the team; this guide uses `pnpm` as an example.

``` text
personal-communication-hub/
├── apps/
│   ├── api/                         # Backend process / composition root
│   │   └── src/
│   │       ├── bootstrap/           # Dependency wiring and startup
│   │       ├── http/                # Fastify routes, controllers, middleware
│   │       ├── websocket/           # WebSocket gateway and protocol handlers
│   │       ├── jobs/                # Retention and scheduled jobs
│   │       └── main.ts
│   │
│   └── admin-web/                   # React administration console
│       └── src/
│           ├── app/
│           ├── pages/
│           ├── features/
│           ├── components/
│           ├── api/
│           ├── hooks/
│           └── styles/
│
├── packages/
│   ├── domain/                      # Entities, value objects, domain policies
│   ├── application/                 # Use cases and port interfaces
│   ├── contracts/                   # API schemas, WS envelopes, shared DTOs
│   ├── channel-sdk/                 # Channel adapter contract and helpers
│   ├── persistence-postgres/        # PostgreSQL repositories and migrations
│   ├── transport-http/              # HTTP adapter helpers if reusable
│   ├── transport-websocket/         # WS protocol implementation
│   ├── auth/                        # Token verification and authorization policies
│   ├── observability/                # Logger, metrics and tracing abstractions
│   └── python-client/               # Python SDK (may begin as a separate package)
│
├── database/
│   ├── migrations/                  # Ordered, immutable schema migrations
│   ├── seeds/
│   │   ├── development/
│   │   └── test/
│   └── README.md
│
├── plugins/
│   ├── chat/
│   ├── json/
│   ├── api-bridge/
│   ├── ai/
│   └── special-protocol/
│
├── infra/
│   ├── docker/
│   ├── compose/
│   ├── deployment/
│   │   ├── container/
│   │   ├── vm/
│   │   └── kubernetes/              # Future; do not maintain prematurely
│   ├── scripts/
│   └── monitoring/
│
├── docs/
│   ├── adr/
│   ├── architecture/
│   ├── api/
│   ├── protocols/
│   ├── operations/
│   ├── security/
│   └── development/
│
├── scripts/                         # Repo maintenance and developer scripts
├── tests/
│   ├── integration/
│   ├── contract/
│   └── e2e/
│
├── .github/
│   └── workflows/
├── .env.example
├── .gitignore
├── Dockerfile
├── compose.yaml
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── eslint.config.js
├── README.md
├── ROADMAP.md
└── CONTRIBUTING.md
```

### Why this structure?

-   `apps/api` is the composition root: it wires adapters together and
    starts the process.
-   `packages/domain` owns business concepts and rules.
-   `packages/application` owns use cases and the interfaces they need.
-   `packages/persistence-postgres` implements database ports.
-   `packages/contracts` owns externally visible message/API shapes.
-   `plugins/*` contains channel-specific behavior.
-   `infra/*` contains deployment-specific material.
-   `docs/*` records decisions and operating procedures.

Do not create a package for every tiny helper. Split code when it
represents a meaningful boundary or needs independent testing/reuse.

## 4. Dependency direction

Allowed dependency direction:

``` text
apps/api
  ├── packages/application
  ├── packages/domain
  ├── packages/contracts
  ├── packages/auth
  ├── packages/persistence-postgres
  ├── packages/transport-http
  └── packages/transport-websocket

packages/application
  └── packages/domain

packages/persistence-postgres
  ├── packages/application (port contracts)
  └── packages/domain

plugins/*
  ├── packages/channel-sdk
  ├── packages/application (public contracts only)
  └── packages/domain (public types only)

apps/admin-web
  └── packages/contracts (generated or published API types)
```

The domain must not import Fastify, React, PostgreSQL clients, an ORM,
Redis SDKs or cloud provider SDKs.

The frontend must not import backend implementation packages.

If a dependency cycle appears, stop and reconsider the boundary.

## 5. Core domain model

Start with a small set of domain concepts.

### Device

A registered logical client, such as a laptop, phone, server script or
integration.

Suggested fields: - `id` - `name` - `kind` - `status` - `createdAt` -
`lastSeenAt` - optional metadata with strict size limits

### Credential

An authentication credential issued to a principal.

Suggested fields: - `id` - `principalType` - `principalId` -
`tokenVerifier` - `scopes` - `allowedChannelIds` - `expiresAt` -
`revokedAt` - `createdAt` - `lastUsedAt`

Never store the raw token after issuing it.

### Channel

A configured communication resource.

Suggested fields: - `id` - `type` - `name` - `status` - `config` -
`configVersion` - `retentionPolicy` - `maxParticipants` - `createdAt` -
`updatedAt`

Validate `config` against the registered channel type's schema.

### Message

A bounded communication item.

Suggested fields: - `id` - `channelId` - `senderPrincipalId` -
`messageType` - `payload` - `payloadVersion` - `createdAt` - optional
`expiresAt`

Do not store transport-specific connection objects in message records.

### Session

A logical live interaction or connection.

Suggested fields: - `id` - `channelId` - `status` - `createdAt` -
`lastActivityAt` - `expiresAt` - participant references

Treat live connection state separately from durable message history.

## 6. Application use cases and ports

Use cases should express operations, not HTTP routes.

Example use cases: - `CreateChannel` - `UpdateChannelConfiguration` -
`DisableChannel` - `IssueCredential` - `RevokeCredential` -
`ConnectDevice` - `PublishMessage` - `GetRecentMessages` -
`SubscribeToChannel` - `ListActiveSessions` - `ApplyRetentionPolicy`

Define interfaces (ports) needed by use cases. Examples:

``` ts
export interface MessageRepository {
  append(message: NewMessage): Promise<Message>;
  getRecent(channelId: string, limit: number): Promise<Message[]>;
  deleteExpired(before: Date, batchSize: number): Promise<number>;
  deleteOldestExcess(channelId: string, keep: number): Promise<number>;
}

export interface ChannelRepository {
  findById(id: string): Promise<Channel | null>;
  save(channel: Channel): Promise<void>;
  list(): Promise<Channel[]>;
}

export interface CredentialRepository {
  findVerifierById(id: string): Promise<CredentialVerifier | null>;
  save(credential: NewCredential): Promise<void>;
  revoke(id: string, at: Date): Promise<void>;
}

export interface EventPublisher {
  publish(event: ApplicationEvent): Promise<void>;
}
```

These are illustrative contracts, not a demand to copy them unchanged.
Define them around actual use cases and avoid leaking SQL rows or ORM
models.

## 7. Database design and migration workflow

### 7.1 Where database scripts live

All production schema changes belong in:

``` text
packages/persistence-postgres/
database/migrations/
```

Choose one canonical migration location. Recommended:
`database/migrations/`, with the PostgreSQL adapter owning the migration
runner/configuration.

Example:

``` text
database/
├── migrations/
│   ├── 0001_create_admin_accounts.sql
│   ├── 0002_create_devices.sql
│   ├── 0003_create_credentials.sql
│   ├── 0004_create_channels.sql
│   ├── 0005_create_sessions.sql
│   ├── 0006_create_messages.sql
│   └── 0007_add_message_expiry_index.sql
├── seeds/
│   ├── development/
│   └── test/
└── README.md
```

Use the migration tool selected by the team (for example, a SQL-first
migration runner). Do not let application startup silently alter
production schema.

### 7.2 Migration rules

-   Migration filenames are ordered and unique.
-   Applied migrations are immutable. Add a new migration to correct or
    extend schema.
-   Every migration has a clear purpose.
-   Destructive changes require a documented backup/rollback strategy.
-   Prefer expand-and-contract for changes that must support rolling
    deployments.
-   Migrations must be tested against a clean database and a
    previous-version database.
-   Seed data is for development/test only. Production secrets and real
    credentials must never be seeded.
-   Run migrations as an explicit release step or deployment job, not
    independently from every replica.

### 7.3 Typical developer commands

The exact scripts will be added to `package.json`; intended commands:

``` bash
pnpm db:up
pnpm db:migrate
pnpm db:status
pnpm db:seed:dev
pnpm db:reset
```

`db:reset` must refuse to run against a production environment.

### 7.4 Production migration sequence

1.  Build and publish an immutable backend image.
2.  Take/verify a backup according to the release policy.
3.  Run the migration job once using the release image.
4.  Check migration exit status.
5.  Deploy the application version.
6.  Verify readiness and key workflows.
7.  If deployment fails, follow the documented rollback plan. Do not
    assume every schema change can be rolled back safely.

## 8. API contract and versioning

### REST

Prefix all public API routes with `/api/v1`.

Example route families:

``` text
POST   /api/v1/auth/device
GET    /api/v1/devices/me
GET    /api/v1/channels
POST   /api/v1/channels
GET    /api/v1/channels/{channelId}
POST   /api/v1/channels/{channelId}/messages
GET    /api/v1/channels/{channelId}/messages
POST   /api/v1/channels/{channelId}/sessions
GET    /api/v1/sessions
POST   /api/v1/credentials
DELETE /api/v1/credentials/{credentialId}
GET    /api/v1/health
```

Admin-only routes must be clearly separated by authorization policy,
even if they share a controller.

### API conventions

-   Validate every input at the boundary.
-   Use consistent response and error formats.
-   Include request/correlation IDs.
-   Use cursor pagination for histories that may grow.
-   Enforce server-side limits regardless of client query parameters.
-   Use idempotency keys for operations where retries could duplicate
    side effects.
-   Publish OpenAPI documentation from the same schemas where practical.
-   Avoid exposing database column names as public contract guarantees.

## 9. WebSocket protocol

Use a single documented envelope with a version field.

Example client message:

``` json
{
  "version": 1,
  "type": "channel.message.publish",
  "requestId": "req-opaque",
  "channelId": "channel-opaque",
  "payload": {
    "text": "Hello"
  }
}
```

Example server acknowledgement:

``` json
{
  "version": 1,
  "type": "message.accepted",
  "requestId": "req-opaque",
  "messageId": "msg-opaque"
}
```

Specify: - Authentication handshake. - Authorization per channel and
operation. - Message type registry. - Payload validation. -
Acknowledgements and errors. - Heartbeats and idle timeout. - Reconnect
and resubscribe behavior. - Maximum frame and payload sizes. - Rate
limits. - Duplicate/retry semantics.

Do not make the WebSocket protocol depend on Fastify internals. Keep
protocol parsing/validation separate from the WebSocket server adapter.

## 10. Channel plugin development

A plugin is a channel implementation, not an unrestricted server
extension.

Initial plugin lifecycle: 1. Register metadata and type identifier. 2.
Validate configuration. 3. Initialize with a restricted context. 4.
Declare supported capabilities. 5. Handle publish/subscribe/history as
supported. 6. Report health. 7. Shut down cleanly.

The plugin context should provide only approved services (for example,
message persistence, event publishing and logger interfaces). Avoid
passing raw database connections or unrestricted application internals.

### Initial implementation order

1.  Chat plugin.
2.  JSON plugin.
3.  API bridge.
4.  AI channel adapter.
5.  Special protocol example.

### Plugin security

-   Initial plugins are reviewed code shipped with the backend.
-   Do not provide arbitrary script execution or upload-to-execute in
    the admin UI.
-   Validate every payload and plugin configuration.
-   Apply per-plugin timeouts, size limits and permissions.
-   External integrations should eventually run as separate
    workers/services if they need isolation.

## 11. Authentication and authorization implementation

Separate authentication (who is calling?) from authorization (what may
they do?).

Credential verification flow: 1. Receive token over TLS. 2. Parse a
public token identifier if using a selector-plus-secret format. 3. Load
verifier metadata. 4. Verify the secret using a suitable one-way
hash/verifier strategy. 5. Check expiry and revocation. 6. Resolve
principal/device identity. 7. Evaluate scope and channel restrictions
for the requested operation. 8. Update last-used metadata without
creating a write bottleneck on every request.

Never trust a `deviceId`, `role` or `channelId` supplied by the client
without checking it against the authenticated principal's grants.

For admin browser sessions: - Secure, HttpOnly, SameSite cookies. - CSRF
protection for state-changing operations. - Short-lived sessions and
secure logout/revocation. - MFA support should be planned. - Never put
admin master secrets in local storage or frontend source.

## 12. Retention and cleanup implementation

Retention must be enforced in backend services and database cleanup, not
just by hiding old records in the UI.

Initial policy examples: - Chat: keep latest 30 messages per channel. -
JSON: configurable maximum count and/or TTL. - Session presence: expire
on disconnect/idle timeout. - Operational logs: short configured
retention. - Credentials: persist until expiry/revocation/deletion.

Cleanup job requirements: - Runs on a schedule. - Processes bounded
batches. - Is idempotent. - Uses indexes for expiry/order queries. -
Does not log message bodies. - Exposes last-run time, deleted count and
failure status. - Cannot delete channel configuration or credentials
accidentally.

Test edge cases: concurrent publishes, cleanup during reads, expired
messages, channel-specific limits and a cleanup process restarting
midway.

## 13. Admin frontend implementation plan

Build the admin console around operational workflows.

Suggested navigation: - Overview - Live Sessions - Channels - Devices -
Credentials - Messages / Recent Activity - Integrations - Storage &
Retention - Settings

Frontend principles: - Use generated or shared API contracts, not
duplicated handwritten DTOs. - Keep server state separate from local UI
state. - Show connection status as live/stale/unknown, not simply
online/offline without a heartbeat definition. - Confirm destructive
actions such as credential revocation or channel deletion. - Never
display a full credential again after its one-time creation reveal. -
Use accessible keyboard navigation, focus states and clear loading/error
states. - Do not expose internal stack traces or secrets in UI errors. -
UI permissions are for usability; backend authorization remains
authoritative.

## 14. Local development setup

Prerequisites: - Git. - Supported Node.js LTS. - pnpm. - Docker
Engine/Desktop with Compose. - Python 3.11+ when working on the Python
SDK.

Suggested first-run flow:

``` bash
git clone <repository-url>
cd personal-communication-hub

cp .env.example .env
# Edit local-only values in .env.

pnpm install
docker compose up -d postgres
pnpm db:migrate
pnpm db:seed:dev
pnpm dev
```

The repository README must document exact commands, expected local URLs,
test commands and troubleshooting.

### Environment variables

Keep `.env.example` committed with placeholder values and explanations.
Never commit `.env`.

Example categories:

``` dotenv
NODE_ENV=development
PORT=3000
PUBLIC_BASE_URL=http://localhost:3000

DATABASE_URL=postgres://app:local-only-password@localhost:5432/communication_hub

ADMIN_SESSION_SECRET=replace-for-local-development
CREDENTIAL_PEPPER=replace-for-local-development

LOG_LEVEL=debug
MESSAGE_DEFAULT_RETENTION_COUNT=30
MESSAGE_MAX_PAYLOAD_BYTES=65536
```

These names are illustrative. Use a validated configuration module that
fails fast when required settings are missing or malformed. Production
secrets must be provided by the deployment platform or secret manager.

## 15. Docker and deployment

### Container requirements

-   Multi-stage build.
-   Minimal runtime image.
-   Non-root user.
-   Pinned/controlled dependencies.
-   No secrets baked into image layers.
-   Graceful SIGTERM handling.
-   Health and readiness endpoints.
-   Logs to stdout/stderr.
-   Persistent state externalized to database/object storage.
-   Image tagged with commit SHA and release version.

### Local Compose

Compose should provide: - PostgreSQL. - Backend API. - Admin
frontend/dev server. - Optional local mail/test utilities only if
needed.

Do not use Compose service names or local volume paths in application
business logic.

### Deployment stages

1.  Local Compose.
2.  One small container/VM or managed container platform.
3.  Automated build/test/image publication.
4.  Explicit database migration step.
5.  Health-checked rollout.
6.  Backup and restore verification.
7.  Later: Kubernetes deployment descriptors only when operationally
    justified.

Kubernetes manifests should be maintained under
`infra/deployment/kubernetes/` when the team is ready. They must not
become a second source of application configuration.

## 16. CI pipeline

Every pull request should run:

1.  Formatting check.
2.  Lint.
3.  Type checking.
4.  Unit tests.
5.  Build.
6.  Database migration/integration tests against PostgreSQL.
7.  API contract validation.
8.  Dependency/security checks where available.

Protected main branch: - Require passing CI. - Require review for
security-sensitive changes. - Prevent direct pushes where practical. -
Publish immutable release artifacts from tagged releases.

## 17. Testing strategy

### Unit tests

Test domain rules and use cases without a real database or network.

### Repository integration tests

Run against PostgreSQL, not only mocked repositories. Verify
transactions, constraints, indexes and migrations.

### Contract tests

Verify REST schemas, WebSocket envelopes and plugin capability behavior.

### End-to-end tests

Verify workflows such as: - Admin logs in. - Admin creates a channel. -
Admin creates a scoped device credential. - Device connects. - Device
publishes. - Another authorized device receives the message. -
Unauthorized device is rejected. - Admin revokes credential. - Revoked
credential can no longer connect/publish.

### Migration tests

Test both a blank database and an upgrade from the previous released
schema.

## 18. Suggested implementation sequence

Work in vertical slices. Each slice should compile, test and be usable
before the next begins.

### Sprint 0 --- Project skeleton

-   Create monorepo and workspace config.
-   Add lint, formatting, TypeScript and test setup.
-   Add Docker Compose PostgreSQL.
-   Add CI.
-   Add architecture docs and ADR template.

**Exit:** A new developer can run the skeleton locally and CI passes.

### Sprint 1 --- Persistence foundation

-   Select SQL migration runner.
-   Add initial migration and migration tracking.
-   Add database connection pool.
-   Add repository port and PostgreSQL implementation.
-   Add integration tests.

**Exit:** Migrations run predictably; repository tests pass.

### Sprint 2 --- Identity and credentials

-   Admin account/session foundation.
-   Device model and registration.
-   Credential issuance, verifier storage and revocation.
-   Scope and channel authorization policy.
-   Security tests.

**Exit:** Device access is denied by default and permitted only by
explicit grants.

### Sprint 3 --- Channel core and chat

-   Channel domain model.
-   Plugin registry.
-   Chat adapter.
-   Publish and recent-history use cases.
-   REST endpoints.
-   Retention enforcement.

**Exit:** Two devices can exchange chat messages and history remains
bounded.

### Sprint 4 --- WebSocket and JSON channel

-   WebSocket protocol and gateway.
-   Authentication and channel authorization on connection and each
    operation.
-   Reconnect/heartbeat behavior.
-   JSON payload schema validation.
-   Contract tests.

**Exit:** Live delivery works and invalid/unauthorized payloads are
rejected.

### Sprint 5 --- Admin console

-   Login and application shell.
-   Overview and connection status.
-   Channel CRUD/configuration.
-   Device and credential management.
-   Live session view.
-   Storage/retention view.

**Exit:** Routine administration can be performed without SQL access.

### Sprint 6 --- SDK and operational tooling

-   Python client.
-   CLI examples.
-   OpenAPI docs.
-   Deployment container.
-   Backup/restore runbook.
-   Monitoring basics.

**Exit:** A Python script can use the hub independently of the browser.

### Sprint 7 --- Additional channels

-   API bridge with strict SSRF protection.
-   AI channel adapter.
-   Special protocol example.
-   Plugin documentation and compatibility tests.

**Exit:** A new channel can be added without editing unrelated core
modules.

### Later work

-   Second database adapter if there is a real target.
-   Kubernetes packaging if needed.
-   Multi-instance event bus/presence.
-   Multi-tenant model and public onboarding only if the product
    direction changes.

## 19. Pull request checklist

Before merging, verify:

-   [ ] Change has a clear scope and description.
-   [ ] Domain rules are not in controllers or UI components.
-   [ ] No provider SDK leaked into domain/application packages.
-   [ ] API and protocol contracts are updated.
-   [ ] Database changes include migrations.
-   [ ] Authorization is enforced server-side.
-   [ ] Payload sizes and validation are enforced.
-   [ ] Retention behavior is covered where relevant.
-   [ ] Tests cover success and failure paths.
-   [ ] Logs contain no credentials or message bodies.
-   [ ] Documentation and examples are updated.
-   [ ] New architecture decisions have an ADR.

## 20. Documentation to maintain

-   `README.md` --- quick start and project overview.
-   `ROADMAP.md` --- product and infrastructure roadmap.
-   `CONTRIBUTING.md` --- contribution rules.
-   `docs/architecture/` --- diagrams and module boundaries.
-   `docs/adr/` --- architectural decisions.
-   `docs/api/` --- REST/OpenAPI usage.
-   `docs/protocols/` --- WebSocket and channel protocol.
-   `docs/security/` --- threat model and security controls.
-   `docs/operations/` --- deployment, backup, restore, incident and
    upgrade procedures.
-   `database/README.md` --- migration and seed workflow.

Documentation should explain how to operate the current system, not only
the intended future architecture.

## 21. First-week task breakdown

A practical first week for one developer:

**Day 1** - Create repository and workspace. - Add TypeScript, lint,
formatter and test runner. - Add README, roadmap and ADR template.

**Day 2** - Add PostgreSQL Compose service. - Add validated environment
configuration. - Add migration tool and first migration.

**Day 3** - Add domain and application package boundaries. - Implement
one simple repository port and PostgreSQL adapter. - Add integration
test.

**Day 4** - Add Fastify composition root and health/readiness
endpoints. - Add CI pipeline.

**Day 5** - Review dependency direction. - Document local setup and
migration commands. - Confirm a clean clone can run the project.

Do not rush into the full admin UI before the API and domain boundaries
are clear.

## 22. Final developer rule

The most important design test for every feature is:

**Can this feature be tested and used without knowing which database,
hosting provider or browser UI is being used?**

If the answer is no, check whether infrastructure or presentation
details have leaked into the domain/application layer.

The goal is not to make every component replaceable at zero cost. The
goal is to keep changes localized, explicit, testable and documented.
