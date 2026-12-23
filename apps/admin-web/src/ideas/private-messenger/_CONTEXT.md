# apps/admin-web/src/ideas/private-messenger

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "No grown-ups" (`/ideas/private-messenger`): a tree house whose rope ladder is an invitation link with rules you choose, and Kevin, a grown-up in disguise, who tries every one of them.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### tree-state.ts

- Does: all rules, no React. A person goes ground > foot (asks the owl) > up > waits (approval) > in > falls > ground, driven by the queue `todo`.
- How: actions carry `now` (finish everything at once) and `after` (ms since the last change). Follow-ups go to the front of `todo` (`first`), new wishes to the end (`last`), so only one person climbs at a time.
- Exposes: `play`, `pace`, `start`, `canRead`, `awkward` (Kevin is in and nobody knows him), `honest`, `outfit`, `KEEPS`.
- Careful: copies `packages/application/src/invites.ts`: a request that waits for approval already counts as a use, a wrong-audience try doesn't, history starts when somebody really joins, and a removed guest can come back through a link that still works. `left === 0` with `hangs` true means somebody is on the last use.

### tree-lines.ts

- Does: all words, the field names of the tags, and the hub's own sentences (`badLink`, `signIn`), copied from the API and the join page.

### tree-cast.tsx, tree-scene.tsx

- Does: people (heads around (0,0), bodies with their feet at (0,0)), Kevin's six outfits, the owl; house, trunk, canopy, and one drawing per rule for the rungs.
- Careful: scenery and people are `memo`; pass constants for `look`, not new arrays.

### tree-motion.ts

- Does: walking, climbing and falling with the Web Animations API, between places measured when the move starts.

### Page.tsx, After.tsx

- Does: the stage (one reducer, one timer) and the part under the ground, which shows your ladder as the real request.

### tree.css

- How: two grids with the same elements: tall (base) and wide (from 70em). `--hx` is the middle of the hatch in the house and must match the middle of the ladder's column.
- Careful: movement lives in the last block only.

### Cover.tsx, cover.css

- Does: the still picture for the gallery card; Kevin stretches on hover.

### state.test.ts

- Does: the link rules, Kevin's story, and random pressing that must never get stuck.

## Decisions

- 2026-12-23 Changing a rule while the ladder hangs pulls it up, because the hub can't edit a link, only revoke it.
- 2026-12-23 The toy has one ladder at a time; the text below says that a channel can have 20.
- 2026-12-23 Kevin's true story (five attempts, or the name in the bark) is not announced anywhere: it is the page's surprise.
