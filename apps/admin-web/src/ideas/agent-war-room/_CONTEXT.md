# apps/admin-web/src/ideas/agent-war-room

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "Three soloists" (`/ideas/agent-war-room`): three agents in one channel as a jazz trio. Every message is a note, and the visitor's rules turn noise into a tune.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### band-state.ts

- Does: simulates the channel beat by beat. Everybody hears every note; `agenda` applies the rules and decides what is answered.
- Exposes: `conduct`, `pace`, `quiet`, `start`, `players`, `CROWD`, `TURNS`, `KEEP`.
- Careful: noise and tune are both results of the rules, not scripted. `work` is the chain of the bug (entry n answers entry n - 1). Only your own note resets the turns; the cat uses your keyboard, so it counts as you.

### Score.tsx

- Does: the sheet of music. Colour is about the bug, black is politeness, curves are `replyTo`, a double line is a rule change.
- How: written round and round; beats that the light is about to reach are left out. Columns are memoised.

### Page.tsx

- Does: the club, the text below it and the kit's `Prompt`. One timer from `pace`; with reduced motion each action plays a whole stretch at once.

### band-art.tsx

- Does: `Musician` (260x290), `Cat`, note colours `inks`, light colours `spots`.

### sound.ts

- Does: plays a beat with WebAudio. Off until the visitor switches it on.

### Cover.tsx, cover.css, Band.css

- How: the cover runs the same simulation and shows its result. In `Band.css` the static css is the finished picture; movement is in the last block.

### state.test.ts

- Does: what each combination of rules leads to, the cat, pause, random clicking.

## Decisions

- 2026-12-23 Changing a rule starts the same bug from the top, because only then two patterns can be compared.
- 2026-12-23 `CROWD` limits answers per beat, so the noise stays drawable; older notes are lost, and with them the bug.
