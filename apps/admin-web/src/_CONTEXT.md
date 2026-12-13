# apps/admin-web/src

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Entry point, routing, and global styles of the admin console.

## Files

### main.tsx

- Does: Mounts `<App>` with the real `createHttpApi()` inside `StrictMode`.

### App.tsx

- Exposes: `App({ api })`.
- How: `Gate` shows a spinner while the session is restored, a retry screen when the server is unreachable, the sign-in page when anonymous, and otherwise the routed pages inside `Layout`. Unknown paths redirect to the overview.
- How: `Root` serves `/commut-chat` (the public `ChatApp`, no `/admin/me` call) before the admin `AuthProvider`/`Gate`.
- How: `Root` also serves `/` (`LandingPage`) and `/docs/*` (`DocsApp`) outside the admin session. The admin Overview is `/overview`.
- Careful: `api` is injected so tests pass a fake. Keep the explicit SPA route list in the API's `http/console.ts` in sync with `BrowserRouter`.

### index.css

- Does: Tailwind import, font stacks, focus ring, dialog backdrop, and reduced-motion handling.

### App.test.tsx

- Does: Flow tests with a fake API for auth/session behavior, degraded status, Operations WebSocket availability, channel-switch stale-data protection, and opt-in polling that skips hidden tabs.
