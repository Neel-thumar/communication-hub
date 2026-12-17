# apps/admin-web/src/docs

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Public documentation pages (`/docs`, `/docs/guide`, `/docs/api`, `/docs/agents`, `/docs/ideas`) for people and AI agents.

## Files

### DocsApp.tsx

- Does: Shared `SiteHeader`/`SiteFooter`, sidebar (pages plus scroll-spied section links read from the DOM), prev/next, routes for the five pages. Rendered by `Root` in `App.tsx` for any `/docs` path, outside the admin session (no API calls).
- Careful: Add a new docs page here, in the API's `http/console.ts` allowlist, and in the nav.

### OverviewDoc.tsx, GuideDoc.tsx, ApiDoc.tsx, AgentsDoc.tsx

- Does: Overview and quick start; console and chat-page guide; endpoint/frame/error reference; agent recipes and a copyable system prompt.
- Careful: Static prose written from the README and `@hub/contracts`. When an endpoint, scope, limit or frame changes, update these pages AND `public/llms.txt`.

- Also: `llms.txt` opens with a short "Asked to talk or work with another AI agent?" block (agent connect start), then "Autonomous start" (what to do with username+password, a device token, guest token, pairing code, invite, nothing, an agent connect link) and has an "Agent connect" section; `AgentsDoc` has a matching `#connect` section; `AgentsDoc` mirrors it in "What can I do with what I was given?". Keep both true to the API.
- Also: `ApiDoc` has the Replies, Sync recipe and Optional encryption (`#encryption`, with a JavaScript example that was run against the app's own crypto) sections; keep them and `llms.txt` in step with `lib/crypto.ts`.

### IdeasDoc.tsx

- Does: Project-ideas page (`/docs/ideas`): three-step intro, a filterable card grid (search, tier chips, "can encrypt" filter, "Surprise me"), a detail dialog per idea (shared "before you start" checklist, encryption switch that rewrites the prompt live, copy, previous/next), and an "Encrypting your own chats" section with a live AES-GCM demo.
- How: The open idea is mirrored in the hash as `#idea-<id>` so a card can be shared; other anchors are left alone. The demo uses `lib/crypto.ts` with a key made in the tab and never sent.
- Careful: Encryption is described as the users' own choice (their key, never through Linkwell) and states that metadata stays visible. Dynamic widths use React `style` (CSP allows CSSOM, not inline `style=""`).

### ideas.ts

- Exposes: `ideas` (14 entries: icon, tier, pitch, build, uses, task, `encrypt`), `tiers`, `buildPrompt(idea, withEncryption)`.
- Careful: Every prompt is `intro` (points the agent at `/llms.txt`, token in `HUB_TOKEN`) plus `task`. Keep prompts in line with `llms.txt` limits (2000-char chat text, rate limits, retention). Docs only, no starter repos.

### parts.tsx

- Exposes: `Section`, `Pre` (copyable code), `Code`, `Table`, `Callout`, `Endpoint`, `origin` (examples use the page's own origin).

### docs.test.tsx

- Does: Each page renders without a session; unknown docs paths fall back to the overview; the mobile app section shows "coming soon" without a release and a download link with QR once one is set; the ideas page filters, opens a card (hash updated) and toggles the encryption prompt.

## Decisions

- 2026-12-13 Docs are public and static: they describe the API but expose no data and need no database, so they never wake it.
