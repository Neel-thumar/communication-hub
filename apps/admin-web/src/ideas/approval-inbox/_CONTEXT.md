# apps/admin-web/src/ideas/approval-inbox
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "The Ministry of Maybe" (`/ideas/approval-inbox`): a desk from straight above where agents ask for permission on paper and the visitor stamps yes or no before the sand runs out.

## Files
### idea.ts
- Does: title, pitch and the prompt people copy.

### ministry-asks.ts
- Does: all paperwork: about 65 forms (`asks`, keys are "pile.form") with a yes and a no report each, follow-ups, what a yes changes in the `Office`, and what agents write after silence.
- Careful: a form with `later` needs somebody who brings it (`afterYes`, `afterNo`, or a rule in the reducer); a test checks this. Junior's six password forms get a better pen and worse paper through `worn`.

### ministry-state.ts
- Does: every rule, no React. Three slots, each going waiting > stamped > leaving > gone > report > leaving > gone > next form. Deciding puts the outcome into `sheet.decision`; the office changes when the report arrives.
- Exposes: `play`, `begin(seed)`, `TICK`, `waiting`.
- Careful: actions with `now` (sand stopped, reduced motion) are finished by `settle`. Only visitor actions change `caption`, because it is the live region. Never two papers of one agent at once.

### Desk.tsx
- Does: the toy. One interval for all sand; `useArm` sends the minister's arm to the pressed spot with the Web Animations API, outside React state.
- Careful: `DROP` (0.17 s until the rubber lands) is also the delay of `.mm-mark` in the css. Keyboard presses have no position and land on the box for the stamp. The desk renders twice a second, so drawings are memoized.

### Page.tsx
- Does: desk, the open drawer (how it really works, the live "carbon copy" of messages) and the kit's `Prompt`.

### ministry-art.tsx
- Does: hands, stamps, imprints, crest, souvenirs, shredder. Works without css, the cover uses it too.
- Careful: `Imprint` needs one `Worn` mask on the page. Arms are drawn 900 to 2000 units long so that they always reach the edge.

### ministry.css
- Careful: prefix `mm-`. Static css is the desk at rest, all movement is in the last block. `--away` is where hands come from: above, on phones from the right. Below 72em the stamps are a bar that sticks to the bottom and the arm hides; from 46em to 72em the title is under the forms, because the arms need the upper edge.

### sound.ts, Cover.tsx, cover.css, state.test.ts
- Does: the thump (deep drum plus a higher smack for small speakers) and the shredder; the gallery card; the rules, all links between forms, random clicking.

### fonts/
- Does: one handwriting per agent. Six are OFL (`OFL.txt`), `marker.woff2` is Apache 2.0 (`marker-LICENSE.txt`). Keep both licence files.

## Decisions
- 2026-12-23 The potato stamp is a second device: ignored until it is put on the list, then as good as yours, because this shows why the list of senders matters more than the text.
- 2026-12-23 The report comes back to the same place by the same hand, so cause and result need no explanation.
- 2026-12-23 "Go to lunch" lets all sand run out at once, so that silence means no can also be tried with the sand stopped.
- 2026-12-23 Papers may lie crooked, but the words on them are always straight and sharp.
