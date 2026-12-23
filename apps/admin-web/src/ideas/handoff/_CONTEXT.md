# apps/admin-web/src/ideas/handoff

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "The other end of the desk" (`/ideas/handoff`). The page is a building with one post tube from the laptop to the Pi; the hub is the sorting office halfway. Also the home of "what the hub sees when you encrypt".

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### post-state.ts

- Does: rules without React or crypto: letters, legs of the flight, keys of the Pi and the clerk, `sealedOnly` (the channel setting `encrypted`), captions, the clerk's lines.
- Exposes: `begin`, `deliver`, `clerk`, `improve`, `legs`, `KEY_TIME`, `short`.
- Careful: here a seal is only known by its key id. `payload` is what was sent, `onward` what the office passed on.

### hooks.ts

- Does: `usePayload` (real ciphertext of the draft), `useReadings` (really tries the keys), `useScramble`, `useStops` (measures the stops), `useRide` (scrolls along with the capsule).
- Needs: `lib/crypto.ts` (`encryptText`, `decryptText`).
- Careful: `useRide` runs only after a click on "ride along" and gives the page back on any wheel, touch, click or key.

### Page.tsx

- Does: the three floors and the kit's `Prompt`. Nothing typed here leaves the page.
- Careful: the payload shown on the laptop is the one that is sent; after each sending a new one is made with a fresh IV.

### post-art.tsx, Cover.tsx, cover.css

- Does: `Capsule`, `KeyShape`, `Clerk` (440x400), `Pi`, and the gallery cover.

### desk-art.tsx, desk.css

- Does: the first floor: `Writer` (the woman, the window and the pigeon), `Hands` (holding the capsule over the funnel), `Feet`, `Inside` (what lies in the four drawers).
- Careful: her arms are in two drawings: elbows in `Writer`, forearms in `Hands`, which is sized by `--tube` so the held capsule equals the falling one. A phone shows one stretched arm, a wide screen two. The desk's edge is `--key-up`, measured by `useStops`.

### Post.css

- How: each floor draws its own piece of tube at `--tube-right`; capsule and key are positioned from the top of the building with measured pixels. Movement is in the last block.

### state.test.ts

- Does: the rules together with real encryption, and random clicking.

## Decisions

- 2026-12-23 The key travels on a string outside the building, and the Pi can't open anything before it arrives, because where the key goes is what people get wrong.
- 2026-12-23 The clerk may change a letter, because only a seal makes that visible.
