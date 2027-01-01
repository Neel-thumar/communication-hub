# apps/admin-web/src/site/home

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The public home page (`/`): one message followed down the page through eleven scenes, each with its own colours.

## Files

### BackupAgent.tsx

- Does: The one drawing of backup-agent's head and body (`BackupHead`), shared by every scene that shows it.
- Exposes: `BackupHead` (`look`, `mood` "uneasy" | "relieved", `pupilsClassName`), `backupAgentColor`.
- Used by: Hero, Agents, Journey, Mobile, Finale and `src/agent/connect-room.tsx`. Each scene draws its own limbs and rope around it.
- Careful: The owner wants it lively and focused: not panicked, sad or tired (no drooping brows, no downturned mouth). The close-up in `Agents.tsx` (`Eyes`) copies the eye shape by hand.

### HomePage.tsx

- Does: Scene order, page title, the jump to `#id` after render, and the scroll position after a reload or Back (`sessionStorage` `home-scroll`).

### Scene.tsx

- Exposes: `Scene` (one chapter: `id`, `theme`, `labelledBy`, `stack`), `useActiveStep(count)` (which step is on screen, from positions), `prefersReducedMotion`.
- How: Each scene is sticky inside a taller `.slot` (a real `::after` box; padding does not work for sticky). The next slot overlaps it, so a scene holds still only while it is being covered.
- Careful: The id is on the slot, never on the sticky scene, or `#links` and Back land wrong. `--h` lets tall scenes scroll to their end first. `data-live` marks scenes near the screen. `uncover` scrolls when keyboard focus lands under the next scene. No `overflow: hidden|auto` on a `.scene` with sticky content (use `clip`).

### HomeHeader.tsx

- Does: Pill that hides on scroll down, returns after 160px of scrolling up (`SHOW_AFTER`) or on Tab, and takes the colours of the scene under it (`--bg`/`--ink` of `.scene` or `.uses-world`). Home only.

### ScrollLoop.tsx

- Does: Makes the page endless: `HeroCopy` follows the Finale and the scroll jumps to the real hero. The End key and scrollbar still reach the footer. No copy under reduced motion.
- Careful: `HeroCopy` must stay identical to the hero's first screen, with its entrance animations off.

### home.css

- Does: Font, scene themes, type classes (`display`, `title`, `lead`), `btn`, `msg`, stacking, sleeping scenes, header.

### home.test.tsx

- Does: Links and ids of the whole page, both Mobile release states, the rules of the Features toy and the Finale.

### scenes/

- One `.tsx` and one `.css` per scene; classes start with the scene's prefix (`hero-`, `journey-`...). The story: backup-agent asks "About to delete 40 old backups. OK?", you answer "Keep the newest 5.", and the Finale ends with "Done. 35 deleted." Keep these words and the 40 crates (36 to 40 pale) the same in every scene.
- Hero (`#top`): the question falls down the rope (`hero-fall` > `hero-exit` > `hero-msg`, keep the nesting). New entrance animations must also be switched off for `.hero-copy`.
- Agents (`#agent-connect`): a comic of backup-agent and restore-agent, then your phone. "4 hours" and "24 hours" are the hub's defaults. A panel's right padding must stay at least `--cut`.
- Journey (`#journey`): six beats set by `data-step`; eyes follow the question from its resting points `--x0..--y5`. Must not reveal the answer. The slowest scene: 40 faces.
- Uses (`#uses`): on large screens a 464vw track moves sideways. `useWholePixels` makes it move in whole screen pixels. `World.line` and the `uses-ride*` keyframes hold the same heights: change both.
- Mobile (`#mobile-app`), `mobile-world.tsx`: the typed letters (`typed`) and the turning world (`cover ...svh` ranges) share one clock: change both. Release data comes from `../mobileApp.ts`. The tales below (`.mobile-rest`) state only what the released app does: a push carries ids only, calls are peer to peer without TURN.
- Call (`#call`), `call-state.ts` (pure reducer, time comes in as `now`), `call-world.tsx` (the drawing): you ring your own computer; one agent stays on the phone while three helpers (its subagents) slide down a pole to work in parallel. Speaking cuts its sentence at the word it had reached: `WORD_MS` sets words and cut, and `call-mouth` in the CSS repeats it. Deleting is never done by voice: it needs the button in the chat and the phone's lock, as in the app project's `_context/calls-for-agents.md`. Say that the agent, its voice and its helpers are the user's own: Linkwell only carries the call. A demo: no real call, no sound.
- Terminal (`#terminal`): your computer's terminal on your phone. Each command you tap changes the room at home (dog = the cat jumps, tin opener = it returns, brightness = you see the mess). `run` holds the outcomes; `ls backups` must stay 40 here. Says "coming soon" until `../terminalApp.ts` has an install command. Don't promise a direct phone-to-computer path: it goes through the hub, encrypted.
- Build (`#how`, `#agents`), `build-drawing.tsx`: the prompt relies on the "with phone" start in `llms.txt`; the Finale repeats it, so change both.
- Security (`#security`): the door. `--slope` must match `--lean`. A stranger's bubble is never lime.
- Features (`#features`), `features-state.ts` (pure reducer), `features-cast.tsx`: the toy; it never calls the API. Its rules must match the hub (404 unassigned, 401 disabled, retention, cursor). The owner loves it: don't change the idea or look.
- Finale (`#docs`), `finale-state.ts` (pure reducer), `finale-art.tsx`: the visitor answers, or the answer arrives by itself after 9 seconds or on scrolling on. `#top` coming into view resets it. Holds the start links, docs links and footer.

## Rules for every scene

- The lime message (`.msg`, `--msg`) is the one thing that is the same everywhere. Lime means "the message"; don't use it for decoration.
- Colours come from the scene's variables (`--bg --ink --muted --line --panel`). Text contrast at least 4.5:1.
- Animate only `transform`/`translate`/`scale`/`rotate` and `opacity`. No blur filters, no scroll listeners that set React state, no changing CSS variables per frame, no blanket `will-change`.
- Scroll-linked CSS goes inside both `@media (prefers-reduced-motion: no-preference)` and `@supports (animation-timeline: view())`. Without them the scene must look finished and complete, not hidden. The global reduced-motion rule does not stop scroll-linked animations.
- Endless animations carry the class `loop`.
- Text must stay sharp: at rest it sits on whole pixels, unscaled. Hover and press move it by whole px, without tilt. No endless drift under text.
- CSP: no inline `<style>`, no HTML `style=""`; React `style` props are fine. No remote assets, no `data:` images or fonts.
- Copy states only what the README, `src/docs/` or the API back up. No invented customers, numbers or quotes.
- Works at 320px wide, with touch and keyboard; nothing needs hover.

## Decisions

- 2027-01-02 Calling your computer has its own scene between Mobile and Terminal, because the owner sees it as one of the best features: first talk to the computer, then type on it.
- 2026-12-23 The page tells one funny story with characters instead of listing features, because the owner asked for new content and ideas. No bright colour may fill the screen for long.
- 2026-12-23 No scroll-animation fallback script for browsers without scroll timelines (Firefox before 159), because the owner doesn't want special work for one browser. They get each scene's finished, still state, so that state must always be complete.
- 2026-12-23 Scenes without `data-live` get `animation: none` (`home.css`, all but the hero), because offscreen scroll timelines were 70% or more of the work per frame. So an entrance animation in a scene plays again each time the scene comes back.
- 2026-12-22 Scenes slide over each other instead of one shared background fading, because fading leaves text unreadable halfway.
- 2026-12-22 Native scrolling and CSS only, no animation or smooth-scroll library, to keep it light and predictable.
- 2026-12-22 Agent connect stays right after the hero (owner's call, 2026-12-15).

## Open items

- Journey is the slowest scene to scroll; not tested on a real iPhone or in Safari.
