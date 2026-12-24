# apps/admin-web/src/terminal

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The public page `/terminal`: your own computer's shell on your phone, with a desk to try it on. No API calls.

## Files

### TerminalPage.tsx

- Does: Headline, the desk, the phone (typing, ready commands, key row, put away and unlock), release box, how it connects, who gets in, limits.
- Needs: `../site/terminalApp.ts`. Without an install command it says "Coming soon" and offers nothing to install; with one it shows the command, version, size, SHA-256 and source. Takes a `release` prop for tests.
- Careful: The facts come from the mobile project's plan (`_context/terminal.md`), the terminal program's `PROTOCOL.md` and its session. All traffic goes through the hub: do not promise a direct path. Check every sentence against the real thing before the release.

### desk-state.ts

- Does: The demo's rules as a pure reducer: a build that goes on while the phone is away, heat that draws the cat, a tray that costs a mug, a voice that calls the cat to dinner.
- Careful: Nothing the real terminal could not do. A new shell is not visible on the computer, so the laptop shows only the notification (and what the cat types).

### desk-scene.tsx, terminal.css

- Does: The drawing, driven only by the state; colours and motion (prefix `tm-`).

### terminal.test.tsx

- Does: The demo's rules, both release states, typing and the key row.

## Open items

- Not released: `terminalApp.ts` has no install command yet.
