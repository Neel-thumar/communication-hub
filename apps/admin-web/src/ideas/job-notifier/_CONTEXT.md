# apps/admin-web/src/ideas/job-notifier

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "Nobody watches bread" (`/ideas/job-notifier`): a slow command is a loaf in an oven. Watched it takes 42 long minutes, and as soon as nobody looks the time flies and the message comes by itself.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### oven-state.ts

- Does: all rules, no React: minutes, the three ends (done, fuse, door), the loaf's nerves and its curtain, messages, output lines, captions.
- Exposes: `bake`, `start`, `output`, `code`, `pace`, `BAKE`.
- Careful: every end sends exactly one message. While baking, the power is on and the door is shut.

### Page.tsx

- Does: the stage, buttons, recipe card (your own command goes to the display, the message and the prompt), the phone, three short truths, `Prompt`.
- How: one timer. Not looking means outside, scrolled away (then `jn-news` tells you) or in another tab (`useTab` finishes the loaf after 4 seconds and changes the tab's title).
- Careful: with reduced motion no timer runs; "Go out" finishes the loaf at once. The loaf's eyes follow the pointer through `--look-x`/`--look-y`, set without React.

### Kitchen.tsx, Loaf.tsx, Street.tsx

- Does: the drawings. Both scenes are 1800x700; the oven and the walker stand in the middle, so narrow screens only lose the sides. The floors are drawn very deep, because they are also the background below the stage.

### Cover.tsx, cover.css, oven.css

- Careful: positions on the stage are in `--u` (stage height / 700). The static css is the finished picture; movement is in the last block of `oven.css`.

### state.test.ts

- Does: the rules and random pressing.

## Decisions

- 2026-12-23 Leaving the page's top really counts as not watching, because that is the project's whole point.
- 2026-12-23 The page says that nothing is sent when the whole computer loses power, because the wrapper dies with it. The fuse here only kills the job (137).
