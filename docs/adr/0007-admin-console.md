# ADR 7: Admin console as a separate single-page app on the public API

**Date:** 2026-12-12
**Status:** Accepted

## Context

Administration needs a usable interface, not curl commands. The developer guide
requires that the admin UI never reach the database or backend internals and
that it use the same use cases as other clients.

## Decision

The console is a React and TypeScript app built with Vite and styled with
Tailwind CSS, in `apps/admin-web`. It depends only on `@hub/contracts` (types)
and calls the public `/api/v1` API. In development and preview, Vite forwards
`/api` to the API so the browser sees one origin: the `SameSite=Strict`,
`HttpOnly` session cookie works unchanged and no CORS is enabled. The CSRF
token lives only in memory and is sent on state-changing requests. In
production, Fastify serves the built console and API together behind a TLS
terminator. Only named console routes and public build assets are served, and
startup fails if the bundle is missing.

All server access goes through one `HubApi` interface (`src/api/client.ts`).
Pages receive it from context, so tests substitute a fake without network.
A 401 on an established session returns the user to sign-in with a notice;
a failed login or the startup session check does not count as expiry.
Data loading uses a small hook that keeps old data only while refreshing the
same request, so one channel's messages never appear under another.
New credential tokens are shown once in a dialog that stays open until the
admin confirms they saved the token. Message bodies are rendered as text, never
as HTML. Dialogs use the native `<dialog>` element for focus handling.

The API gained `GET /api/v1/credentials` (admin only, never returns tokens)
because the console must list credentials.

## Alternatives

Server-rendered pages would couple the UI to backend code. A component library
or a data-fetching framework would add dependencies for a handful of screens.
Deploying the frontend separately would require a same-origin proxy or a
different browser authentication setup. Serving the bundle from Fastify keeps
deployment simple without coupling frontend code to API internals.

## Consequences

Production needs a TLS terminator and a build containing both apps. Fastify
sets the console's Content Security Policy and serves HTML without caching.
Keep the named server routes aligned with the frontend router. Lists are
capped (100 devices, 100 channels, 200 credentials) and the console shows
"100+" at the cap; pagination in the UI
comes with a larger deployment. Messages refreshes on request by default and
polls only when enabled in a visible tab. Device clients can receive live
updates over WebSocket when enabled by the deployment. Operations refreshes
on demand and reports whether WebSocket delivery is available.
