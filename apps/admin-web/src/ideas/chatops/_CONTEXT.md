# apps/admin-web/src/ideas/chatops

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "Curtain up" (`/ideas/chatops`): a deploy as an evening at the theatre. Tests report, two people say go, and the show is exactly what was sent.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### curtain-state.ts

- Does: all rules, no React: tests, versions, requests, go's, time, the show, captions and the critic's 16 reviews.
- Exposes: `play`, `pace`, `start`, `review`, `shipped`, `failed`, `PATIENCE`, `BEATS`.
- Careful: changing a test makes a new version and drops the open request. `beat` counts through the show: lights, set, horse, music, over.

### Page.tsx

- Does: the house, the live list of messages, the credits and the kit's `Prompt`.
- How: one timer from `pace`; `useStill` finishes a show at once. The caption is the surtitle above the stage and the live region.
- Careful: the title is on both halves of the curtain, each half shows its side; the real `h1` is for screen readers.

### curtain-cast.tsx

- Does: `Stage` (900x470, floor at 400) and everybody in the house.
- Careful: the horse is two drawings around one seam at x=0; `scene.css` puts them together or apart. In the dark, `Eyes` repeat the positions of the figures.

### sound.ts

- Does: a chime when somebody says go, then fanfare or honk and applause during the show. Made with WebAudio.

### Cover.tsx, cover.css, scene.css, Curtain.css

- Does: `scene.css` is the set at rest (dark, castle, horse). `curtain-cast.tsx` imports it, because the cover shows the stage without `Curtain.css`.
- Careful: the static css is the finished picture; movement is in the last block of `Curtain.css`.

### state.test.ts

- Does: the rules, all 16 shows, random clicking.

## Decisions

- 2026-12-23 The stage shows failed parts as failed instead of blocking them, because the page is about shipping exactly what was approved.
- 2026-12-23 "Let the time run out" is a button, because the clock stands still with reduced motion.
