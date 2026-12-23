# apps/admin-web/src/ideas/dinner-bell

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "Dinner!" (`/ideas/dinner-bell`): a house cut open, where one message reaches every phone and a list shows who read it.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### Page.tsx

- Does: the house, the list, the messages, the cellar (what you really build) and the kit's `Prompt`.
- How: one reducer, one timer: `setTimeout(step, pace(state))`, only while the first section is on screen and motion is allowed. Otherwise actions carry `now: true` and finish at once.
- Careful: layers are DOM order: rooms, people, furniture in front, dog, table, buttons, speech bubbles. Room buttons lie on top of the drawings.

### dinner-state.ts

- Does: all rules, no React. A queue of `events` with times; `now` is the house clock (2.5 s = 1 minute).
- Exposes: `play`, `pace`, `start`, `deed` (label of a room), `hasRead`, `seated`, `dish`.
- Careful: `read` is what the hub knows, `knows` is what the person knows. They differ only for a peek. Never let the list show where people are: the hub can't know.

### dinner-plan.ts

- Does: both floor plans in units of `--u`, and `walk`, which splits a walk into along and down.
- Careful: sizes in `Dinner.css` that sit on the plan (title, list, `--u`) repeat its 1360x720 and 360x602.

### dinner-cast.tsx

- Does: people, furniture, devices, food. Everything is drawn around its own feet at (0,0).

### Cover.tsx, Cover.css

- Does: the still picture for the gallery card; the pan swings on hover.

### Dinner.css

- Careful: the static rules are the finished picture; movement lives in the last block only.

### state.test.ts

- Does: the rules, and random clicking that must always be able to end in dinner.

## Decisions

- 2026-12-23 The wide plan needs 62em and landscape; everything else gets the tall house, because em also catches 200% text.
- 2026-12-23 Room labels follow `--u` with a 12px floor and don't grow with the text size, because they are plates under fixed rooms; the button's name is the same text.
- 2026-12-23 On the tall plan the caption is sticky at the bottom, so the result is visible wherever you press.
- 2026-12-23 The pan sound is on by default: it only plays after pressing the pan, and has a switch.
