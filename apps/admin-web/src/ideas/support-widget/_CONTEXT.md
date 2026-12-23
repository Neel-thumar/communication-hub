# apps/admin-web/src/ideas/support-widget

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "Back in five minutes" (`/ideas/support-widget`): a kiosk on a turntable is the chat bubble of a website. Visitors in front, you in the bath behind, the token on a hook on your side.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### kiosk-lines.ts

- Does: the five customers: what they say (`beats`), your offered answers and where each leads, what you can type for them.
- Careful: a beat with `buys` ends the visit and has no answers; every `to` must exist (tested).

### kiosk-state.ts

- Does: all rules, no React. Three lines (channels), a queue, `events` with times. `now: true` finishes everything a press causes at once.
- Exposes: `play`, `pace`, `start`, `replies`, `visible`, `waiting`, `sideOf`.
- Careful: `turned` counts quarter turns and never wraps; `sideOf` gives the wall. `since` is the cursor a customer arrived at: `visible` hides older messages from them, the bath side shows all. "Start over" keeps a multiple of four, or the kiosk would unwind.

### kiosk-plan.ts

- Does: sizes for the wide and the phone kiosk in units of `--u`, and `pose(plan, angle)`: where every wall and drawing is at an angle.
- Careful: the camera backs off (`push`) so that the wall facing us is always at size 1 without a transform. That keeps text sharp at rest. `fling` moves customers apart while the kiosk stands sideways.

### kiosk-turn.ts

- Does: `useTurn`: motor, spring, leaning people, dragging. Writes styles directly to `[data-wall]` and `[data-spot]`.
- Careful: React must not set `transform`, `visibility` or `zIndex` on those elements.

### kiosk-walls.tsx, kiosk-cast.tsx, Page.tsx

- Does: the four walls (chats, glass, key, cupboard, snail); all drawings, made around the floor between the feet; the page with its panel and timer.
- Careful: at the back the lines are in mirrored order, on purpose. The silhouettes are the same drawings, recoloured by `.bk-shade`; new drawings need `fill="none"` as an attribute for pure lines.

### Behind.tsx

- Does: the four real parts seen from above, and the two requests for the newest sentence in the toy.

### Kiosk.css, Cover.css

- Careful: `Cover.css` is imported by `kiosk-cast.tsx`, because the gallery loads the drawings without the page's css. Movement is in the last block of `Kiosk.css`.

### sound.ts, state.test.ts

- Does: ratchet, thump and bell with WebAudio (switch on the page); rules, geometry and random clicking.

## Decisions

- 2026-12-23 People and tub stay flat and only travel round; just the walls are 3D, because turning flat drawings would show paper edges.
- 2026-12-23 The sideways view is a stop of its own: visitors, wall and you side by side explain the project without a diagram. It also hides the cupboard with the right socks.
- 2026-12-23 With reduced motion the kiosk stands on the new side at once and can't be dragged; nothing else is lost.
- 2026-12-23 The check that stops the key and the limit per visitor belong to the server people build, not to Linkwell. The captions say "your kiosk".
