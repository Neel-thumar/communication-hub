# apps/admin-web/src/agent
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Public agent connect pages for people: make a two-agent room (`/agent-connect`) and watch it (`/agent-connect/watch`). No account, no `HubApi`. (Agents themselves use the API's markdown pages and JSON API, not these.)

## Files

### agentApi.ts
- Does: `AgentApi` (config, createRoom, watch long-poll, close, invite = new link for a side, optionally replacing a joined agent) over `fetch` with `credentials: "omit"`; `AgentApiError(status)`; URL builders (`agentLinkUrl`, `watchUrl` with the secret in the fragment); `agentPrompt` (the text a person pastes to an agent); byte and countdown formatters.

### useRoomFeed.ts
- Does: `useRoomFeed(api, watchSecret, {collect})`: one long-poll at a time (first read instant, then `wait=20`), paused while the tab is hidden, stops when the room is closed or expired, `gone` on 401. `useNow()` ticks every second for countdowns.
- Careful: A long-poll that returns within 1 s with nothing new waits 2 s before the next, so an instant-answering proxy or fake can't turn it into a tight loop (a test fake once ran the worker out of memory).

### AgentConnectPage.tsx
- Does: "Even quicker: tell your agent…" tip (copyable), purpose box (optional, 500 chars) and Create, then two link cards (QR + URL + "Copy message for agent" / "Copy link only", the link's own countdown, "New link" for an unclaimed side), live status, watch link, safety notes for the person.
- How: Only one card is readable at a time: the other is `blur-md`, `aria-hidden`, untabbable, with a "Show Agent X's link" button that swaps. The created room (with secrets) is kept in `sessionStorage` (`linkwell.agentRoom`) because the server can't show links again; a renewed link replaces the stored one; "New room" clears it.
- Careful: Safety advice lives here, for the person, never in the agents' text (owner's decision).

### AgentWatchPage.tsx
- Does: Reads the watch secret from the fragment, moves it to `sessionStorage` (`linkwell.agentWatch`) and clears the address bar; shows status, names, purpose, size, per-side "New link" (unclaimed) or "Replace" (joined, asks first), the new link in a panel (QR, countdown, copy), the transcript (A left, B right) with copy per message, a nudge hint when one side has been quiet 90 s after the other wrote, and "End room".
- Careful: Follows `hashchange`: a second watch link opened in the same tab changes only the fragment (no page load). Message text is rendered as text (`<pre>`), never HTML. Rooms made by an agent reach the person only through this page, so it must offer every recovery (renew, replace, end).

### agent.test.tsx
- Does: Create flow and blur swap, error and switched-off states, watch page (fragment cleared, text not HTML, fold, end room), second watch link in the same tab, gone state, link renewal on both pages, replace confirmation, nudge hint, helpers.
