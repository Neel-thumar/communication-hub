# apps/admin-web/src/ideas/fleet-telemetry

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "Ten boats and a fog bank" (`/ideas/fleet-telemetry`): a paper sea chart where every dot is one message, and fog the visitor pushes by hand is a lost connection.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### chart.ts

- Does: geography in chart units (1100x760, north up): coasts, berths, monster places, `depthAt`, `route` (a way by sea).
- Exposes: `wide` and `tall` plans. Tall is the same chart turned a quarter; `spot`/`back` convert. State only ever holds north-up positions.

### fleet.ts

- Does: the ten boats: course, speed, lines, and `secret` (what each does when fog hides it). `courses` has one point per message.
- Careful: courses and secrets must stay on water; `state.test.ts` checks it.

### sea-state.ts

- Does: all rules, no React. One step is 10 s at sea, 1 s here. Per boat an own channel plus a shared one, 30 messages each; calls are messages in them.
- Exposes: `play`, `start`, `dots`, `waiting`, `told`, `isLost`, `cutOff`, `payload`.
- Careful: `ship.at` is the truth, `ship.last` is what the chart knows. The hollow boat uses only `last`. `owes` makes sure a visitor's action gets its result as a caption once, and idle life gets none. `now: true` runs the steps at once.

### Page.tsx

- Does: the toy. One timer, tied to `sea.t`. Dragging writes to the fog sheets through a ref; the next step reads `held`.
- Careful: boats on the chart are `tabIndex=-1`; the fleet list is their keyboard version. `.ft-last` lets the pointer through, or it would block grabbing the fog.

### Chart.tsx, boats-art.tsx, Legend.tsx, fleet.css

- Does: the printed chart (memo, never repainted), monster, wind, fog sheets; the ten boats (`n` = trips through fog, adds souvenirs); the signs as parts to build.

### sound.ts, Cover.tsx, cover.css, state.test.ts

- Does: horns (off until switched on), gallery still, rules tests with random clicking. `cover.css` also holds the hollow boat style.

## Decisions

- 2026-12-23 The fog is round, so it covers the same boats on both charts.
- 2026-12-23 Moving to one shared channel shows the newest 30 messages of all boats, as if they had always shared it.
- 2026-12-23 The submarine goes quiet without fog, because silence has more than one reason.
- 2026-12-23 Text never moves: speech hangs where it was said, clocks stand at the last dot.
