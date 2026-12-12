# Personal Communication Hub --- Product & Infrastructure Roadmap

**Document type:** Product, architecture, infrastructure and operations
roadmap\
**Status:** Proposed baseline\
**Audience:** Product owner, architects, developers and operators\
**Last updated:** 2026-12-12

------------------------------------------------------------------------

## 1. Product vision

Build a private, API-first communication hub that lets a small set of
trusted devices, scripts and future integrations exchange information
through configurable channels.

The web interface is an administration console, not a public-facing
social or chat product. Devices and scripts are first-class clients and
should be able to perform the same permitted operations through
documented APIs.

The system should begin as a modest personal deployment while preserving
a practical path to:

-   Replace the database or hosting provider.
-   Run locally, on a VM, in containers or on Kubernetes.
-   Add new communication channel types without rewriting the core.
-   Add external integrations such as Telegram, Google Drive, AI
    providers and user-written scripts.
-   Evolve from personal/private use to a multi-user service, if that is
    ever desired.

**Non-goal:** Build a distributed microservice platform or Kubernetes
deployment on day one. Design for portability; implement only the
operational complexity currently needed.

## 2. Guiding architecture principles

### 2.1 Loose coupling with useful boundaries

Use a **modular monolith** initially: one deployable backend with
clearly separated modules and interfaces. This keeps deployment simple
while avoiding a large, tangled codebase.

Separate the following concerns:

1.  Domain --- channel, message, session, device, credential and policy
    concepts.
2.  Application --- use cases such as create channel, publish message,
    fetch recent messages and revoke credential.
3.  Ports --- interfaces the application needs, such as message
    repository, credential verifier, event publisher and clock.
4.  Adapters --- PostgreSQL implementation, WebSocket transport, HTTP
    API, external integrations and hosting-specific components.
5.  Presentation --- admin UI and API controllers.

Dependencies point inward: domain and application code must not import a
specific database SDK, cloud vendor SDK, web framework or UI package.

### 2.2 Portability is a requirement, not a promise of zero effort

Use standard protocols and formats wherever practical:

-   HTTP/JSON for request-response APIs.
-   WebSocket for live connections.
-   OpenAPI for REST API documentation.
-   JSON Schema for validating JSON channel payloads.
-   PostgreSQL as the initial production database.
-   SQL migrations committed to source control.
-   OCI-compatible containers for portable backend deployment.
-   Environment variables and mounted secrets for runtime configuration.
-   OpenTelemetry-compatible instrumentation where useful.

A provider-specific adapter is acceptable, but provider-specific code
must stay at the infrastructure edge.

### 2.3 Avoid premature abstraction

Do not create generic frameworks for every conceivable future feature.
Define stable interfaces around real boundaries, then add adapters when
there is a real second implementation or portability need.

For example, use a `MessageRepository` interface now, but do not build a
universal database query language.

### 2.4 Security and privacy by default

-   No public signup in the initial release.
-   Admin UI requires admin authentication.
-   Devices authenticate with separate revocable credentials.
-   Credentials have explicit scopes and channel restrictions.
-   TLS is mandatory outside local development.
-   Secrets are never committed to Git or exposed to browser code.
-   Default to minimal retention and bounded message history.
-   Avoid storing message bodies in routine logs.
-   Treat integrations and user-provided scripts as untrusted.

## 3. Initial product scope

### 3.1 Required channel types

  -----------------------------------------------------------------------
  Channel type            Initial behavior        Transport
  ----------------------- ----------------------- -----------------------
  Simple chat             Text messages; retain   REST + WebSocket
                          latest 20--30 messages  
                          per channel             

  JSON channel            Publish and read        REST + WebSocket
                          validated JSON payloads 

  API bridge              Controlled HTTP/webhook REST + outbound HTTP
                          forwarding, with        
                          allowlists and limits   

  AI communication        A channel adapter that  REST + async events
                          sends/receives AI tasks 
                          and results             

  Special protocol        Extensible channel      Adapter-defined
                          implementation for a    
                          defined custom message  
                          format                  
  -----------------------------------------------------------------------

For the first release, chat and JSON are the essential channels. API
bridge, AI and special protocol can be introduced in later milestones.

### 3.2 Channel and participant model

A channel is a configured communication resource. A session is a live
connection or logical interaction involving one or more clients.

A channel should support configuration for:

-   Channel ID and type.
-   Display name and enabled/disabled state.
-   Allowed device identities or credential scopes.
-   Minimum/maximum participant count, where applicable.
-   Read, publish and administrative permissions.
-   Retention policy and maximum message count.
-   Payload size limits and schema/version.
-   Optional expiry and rate limits.
-   Plugin-specific configuration.

Support two-party channels as a common configuration, not a hardcoded
system assumption. Multi-party channels should be possible by
configuration.

### 3.3 Administration console

Initial areas:

-   Overview and service health.
-   Live connections and sessions.
-   Channels and channel configuration.
-   Devices and device identity.
-   API credentials/secrets and scopes.
-   Recent messages, where the administrator has permission.
-   Retention and storage usage.
-   Audit/security events.
-   System configuration and integration status.

The console is private and operational. It should not expose an
unauthenticated public chat page.

### 3.4 Client interfaces

-   Versioned REST API.
-   WebSocket endpoint for live send/receive and presence.
-   Python client package or example SDK.
-   CLI utility for scripts and debugging.
-   OpenAPI document and protocol documentation.

## 4. Target logical architecture

``` text
                 Admin Browser
                      |
                Admin Web UI
                      |
Device / Python ---- HTTP API -------- WebSocket Gateway
CLI / Future SDK          \              /
                           Application Layer
                                  |
              +-------------------+-------------------+
              |                   |                   |
         Channel Module      Identity & Access    Session Module
              |                   |                   |
         Plugin Registry     Credential Policy    Presence
              |                   |                   |
              +-------------------+-------------------+
                                  |
                         Domain / Application Ports
                                  |
             +--------------------+--------------------+
             |                    |                    |
       SQL Repository       Event / PubSub Port    Clock / Config
             |                    |                    |
       PostgreSQL          Local or Redis adapter   Runtime config
```

This is a logical view, not a requirement to deploy every box as a
separate service. In the initial product, these modules live in one
backend process.

## 5. Technology baseline

The following is a practical, portable default. It is not a permanent
lock-in.

  --------------------------------------------------------------------------
  Layer                   Proposed baseline          Reason
  ----------------------- -------------------------- -----------------------
  Backend                 TypeScript on supported    Good API and WebSocket
                          Node.js LTS                ecosystem; portable
                                                     containers

  HTTP framework          Fastify                    Lightweight and
                                                     replaceable behind
                                                     application boundaries

  Admin frontend          React + TypeScript         Mature ecosystem

  UI styling              Tailwind CSS + accessible  Consistent professional
                          component primitives       admin UI

  API contract            OpenAPI 3.x                Language-independent
                                                     client generation

  Live transport          Standard WebSocket         Broad client support

  Primary database        PostgreSQL                 Portable, mature
                                                     relational database

  Data access             SQL-first repository       Avoid leaking ORM types
                          adapter; query builder/ORM into domain
                          only behind adapter        

  Validation              JSON Schema / TypeBox or   Shared, explicit
                          equivalent                 contracts

  Local development       Docker Compose             Repeatable developer
                                                     environment

  Deployment artifact     OCI container image        VM, managed container
                                                     and Kubernetes
                                                     portability

  Observability           Structured logs;           Avoid vendor-specific
                          OpenTelemetry-compatible   monitoring assumptions
                          metrics/traces             

  Tests                   Unit, integration,         Protect modular
                          contract and end-to-end    boundaries
                          tests                      
  --------------------------------------------------------------------------

### Important hosting note

A serverless platform can be added later through adapters, but a
platform built around proprietary stateful objects may not map
one-to-one to a conventional container deployment. Keep the core
portable and treat serverless runtime integrations as optional
deployment adapters.

For the first production deployment, prefer a small managed container/VM
or a provider that supports a standard container and PostgreSQL.
Evaluate free tiers at deployment time; free-tier quotas and policies
change.

## 6. Data architecture

### 6.1 Initial entities

-   `users` or `admin_accounts` --- administrator identities.
-   `devices` --- registered logical device identities.
-   `credentials` --- hashed credential verifiers, scopes, expiry and
    revocation metadata.
-   `channels` --- channel identity, type, configuration and state.
-   `channel_memberships` --- device/channel permissions where explicit
    membership is needed.
-   `sessions` --- live or recently expired connection/session metadata.
-   `messages` --- bounded message history.
-   `schema_versions` --- optional JSON schema registry per channel.
-   `audit_events` --- security-sensitive administrative actions, with
    bounded retention.

Use UUIDs or similarly robust opaque identifiers. Store timestamps in
UTC. Define explicit payload versioning.

### 6.2 Message retention and bounded storage

Do not treat the database as an infinite event archive.

Initial defaults:

-   Chat: latest 30 messages per channel.
-   JSON: configurable latest-N messages or short TTL.
-   Session presence: current state plus short expiry.
-   Operational logs: short retention, for example 24--72 hours
    depending on deployment.
-   Audit events: retain only the minimum necessary for security and
    troubleshooting, with a configurable policy.
-   Credentials and channel configuration: retain until revoked/deleted.

Implement retention as an application policy and scheduled cleanup job,
not as assumptions embedded in UI code.

A retention worker should: 1. Find expired or excess records in bounded
batches. 2. Delete them safely. 3. Record aggregate cleanup results, not
message content. 4. Be idempotent and safe to run more than once. 5.
Expose storage usage and cleanup health.

Add database-level safeguards and indexes. For PostgreSQL, consider
partitioning only if measured volume justifies it; it is not required
for the initial personal deployment.

### 6.3 Database portability

-   Keep SQL migrations as the source of truth.
-   Put SQL and database-specific code in `infrastructure/persistence`.
-   Keep repository interfaces in application/domain contracts.
-   Never return ORM entities from API controllers.
-   Avoid database-specific features in domain logic.
-   Use integration tests against the actual supported database.
-   Document a tested backup and restore procedure.

A different database will still require a migration and adapter
implementation. "Swappable" means the application boundary is protected,
not that every database has identical behavior.

### 6.4 Initial database choice

Use PostgreSQL for the first real deployment. SQLite may be used for
isolated tests or a lightweight local demo, but do not assume that
SQLite and PostgreSQL have identical concurrency, locking or SQL
behavior.

## 7. Channel/plugin architecture

Define a small, versioned channel contract. A channel plugin should
declare:

-   Stable type identifier and version.
-   Configuration schema.
-   Supported capabilities: publish, subscribe, history, presence,
    request/reply, etc.
-   Initialization and shutdown lifecycle.
-   Payload validation.
-   Authorization requirements.
-   Message handling.
-   Error behavior and health status.

Conceptual interface:

``` ts
interface ChannelAdapter {
  readonly type: string;
  readonly version: string;

  validateConfig(config: unknown): ValidationResult;
  initialize(context: ChannelContext): Promise<void>;
  publish(input: PublishInput): Promise<PublishResult>;
  getRecentMessages(input: HistoryInput): Promise<MessagePage>;
  healthCheck(): Promise<HealthStatus>;
  shutdown(): Promise<void>;
}
```

The actual contract should be designed carefully before implementation.
Not every channel needs every capability; use capability declarations
rather than forcing unsupported methods to pretend to work.

### Plugin trust model

For the first release, plugins should be trusted code shipped with the
application and registered at startup. Do not support arbitrary code
upload or execution from the admin panel.

Later options:

1.  Built-in plugins compiled/deployed with the backend.
2.  Separate integration workers communicating over authenticated HTTP
    or a queue.
3.  Sandboxed plugins with explicit resource and permission limits.

A plugin must never bypass the core authorization layer.

## 8. API and protocol plan

### 8.1 REST API

Use `/api/v1` from the beginning. Example resource families:

-   `/auth`
-   `/devices`
-   `/credentials`
-   `/channels`
-   `/channels/{channelId}/messages`
-   `/sessions`
-   `/admin`
-   `/health`

Use consistent error envelopes, pagination, request IDs and idempotency
where retrying a write could otherwise duplicate an action.

### 8.2 WebSocket protocol

Use a documented, versioned envelope, for example:

``` json
{
  "version": 1,
  "type": "message.publish",
  "requestId": "opaque-id",
  "channelId": "channel-id",
  "payload": {
    "text": "Hello"
  }
}
```

Define message types, acknowledgement behavior, heartbeat/ping strategy,
reconnect behavior, authorization checks, maximum frame size and rate
limits.

Do not assume a WebSocket connection is a durable session. Persist only
what is required; recover live state after restart using a documented
reconnect flow.

### 8.3 SDK and CLI

Create a Python SDK after the REST and WebSocket contracts stabilize. It
should:

-   Read credentials from environment variables or a secure local secret
    store.
-   Support timeouts and bounded retries.
-   Never print secrets.
-   Provide typed or documented message methods.
-   Support graceful reconnects.
-   Have tests and versioned releases.

## 9. Identity, authorization and security

### 9.1 Principals

Distinguish: - Administrator identity. - Device identity. - API
credential. - Integration identity.

A device can have more than one credential. A credential should not be
treated as the device itself.

### 9.2 Credential scopes

Example scopes:

-   `channel:read`
-   `channel:publish`
-   `channel:history`
-   `session:connect`
-   `device:read`
-   `admin:channel:manage`
-   `admin:credential:revoke`

Use channel restrictions and expiry as additional constraints. Do not
issue admin-wide credentials to ordinary scripts.

### 9.3 Secret lifecycle

-   Generate high-entropy random tokens.
-   Show a newly generated token once.
-   Store only a secure verifier/hash, not the plaintext token.
-   Support rotation, revocation and expiry.
-   Record creation and last-use metadata.
-   Avoid logging authorization headers.
-   Rate-limit authentication attempts.
-   Use secure, HttpOnly, SameSite cookies for browser admin sessions.
-   Apply CSRF protections where cookie-based state-changing requests
    are used.
-   Use MFA for admin access when practical.

### 9.4 Threat model

Consider stolen device credentials, compromised admin accounts,
malicious payloads, oversized messages, replay attempts, webhook SSRF,
plugin compromise and accidental secret exposure.

For API bridge and webhook features, use outbound destination
allowlists, block private/link-local/metadata IP ranges as appropriate,
validate redirects and limit response size/time. Never build an
unrestricted server-side URL fetcher.

## 10. Infrastructure and deployment evolution

### Stage A --- Local development

-   Git repository.
-   Docker Compose for PostgreSQL and optional supporting services.
-   Backend and frontend run with developer tooling.
-   Seed data for local development only.
-   No real production secrets in `.env` files committed to Git.

### Stage B --- Personal production

-   One backend container.
-   One frontend static build or frontend hosting service.
-   Managed PostgreSQL or a backed-up PostgreSQL instance.
-   HTTPS reverse proxy / platform TLS.
-   Persistent volume only where needed.
-   Scheduled retention worker.
-   Basic uptime, error and database monitoring.

### Stage C --- Portable container deployment

-   Multi-stage Dockerfile.
-   Non-root runtime user.
-   Health/readiness endpoints.
-   Graceful shutdown.
-   Externalized configuration and secrets.
-   Database migration job run before new application version.
-   Container image tagged by immutable commit/release.

### Stage D --- Kubernetes readiness

Do not deploy Kubernetes until there is a real operational need. When
that time comes:

-   Backend becomes a Deployment.
-   Frontend is served separately or through an ingress.
-   PostgreSQL remains managed externally initially.
-   Use Secrets or an external secret manager.
-   Configure readiness/liveness probes and resource requests/limits.
-   Use a migration Job in the release pipeline.
-   Use HPA only after measuring CPU/memory/connection behavior.
-   Add a shared pub/sub adapter if multiple backend replicas need
    cross-instance events.
-   Use a shared session/presence strategy; in-memory maps alone will
    not work across replicas.
-   Use NetworkPolicies, ingress TLS and least-privilege service
    accounts.

### Stage E --- Larger/open service

If the product becomes multi-user or public: - Add tenant/workspace
boundaries to the domain and data model before public onboarding. -
Define tenant isolation and per-tenant quotas. - Add abuse prevention,
account recovery and support operations. - Add stronger audit,
billing/usage controls only if needed. - Separate workloads only where
scaling or reliability evidence justifies it.

## 11. Scaling design: what changes when multiple replicas are introduced?

A single instance can keep live connection state in memory initially.
Before running multiple instances, replace assumptions with explicit
shared adapters:

  -----------------------------------------------------------------------
  Concern                 Single instance         Multi-instance path
  ----------------------- ----------------------- -----------------------
  Live connection         In-memory               Shared
  registry                                        presence/connection
                                                  service

  Event fan-out           In-process              Redis/NATS/PostgreSQL
                                                  notifications or
                                                  equivalent

  Message history         PostgreSQL              PostgreSQL,
                                                  optimized/indexed

  Scheduled cleanup       One worker              Leader/lease or safe
                                                  distributed job

  File/blob data          Not needed initially    Object storage adapter

  Rate limits             In-memory               Shared rate-limit store

  Secrets                 Environment             Secret manager /
                                                  platform secrets
  -----------------------------------------------------------------------

Do not add Redis, NATS or Kafka simply because they are popular. Add the
smallest shared component that solves a demonstrated multi-instance
requirement.

## 12. Observability and operations

Minimum operational features:

-   `/health/live` --- process is alive.
-   `/health/ready` --- required dependencies are available.
-   Structured logs with request/correlation IDs.
-   Metrics: active connections, messages published, API latency,
    errors, database pool usage, cleanup counts and storage usage.
-   No message bodies or secrets in routine logs.
-   Admin-visible system health.
-   Backup and restore runbook.
-   Dependency update and vulnerability review process.

## 13. Testing and quality gates

-   Unit tests for domain policies and use cases.
-   Repository integration tests against PostgreSQL.
-   API contract tests from OpenAPI.
-   WebSocket protocol tests, including reconnect and authorization.
-   Plugin contract tests.
-   End-to-end tests for admin and device workflows.
-   Migration tests from an empty database and from the previous
    release.
-   Security tests for credential scopes, revocation, payload limits and
    webhook restrictions.
-   Load tests only for expected connection/message patterns; do not
    optimize for hypothetical internet-scale traffic.

## 14. Delivery roadmap and acceptance criteria

### Milestone 0 --- Architecture decisions

Deliver: - Architecture Decision Records (ADRs). - Domain glossary. -
Initial API and WebSocket protocol drafts. - Threat model. - Retention
policy. - UI information architecture.

Done when: - The team agrees on boundaries and the initial technology
baseline. - Important trade-offs and known portability limitations are
recorded.

### Milestone 1 --- Repository and development foundation

Deliver: - Monorepo. - TypeScript configuration and lint/test tooling. -
Docker Compose. - PostgreSQL connection and migration runner. - CI
checks. - Health endpoints.

Done when: - A new developer can clone, configure and run the system
from documented instructions. - CI builds and tests the project.

### Milestone 2 --- Identity and secure administration

Deliver: - Admin login. - Device registry. - Credential creation,
hashing, scopes and revocation. - Authorization middleware/policies. -
Initial admin shell.

Done when: - An uncredentialed device cannot access protected
resources. - A restricted token cannot perform operations outside its
scope. - Revocation takes effect promptly.

### Milestone 3 --- Core channels

Deliver: - Channel registry and configuration. - Chat channel. - JSON
channel. - REST publish/read APIs. - WebSocket live delivery. - Bounded
retention.

Done when: - Two authorized devices can exchange messages. - A channel
can be configured for two or more participants. - Message retention is
enforced and tested.

### Milestone 4 --- Operational admin console

Deliver: - Dashboard. - Live sessions/connections. - Channel
management. - Device and credential management. - Storage and retention
controls. - Security event view.

Done when: - Administrative tasks do not require direct database
edits. - UI actions use the same application use cases as the API.

### Milestone 5 --- SDK and API bridge

Deliver: - Python client. - CLI. - API bridge with strict outbound
allowlists and limits. - OpenAPI documentation.

Done when: - A script can authenticate, publish, receive and reconnect
using documented interfaces.

### Milestone 6 --- AI and special protocol channels

Deliver: - AI provider adapter interface. - One provider implementation
if selected. - Special protocol example plugin. - Capability and schema
versioning.

Done when: - New channel implementations can be added without changing
core domain rules.

### Milestone 7 --- Production hardening

Deliver: - Container build. - Deployment automation. - Backup/restore
runbook. - Monitoring and alerts. - Security review. - Retention and
cleanup verification.

Done when: - A release can be deployed and rolled back predictably. - A
database restore has been tested.

### Future milestones --- portability and scale

Only when needed: - Second database adapter. - Kubernetes manifests/Helm
chart. - Shared event bus and distributed presence. - Multi-tenant
model. - External integration workers. - Public onboarding and quotas.

## 15. Architecture Decision Records to maintain

Store decisions in `docs/adr/`. Each ADR should contain context,
decision, alternatives, consequences and date.

Initial ADRs: 1. Modular monolith before microservices. 2.
TypeScript/Node backend and React admin UI. 3. PostgreSQL as initial
production database. 4. REST + WebSocket protocol. 5. Repository/port
boundaries for persistence. 6. Built-in trusted plugins for initial
releases. 7. Bounded message retention. 8. Container-first deployment;
Kubernetes deferred. 9. Credential scopes and device identity model.

## 16. Risks and mitigations

  -----------------------------------------------------------------------
  Risk                                Mitigation
  ----------------------------------- -----------------------------------
  Overengineering for hypothetical    Modular monolith; defer distributed
  scale                               components

  Cloud vendor lock-in                Standard protocols, containers,
                                      provider adapters

  Database abstraction becomes leaky  Repository boundaries and real
                                      adapter tests

  WebSocket state lost on restart     Reconnect protocol; persist only
                                      necessary state

  Admin token compromise              MFA, short sessions, scoped
                                      credentials, revocation

  Arbitrary plugin execution          Trusted built-in plugins initially;
                                      sandbox later

  Unbounded storage                   Retention worker, quotas and
                                      monitoring

  Webhook SSRF                        Destination allowlists and
                                      network-level restrictions

  Multi-instance event delivery gaps  Shared event adapter before
                                      horizontal replicas
  -----------------------------------------------------------------------

## 17. Definition of success for the first useful release

The first useful release is successful when:

1.  An administrator can log in and configure channels.
2.  A device can authenticate with its own restricted credential.
3.  Two devices can exchange chat and JSON messages.
4.  Devices can use REST and WebSocket interfaces.
5.  The admin can see and manage live connections.
6.  Recent history is bounded and automatically cleaned up.
7.  API permissions are enforced consistently.
8.  A Python script can communicate without using the admin UI.
9.  The backend can be built as a standard container.
10. The codebase has clear boundaries so a future database, hosting
    adapter or channel plugin can be added without rewriting the domain.

------------------------------------------------------------------------

## Final architectural recommendation

Start with a **portable modular monolith**, PostgreSQL, TypeScript,
REST + WebSocket, and a React administration console. Use clean
boundaries around persistence, transport, identity, channel plugins,
event delivery and configuration. Package the backend as a container
from the beginning.

Do not start with Kubernetes, microservices, a message broker or
multiple database engines. Preserve the option to introduce them through
documented interfaces and tested adapters when there is a concrete need.
