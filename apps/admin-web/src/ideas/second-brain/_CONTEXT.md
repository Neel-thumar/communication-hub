# apps/admin-web/src/ideas/second-brain

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: the idea page "The librarian of loose thoughts" (`/ideas/second-brain`), the last one on the shelf: a mole files your thoughts as Markdown, and without his bookmark (the cursor) he files everything again.

## Files

### idea.ts

- Does: title, pitch and the prompt people copy.

### filing.ts

- Does: the filing system for any text: 21 drawers, word rules, reasons, tags, title, file name.
- Exposes: `sort`, `reason`, `tags`, `titleOf`, `fileName`, `drawers`, `nameOf`.
- Careful: `sort` checks in a fixed order (link, shouting, words, questions, numbers, long, names, short, first letter), and the word in the reason really stands in the text. No regex lookbehind, older Safari can't even load it.

### library-state.ts

- Does: inbox (newest 10), bookmark, the mole's three phases, doubles, captions, the pile, `markdown` (the file people copy).
- Exposes: `begin`, `run`, `busy`, `pace`, `unread`, `doubles`, `pile`, `markdown`.
- Careful: the file is written when "files" begins and the bookmark when it ends, so a fright in between gives a double and never a loss. The mole doesn't look for doubles; the prompt asks for a program that does.

### Page.tsx, Mole.tsx, Things.tsx, library.css

- Does: the wall of drawers (buttons), the mole on his ladder, his desk (writing card, pile of scraps, inbox on a spike with the ribbon, lunch tin, paper bag, basket, lamp, the file), truths, `Prompt`, the link to `/ideas#yours`.
- How: one timer from `pace`; off screen or with reduced motion the reducer settles at once. Mole and ladder are placed by `--c7`/`--r7` (wide) or `--c3`/`--r3` (narrow) and `--tall`. When the wall is out of sight (`down`) he stands at the inbox instead, so on phones you see the theft; the page never scrolls by itself.
- Careful: both `Shower`s stay mounted, or scrolling would play the last one again. `.sb-desk` reaches the edges with 100vw margins, so `.sb-room` must clip.

### Cover.tsx, cover.css

- Does: the gallery cover, drawn with `Mole`.

### state.test.ts

- Does: filing, bookmark, fright, retention, file names, random pressing.

## Decisions

- 2026-12-23 The pile holds one thought from each of the other 15 pages, with a link back, because this page ends the row.
- 2026-12-23 Fixed rules instead of a pretend AI, so a visitor's own text gets a reason that really fits it.
