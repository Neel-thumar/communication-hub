# apps/admin-web/src/ideas/terminal-remote

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "Good computer" (`/ideas/terminal-remote`): a dog show where the dog is your computer, the tricks are the fixed list of commands, and the jury loves disobedience.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### show-state.ts

- Does: all rules, no React. `play` publishes into a chat of 6 messages; the dog reads them in order and turns each into `beats` (act, time, place, effect).
- Exposes: `play`, `pace` (dog's timer), `queuePace` (hedgehogs' timer), `known` (whole-text match), `tricks`.
- Careful: sender is checked in `answer` before the text. `now: true` finishes everything at once. Words in `odd` get a reaction, never a job.

### dog-rig.ts, DogBody.tsx

- Does: `Pose` (numbers) and `draw` (pose to svg attributes); the drawing that takes them. Shared by ring, poster and cover.

### dog-acts.ts

- Does: per act the pose, timed `cues`, `shakes`, where he looks, and the `still` moment used when nothing may move.

### Dog.tsx

- Does: one spring per joint, one animation frame loop, attributes written past React. Also his gait, blinking, and looking at the pointer (`watch`).
- Careful: React must keep getting the same `parts` object, or it would overwrite the animation.

### plan.ts

- Does: positions for the wide and the tall ring in units of `--u`. y is depth: z-index and size follow from it.
- Careful: `good-computer.css` repeats 1040x610, 390 and both horizons.

### Page.tsx, cast.tsx, Standard.tsx, good-computer.css

- Does: the ring, the board of tricks, your phone; all other drawings; the plate "What makes a good computer" with its five parts.

### sound.ts, Cover.tsx, cover.css, state.test.ts

- Does: barks and bumps (off until switched on), gallery still, rules tests with random play.

## Decisions

- 2026-12-23 Springs in a frame loop instead of css keyframes, because every act can be interrupted by the next one and ears and tail must follow by themselves.
- 2026-12-23 The stranger is a member of the chat but not on the dog's list; taken out of the chat he gets a 404 and the dog hears nothing. Two separate locks, two switches.
- 2026-12-23 The dog's timer depends on his beat number, not on the state, because the queue changes the state all the time.
- 2026-12-23 Judge three is a cat. His tail and, in the dark, his eyes give him away; typing "cat" takes off his hat.
