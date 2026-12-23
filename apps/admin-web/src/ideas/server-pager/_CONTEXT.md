# apps/admin-web/src/ideas/server-pager

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "How are we feeling today?" (`/ideas/server-pager`): Montague, an old server in bed, is dramatic when he is fine and brave when he is dying. The bird is the script: she writes the true numbers, stomps once, and knows one word.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### ward-state.ts

- Does: all rules, no React. One step is one minute: logs grow, cron rotates them, snapshot, alarm. A waiting "status" gets a short step of its own.
- Exposes: `play`, `pace`, `start`, `level`, `disk`, `values`, `peak`.
- Careful: `called` survives a restart on purpose, as in the prompt. An alarm needs `GAP` points of recovery before it may ring again. Actions carry `now` (reduced motion, paused): one minute passes per press, and a restart finishes at once.

### ward-lines.ts

- Does: what Montague says, by level and by scene.

### poses.ts

- Does: his acting. A pose is where the hands are, lean, lids, brows, look, mouth; `poseOf(ward)` picks it; `bend` turns a hand's place into two arm angles.
- How: only transforms change, so css transitions move him from any pose to any other.

### Montague.tsx, Quill.tsx, tools.tsx

- Does: the drawings. The bed scene is 900x460. Worn colours are the chart's colours (`wears`): blanket = disk, nightcap = memory, socks = load.
- Careful: `Arms` is separate because it lies over the blanket; both parts need the same lean. The bird's pen meets the newest point of the highest line only if whatever is under the plot is `88 * --k` high.

### Chart.tsx, Page.tsx, Night.tsx, sound.ts

- Does: the vitals chart (slider and red thread set the mark, hover reads old minutes); the page with its one timer; the bird's log, which says what to build; noises, off until switched on.

### ward.css, cover.css, Cover.tsx

- Careful: `cover.css` holds what the drawings need at rest, because the gallery doesn't load `ward.css`. Movement is in the last block of `ward.css`. On phones the caption sticks to the top, so it is a direct child of `.sp-ward`.

### state.test.ts

- Does: the rules and random pressing.

## Decisions

- 2026-12-23 The script is a character of its own, because "sing" must be ignored by somebody while the patient would love to answer.
- 2026-12-23 "Call only once" can be switched off, because the flood of messages explains the rule better than text.
- 2026-12-23 The bird sleeps when he is off, because a script on the server can't report its own power cut.
- 2026-12-23 The hidden surprise is under the pillow: two old backups, 20% of his disk.
- 2026-12-23 Line colours were checked for colour blindness as a set; change them together.
