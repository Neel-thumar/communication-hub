# apps/admin-web/src/ideas

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: `/ideas`, the public project ideas: a gallery, and one page of its own (a small playable world) per idea.

## Files

### types.ts, ideas.ts

- Does: the `Idea` shape; the registry that finds every `<id>/idea.ts` by itself and sorts by `order`; `buildPrompt` (intro, task, optional encryption part).
- Careful: `order` must be unique. It also decides the "Next idea" door and keeps dark and light pages alternating.

### kit.tsx, kit.css

- Does: what all pages share: `Prompt` (copy button, encryption switch), `useAwake`, `useStill`, `useMedia`, `useReducedMotion`, `useCopy`, the bar and the next door.
- Careful: a page sets `--bg`, `--ink`, `--accent` through `idea.ts`; prompts on another background set `--prompt-bg` / `--prompt-ink`. Pages override with `.idea[data-idea="<id>"] .idea-…`.

### speaker.ts

- Does: `speaker(audio, boost)`, what every page with sound plays into instead of `audio.destination`: louder, with a limiter.
- Careful: sounds need something above about 250 Hz, small laptop speakers can't play less. The `boost` of a page brings its sounds to a peak of roughly 0.4 to 0.8.

### IdeasApp.tsx

- Does: routes `/ideas` (Gallery) and `/ideas/<id>` (lazy `<id>/Page.tsx` in the shell: bar, focus on the main part, next idea). Unknown ids go to `/ideas`.
- Used by: `App.tsx`. The server must also know the paths: allowlist in `apps/api/src/http/console.ts`.

### Gallery.tsx

- Does: `/ideas`: flip book, the "I have … and …" sentence, the quilt of worlds, "Or have your own" with the kit's `Prompt`.
- Needs: `gallery-plan.ts`, `gallery-cover.tsx`, `FlipBook.tsx`, `kit.tsx`, `ideas.ts`.
- Careful: shows only ideas whose folder has a `Page.tsx`. The wish is state; the address (`?time=&have=`) only remembers it for the way back. Links need the class `idea-card` (hover of the covers). Arriving with a hash (`/ideas#yours`) it scrolls there itself, because the page renders after the navigation.

### FlipBook.tsx

- Does: a book cut in half: left cover = "When …", right cover = "then …".
- Careful: a page is a whole cover at 200% width, so its middle is the hinge. A turn is one two-sided sheet (`Leaf`): old picture of the side it leaves on the front, new picture of the side it lands on as its back; the landing half keeps its old picture (`over`) until the sheet is down. "Turn both" is one sheet from the right. The sheet is removed on `animationend`, and never drawn with reduced motion. No `overflow` or `opacity` on `.gy-leaf`, that flattens the 3D. Turning runs in a transition, so the old page stays until the next cover has loaded.

### gallery-plan.ts

- Does: pure data and logic: `halves` (both half sentences and what you need at home, per idea), `choose`, `readWish`/`writeWish`, `quilt` (widths in twelfths, rows always full), `ownIdea` (the prompt for your own idea).
- Careful: a new idea needs an entry in `halves`; without one it is only missing from the book and from "what you have". A test checks this.

### gallery-cover.tsx

- Does: `CoverArt` (lazy cover; a drawn stand-in if it is missing or broken), `LateCover` (loads near the screen), `warmUp`.

### gallery.css

- Careful: prefix `gy-`. Below 60em the widths come from nth-child, above from `data-span`; keep the two apart. `content-visibility` only on wide screens, where row heights are fixed, otherwise `#yours` lands in the wrong place.

### gallery.test.tsx

- Does: every idea reachable for any wish, book to prompt, full rows for 0 to 40 ideas.

### ideas.test.tsx

- Does: for every idea: unique order without gaps, page and cover exist, readable colours, a sound prompt, and the page really renders with its title.

## Folders

One per idea: `idea.ts` (texts, colours, prompt), `Page.tsx`, `Cover.tsx` (still picture for the gallery), a pure `*-state.ts` reducer with `state.test.ts`, own css with its own class prefix, own `_CONTEXT.md`. To add an idea: make the folder, add its `halves` entry. If an idea is renamed or removed, also update `pile` in `second-brain/library-state.ts` (one line from every other page).

## Decisions

- 2026-12-23 `intro` says that message lists are always newest first, also with `after`, because a program that assumes the opposite repeats or misorders commands.
- 2026-12-23 Every idea is its own world instead of a card with a dialog, because playing with it explains it faster than text.
- 2026-12-23 The toys run only in the browser and never call the API, but follow the hub's real rules (404, 403, retention, cursors). If the hub changes, check them.
- 2026-12-23 The gallery filters with a sentence and never hides an idea, because a filter bar feels like a shop.
- 2026-12-23 A `Cover.tsx` must look right without its page's css, because the gallery never loads that. Shared resting styles go in a file the drawing imports (see `chatops/scene.css`).
