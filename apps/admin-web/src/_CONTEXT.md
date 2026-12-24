# apps/admin-web/src

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Entry point, routing, and global styles of the admin console.

## Files

### main.tsx

- Does: Mounts `<App>` with the real `createHttpApi()` inside `StrictMode`.

### App.tsx

- Exposes: `App({ api })`.
- How: `Gate` shows a spinner while the session is restored, a retry screen when the server is unreachable, the sign-in page when anonymous, and otherwise the routed pages inside `Layout`. Unknown paths redirect to the overview.
- How: `/join` (channel invitation page, token from the URL hash) is routed like `/signup`: inside `AuthProvider`, outside the session gate, so it works signed out (guests) or signed in.
- How: `/signup` (invitation signup, reads the token from the URL hash) sits inside `AuthProvider` but outside the session gate. Inside the gate the role picks the whole route map: admins get `/dashboard`, `/people`, `/settings`, `/security`, `/operations` and everything else redirects to `/dashboard`; members get the device/chat pages and everything else (including admin paths) redirects to `/overview`. The API enforces the same split.
- How: `Root` serves `/linkwell-chat` (the public `ChatApp`, no `/auth/me` call) before the admin `AuthProvider`/`Gate`.
- How: `Root` also serves `/` (`site/home/HomePage`), `/docs/*` (`DocsApp`), `/ideas` and `/ideas/<id>` (`ideas/IdeasApp`), `/terminal` (`terminal/TerminalPage`) and `/agent-connect` + `/agent-connect/watch` (`src/agent/`) outside the admin session. `HomePage`, `ChatApp`, `DocsApp`, `IdeasApp` and `AgentConnectPage` are loaded on demand. The admin Overview is `/overview`.
- How: `/login` is the single sign-in address for admins and users (`LoginRoute`: shows the login form, or redirects a signed-in account to `/overview`). Any other console URL shows the same form when anonymous.
- Careful: `api` is injected so tests pass a fake. Keep the explicit SPA route list in the API's `http/console.ts` in sync with `BrowserRouter`.

### index.css

- Does: Tailwind import, font stacks, focus ring, dialog backdrop, and reduced-motion handling. Also hides `#agent-brief` (the API's agent text inside the HTML shell; React replaces it on start).

### App.test.tsx

- Does: Flow tests with a fake API for auth/session behavior, degraded status, Operations WebSocket availability, channel-switch stale-data protection, and opt-in polling that skips hidden tabs.
