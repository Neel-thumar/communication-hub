# apps/admin-web/src/ideas/audit-notary

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "The scarf that can't lie" (`/ideas/audit-notary`): a hash-chained log as a knitted biscuit register.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### sha256.ts

- Does: synchronous SHA-256, so the rules stay pure and work on plain http. Tested against the platform's own.

### scarf-state.ts

- Does: all rules, no React. A row is `{seq, prev, body, hash}`; faults are never stored, always worked out (`faultOf`).
- Exposes: `play`, `start`, `faultOf`, `firstFault`, `proper` (the row as it should be), `differing`, `stitches`, `claimed`.
- Careful: two kinds of fault. `words`: hash is not made from this row. `link`: `prev` is not the hash before. Mending a row breaks the next one; that is the point of the page.

### Page.tsx

- Does: the table, the scarf, the editor, the underside and the kit's `Prompt`.
- How: the only timer walks the moth while `checking`. Two layouts: lying (wide) and hanging (phones and large text). Hanging puts the editor and the moth inside the list item and the captions in a sticky foot.

### scarf-art.tsx

- Does: drawings. `Patch` draws a hash as 16x16 stitches, one per bit, row by row, dark for 1.

### Scarf.css, cover.css, Cover.tsx

- Careful: `--s` is one stitch; `--step` (17.6 stitches) must match patch plus gap. `--sag` counts snapped links before a row.

### state.test.ts

- Does: hash vectors, each fault, what only the witness catches, random clicking.

## Decisions

- 2026-12-23 The hole moves on by one patch instead of the whole rest fraying, because that is what really happens in a hash chain.
- 2026-12-23 The moth compares the scarf with the tin only when nothing else is wrong: a chain proves that words are unchanged, not that they are true.
