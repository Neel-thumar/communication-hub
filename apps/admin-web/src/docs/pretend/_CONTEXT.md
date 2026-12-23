# apps/admin-web/src/docs/pretend

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Demos in the docs that behave like the hub but never use the network.

## Files

### hub.ts

- Does: `PretendHub`: one channel, two devices, messages in memory. `request()` answers like the API for sending, reading, `/devices/me/channels` and `/devices/me/changes`.
- Careful: Shapes are typed with `@hub/contracts`; error texts and the order of checks (400 shape, 401, 403, 404, 400 payload) were recorded from a real hub. Change it when the server changes. Components may not assign to it (React rule): use its methods.

### SendDemo, ReadDemo, ChecksDemo, WaitDemo, SealDemo (.tsx)

- Does: Send a message (`/docs`); bookmark and newest-first order (`/docs/read`); the four checks (`/docs/access`); polling, waiting, WebSocket compared, without timers (`/docs/live`); real encryption with `lib/crypto` (`/docs/encryption`, needs https or localhost).
- Careful: Each says that it is pretend, and what it teaches can be read without pressing anything.
