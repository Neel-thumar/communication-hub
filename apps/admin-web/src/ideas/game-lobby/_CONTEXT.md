# apps/admin-web/src/ideas/game-lobby

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The idea page `/ideas/game-lobby`, "Flip the table": four in a row against Vera, where every move is a message and a flipped table is rebuilt by replaying the channel.

## Files

### idea.ts

- Exposes: the `Idea` (texts, colours, the prompt's `task`).

### game.ts

- Does: Pure rules (`judge`, `place`, `winner`), and Vera's `choose` (small alpha-beta search on one mutable grid).
- Careful: `ahead: 2` and `WOBBLE` set her strength. Simulated casual players win about 30% of games, careful ones 40%, with cake most. Playing herself she looks 3 ahead so games usually pass 30 moves.

### game-lobby-state.ts

- Does: The reducer `play(toy, action)`, `pace(toy)` (ms to the next step, or null) and all captions and Vera's lines.
- How: `channel` holds messages, `position` is the board, `discs` are the pieces of plastic (a disc shares its id with its move). Flip: `position` becomes empty, all discs go to the floor. Reading replays this game's messages with `judge`, one per step; discs without a surviving message stay on the table.
- Careful: Moves out of turn, in a full column or after the end are stored and use up retention, like in the hub. Lowering `keep` deletes nothing until the next message, also like the hub. A replay that lacks its start may accept a move that was once rejected; that is honest, not a bug.
- Careful: `beat` changes only when the next step must be timed again, so clicks out of turn can't stall Vera. `now: true` (reduced motion) finishes pending steps at once and cancels Vera's own flip.

### Page.tsx, game-lobby.css

- Does: The scene, the receipt (the channel), the tools, the box with the real parts, and the kit's `Prompt`.
- How: Everything is measured in `--c`, one board cell in whole pixels, from the board's top left corner (`.gl-origin`). `data-phase` on `.gl-room` picks the picture; movement is only in the last block of the css.
- Careful: The scene has `pointer-events: none`, because drawings reach far outside their boxes; only its buttons opt in. `Columns` handles pointers itself (slide and let go) and ignores the click that follows.

### Disc.tsx

- Does: One disc. Its resting place follows from its id, so a mess is always the same; the Web Animations API moves it from the last place to the new one.
- Careful: The oldest disc lands on Vera's head and stays there if its message is gone. Animations are not cancelled in a cleanup: StrictMode would remove every drop.

### game-lobby-cast.tsx, game-lobby-parts.tsx, Cover.tsx, cover.css, sound.ts

- Does: Drawings (Vera, board with real holes, underside of the table), drawings for the box, the gallery cover, and WebAudio clicks that are off until asked for.
- Careful: 100 drawing units are one cell. Vera's eyes look at the column she is about to use, on purpose.

### state.test.ts

- Does: Rules, replay with and without its start, retention, cake, Vera's flip, and random clicking.

## Decisions

- 2026-12-23 The visitor sits down in the middle of a game, because there must be something to flip in the first seconds.
- 2026-12-23 The receipt is not on the table, because the channel is not in the game: a flip can't touch it.
- 2026-12-23 The cake is lost after a flip, because nobody sent it as a message.
