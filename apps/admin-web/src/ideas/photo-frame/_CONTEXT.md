# apps/admin-web/src/ideas/photo-frame
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The idea page "Grandma's wall": photograph a campsite, exactly that crop lands in the frame on her wall, by way of a hub that keeps no file.

## Files
### map.ts
- Does: Geometry of the campsite (1100 x 1000 units): a box per thing for the current `Look`, plus `sights` (what a crop contains), `inFocus` (the camera's text) and `hit` (what a tap means).
- Careful: Drawing, tapping and replies share these boxes. Move a figure here, not in `scene.tsx`. `near` is the widest crop at which grandma recognises a thing.
### replies.ts
- Does: `reply(photo, memory)`: what grandma says and presses, only from what is in the crop. New topic > known topic > small remark > headless > thumb / too small > empty.
### state.ts
- Does: Pure reducer `play` with the hub's rules: sealed file, deleted when all three confirmed or after 14 days, 410 after that, 403 when four files wait (the toy's stand-in for the byte quota).
- How: `step` does one pending thing, `pace` says when, `settle` finishes everything (reduced motion, pause: actions with `now`).
- Careful: A photo stores a copy of `Look`, so later pokes never change it. After `ENOUGH` (7) topics grandma leaves her chair and stands in the scene.
### scene.tsx, faces.tsx, room.tsx
- Does: Drawings. `Campsite` is the live scene, or with `crop` a photo: the same drawing with a smaller viewBox and only the figures that touch it.
- Careful: No SVG ids in `scene.tsx`, it is on the page up to six times.
### Page.tsx, photo-frame.css
- Does: The toy: camera, hub, wall, one timer, envelopes that fly between measured elements (Web Animations).
- Careful: The crop lives in a ref and dragging writes a transform; React renders only when the "In the picture" text changes. Pointers are handled on `.pf-box` by geometry; the buttons in it serve keyboard and screen readers (`detail === 0`).
### after.tsx, Cover.tsx, cover.css, idea.ts, state.test.ts
- Does: The frame from behind (real parts), gallery still, texts and prompt, rules tests with random play.

## Decisions
- 2026-12-23 Photos are drawn again as SVG instead of rasterised, because the CSP blocks `data:` and `blob:` images and they stay sharp.
- 2026-12-23 Idle movement in the scene runs in `steps()`, because every frame repaints the whole SVG.
- 2026-12-23 Tapping a thing aims at it and pokes it; dragging only aims.
