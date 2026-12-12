# AGENTS.md: Context Notes Protocol

You are developing this project. You will not remember this session later.
Leave notes so the next AI (or human) can understand the code **without reading all of it**.

These rules apply to every task: creating, editing, moving, deleting, fixing.

## 1. Where notes live

- Every folder that holds source files has one `_CONTEXT.md`.
- The root `_CONTEXT.md` is also the project map.
- No notes for dependencies, build output, generated files, caches or binary assets.

## 2. Before you work: read in this order

1. Root `_CONTEXT.md`.
2. `_CONTEXT.md` of each folder the task touches.
3. Only the source files those notes point to.

Do not scan the whole project unless the notes are missing or wrong.
Always read a source file before editing it. Never edit from the note alone.

## 3. After you work: update in the same task

| What you did | What to update |
|---|---|
| Created a file | Add its entry in that folder's note |
| Changed behavior, inputs, outputs or dependencies | Update its entry |
| Renamed, moved or deleted a file | Move or remove its entry, fix references to it |
| Created a folder | Add its `_CONTEXT.md`, add it to the root map |
| Made a design choice | Add one line under Decisions |
| Left something unfinished or broken | Add it under Open items |
| Only formatting or a tiny internal fix | Nothing |

A task is **not done** until the notes match the code.

## 4. Folder note format

Every `_CONTEXT.md`, including the root one, **must** have the `> Context note` line right under its title, copied exactly. An AI that opens only this file then knows where the rules are. If a note is missing it, add it.

```markdown
# <folder path>
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: <one sentence>

## Files
### <file name>
- Does: <what it is responsible for>
- How: <approach or flow, only if not obvious>
- Exposes: <main functions, classes, routes, events>
- Needs: <internal files, services, env variable names>
- Used by: <who calls it>
- Careful: <traps, rules that must not break, why it looks odd>

## Decisions
- <YYYY-MM-DD> <choice>, because <reason>

## Open items
- <todo or known bug>
```

Leave out any line that has nothing useful to say.

## 5. Root note: extra sections

Put these above the normal sections:

```markdown
## Project
<what it is, who uses it, 2-3 lines>

## Stack and commands
<languages, frameworks; how to install, run, test, build>

## Folder map
- <folder>/: <one line>

## Project rules
<conventions every change must follow>
```

## 6. Writing style

- Write for an AI reader: short, factual, exact names. No filler.
- Record what the code cannot quickly show: **why**, connections, traps.
- Do not retell the code line by line. Do not paste code blocks from source.
- About 6 lines per file, and about 100 lines per folder note. If longer, cut detail or split the folder.
- Edit the existing entry. Do not append a change history (git does that).
- Never write secrets, keys, passwords or personal data.

## 7. When notes and code disagree

Code is the truth about what happens now. Fix the note.
If the note states a rule or intent that the code breaks, do not guess: tell the user.

## 8. Code comments

Notes do not replace comments. Keep short comments in code for tricky lines.
Line-level detail goes in the code, file-level and project-level detail goes in notes.

## 9. Commands the user may give

- **"init context"**: create notes for an existing project. Go folder by folder, read the code, write only what you verified. Mark guesses with `(unverified)`.
- **"check context"**: compare notes with the code, fix stale or missing entries, list what you changed.

If this is a new, empty project, create the root `_CONTEXT.md` with the first code you write.

## 10. End of every task

Finish your reply with one line:
`Context updated: <notes changed>` or `Context: no update needed (<reason>)`