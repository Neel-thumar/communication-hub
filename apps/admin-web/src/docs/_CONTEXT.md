# apps/admin-web/src/docs

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The public documentation at `/docs`: seven reading pages, an index of all endpoints with a page per group, and errors with limits.

Subfolders: [pretend/](./pretend/_CONTEXT.md) (the demos and their hub in memory), [reference/](./reference/_CONTEXT.md) (every endpoint as data).

## Files

### DocsApp.tsx

- Does: Header, menu, routes. Loaded lazily by `Root` in `App.tsx` for `/docs` and `/docs/*`. No session, no API calls.
- How: `useArrive` brings the reader to the #section on a fresh load too (the browser looks before React has drawn). Old addresses go through `moved.ts` first.
- Careful: A new page needs an entry in `pages.ts`, a route here, and the allowlist in `apps/api/src/http/console.ts` (with its test).

### pages.ts

- Does: The map of the docs: menu, titles, sections, words for Find. `callPages` are the group pages, made from `reference/`.
- Careful: Each page must render exactly these sections in this order; `docs.test.tsx` checks it.

### FirstMessage, ReadReply, Access, Live, Encryption, AgentsDoc, GuideDoc (.tsx)

- Does: The reading pages: `/docs`, `/docs/read`, `access`, `live`, `encryption`, `agents`, `guide`.
- Careful: Button and page names are quoted from the website (`components/`, `pages/`). When a label there changes, change it here.

### ApiIndex.tsx, ApiGroup.tsx, Errors.tsx

- Does: The lookup pages, drawn only from `reference/` and `errors.ts`. No demos here on purpose. An entry never says "see above".

### errors.ts

- Does: Errors by exact text with cause and remedy, limits, rates, WebSocket codes. `slugOf` gives the anchor of an error.
- Careful: `errors.test.ts` compares the texts with the server's source. Limits and rates are not tested: check `packages/application` and `apps/api` when they change.

### examples.ts

- Does: All commands and programs shown on the pages.
- Careful: All were run against a real hub. Run them again after a change. The bot (`loop`) turns each page of messages round, asks again while a page is full and saves its place after every message; losing one of these makes it answer twice or skip. curl blocks have no comment lines: zsh on a Mac fails on `#`.

### find.ts, Find.tsx

- Does: Search over pages, sections, endpoints and errors; dialog opened with the button or `/`.

### moved.ts

- Does: Old addresses (`/docs/api#auth`, `/docs#quickstart`, `/docs/ideas#idea-x` ...) and where they lead now.
- Careful: Never remove a line: the links are in other people's notes. Test: every `/docs` link in the web app, llms.txt, README and API leads somewhere.

### parts.tsx, lang.ts, drawings.tsx, docs.css

- Exposes: `Section`, `Example` (curl/Python/JavaScript, one choice for all pages), `CodeBlock` (dark: you send), `Answer` (light: comes back), `Table`, `Note`, `A`, `origin` (also used by `src/ideas/ideas.ts`).
- Careful: Lime marks message text and nothing else. A dashed frame marks what to replace or copy.

## Decisions

- 2026-12-13 Docs are public and static: they describe the API but expose no data and need no database, so they never wake it.
- 2026-12-23 Rewritten around the first message. Demos only where they explain one thing, none on lookup pages, because people come there to find one line.
- 2026-12-23 Endpoints are data with a test against the server's routes, because hand-written tables had gone wrong unnoticed.
- 2026-12-23 `public/llms.txt` stays hand-written; keep it in step with these pages.

## Open items

- The pairing box on the website says "No key to copy or paste" also for "Script or bot"; step 1 of `/docs` warns about it. Better to fix the box.
