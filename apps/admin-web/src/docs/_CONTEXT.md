# apps/admin-web/src/docs

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Public documentation pages (`/docs`, `/docs/guide`, `/docs/api`, `/docs/agents`) for people and AI agents.

## Files

### DocsApp.tsx

- Does: Shared `SiteHeader`/`SiteFooter`, sidebar (pages plus scroll-spied section links read from the DOM), prev/next, routes for the four pages. Rendered by `Root` in `App.tsx` for any `/docs` path, outside the admin session (no API calls).
- Careful: Add a new docs page here, in the API's `http/console.ts` allowlist, and in the nav.

### OverviewDoc.tsx, GuideDoc.tsx, ApiDoc.tsx, AgentsDoc.tsx

- Does: Overview and quick start; console and chat-page guide; endpoint/frame/error reference; agent recipes and a copyable system prompt.
- Careful: Static prose written from the README and `@hub/contracts`. When an endpoint, scope, limit or frame changes, update these pages AND `public/llms.txt`.

- Also: `ApiDoc` has the Replies, Sync recipe and Optional encryption (`#encryption`, with a JavaScript example that was run against the app's own crypto) sections; keep them and `llms.txt` in step with `lib/crypto.ts`.

### parts.tsx

- Exposes: `Section`, `Pre` (copyable code), `Code`, `Table`, `Callout`, `Endpoint`, `origin` (examples use the page's own origin).

### docs.test.tsx

- Does: Each page renders without a session; unknown docs paths fall back to the overview.

## Decisions

- 2026-12-13 Docs are public and static: they describe the API but expose no data and need no database, so they never wake it.
