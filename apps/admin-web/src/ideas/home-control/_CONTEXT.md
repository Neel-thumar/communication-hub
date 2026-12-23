# apps/admin-web/src/ideas/home-control

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "Good night, hens" (`/ideas/home-control`): a yard whose light follows the sun you drag, and a coop door that a Raspberry Pi moves when you write to it.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### coop-state.ts

- Does: all rules, no React. A queue of `events` with times; actions carry `now` (finish everything at once) and `after` (ms since the last change).
- How: hens look at the light and `settle` sends everybody to where `wants` says. A command goes flying > hub (201) > taken > act > reply; only the reply reaches the phone.
- Exposes: `play`, `pace`, `start`, `tonight`, `isIn`, `online`, `goodNight`, `asleep`.
- Careful: `events` with `slow` are life going on (fox, corn eaten, minutes); with `now` they wait for the next press. `online` is false when the Wi-Fi is pulled or Brenda sits on the Pi. When it becomes true again, `heard` fetches what waited, whatever the cause was.

### coop-lines.ts

- Does: all words, and `evenings`: who is stubborn tonight, where, and the one thing that helps. Hens don't talk; captions talk about them.

### coop-plan.ts

- Does: two compositions, `wide` and `tall`, in units of `--u`; the way over the ramp; the arc of the sun. `door`, `perch` and `roof` are in the coop's own coordinates and must match `coop-scene.tsx`.

### coop-motion.ts

- Does: hens walking, the flying letter, the rolling sun, with the Web Animations API. The styles already hold the end position, so without motion everything simply stands there.

### coop-cast.tsx, coop-scene.tsx

- Does: hens and fox, drawn around their own feet at (0,0); coop, door, mailbox (the hub), Pi, hills.
- Careful: use `fill()` and `stroke()` for colours. They mix in `--tint` by `--amt`, which is how the light works; `.gh-lit` sets both back for whatever stands in the lamp.

### Yard.tsx, Page.tsx, After.tsx

- Does: the yard with its buttons; the page, the phone and the one timer; "Behind the red wall" with the visitor's last command as messages.

### home-control.css

- Careful: five palettes on `.gh[data-light]`. The bar's colour follows with `:has`. Static rules are the finished picture; movement is in the last block only.

### Cover.tsx, cover.css

- Does: the still picture for the gallery card; the door goes up a little on hover.

### state.test.ts

- Does: the rules, each evening's solution, and random clicking after which a new evening must always be winnable.

## Decisions

- 2026-12-23 A chat channel instead of json, because the LinkWell app is then the remote control and nobody has to build one.
- 2026-12-23 The Pi opens at sunrise by itself but never closes by itself, because only a person can argue with a hen.
- 2026-12-23 The light changes in hard steps, without colour transitions, because hundreds of shapes would repaint in every frame.
- 2026-12-23 The hidden surprise is the fox: leave the door open in the dark, then close it, and seven are in with six rings.
- 2026-12-23 Labels in the yard follow the picture's size with a 12px floor, not the text size, because they sit on fixed things.
