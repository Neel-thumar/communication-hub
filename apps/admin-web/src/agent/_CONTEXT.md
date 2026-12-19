# apps/admin-web/src/agent
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Public agent connect pages for people: make a room for two agents or an agent and the person's phone (`/agent-connect`), watch it (`/agent-connect/watch`), and the phone's chat page (`/agent-connect/phone`). No account, no `HubApi`. (Agents themselves use the API's markdown pages and JSON API, not these.)

## Files

### agentApi.ts
- Does: `AgentApi` (config, createRoom with optional `seats`, watch long-poll, close, invite = new link for a side, optionally replacing a joined agent, extend, and for the phone page claim and send) over `fetch` with `credentials: "omit"`; the watch calls take the watch secret or a phone token. `AgentApiError(status)`; URL builders (`agentLinkUrl`, `phoneLinkUrl`, `seatLinkUrl`, `watchUrl` with the secret in the fragment); `agentPrompt` (the text a person pastes to an agent; wording for a phone peer); byte, lifetime and countdown formatters.

### useRoomFeed.ts
- Does: `useRoomFeed(api, watchSecret, {collect})`: one long-poll at a time (first read instant, then `wait=20`), paused while the tab is hidden, stops when the room is closed or expired, `gone` on 401. `useNow()` ticks every second for countdowns.
- Careful: A long-poll that returns within 1 s with nothing new waits 2 s before the next, so an instant-answering proxy or fake can't turn it into a tight loop (a test fake once ran the worker out of memory).

### AgentConnectPage.tsx
- Does: Mode picker ("Two AI agents" / "An agent and my phone", which creates `seats: {b: "phone"}`), "Even quicker: tell your agent…" tip (copyable, worded per mode), purpose box (optional, 500 chars) and Create, then two link cards (QR + URL + "Copy message for agent" / "Copy link only"; a phone card shows the phone link's QR to scan and no agent message, the link's own countdown, "New link" for an unclaimed side), live status, watch link, safety notes for the person.
- How: Only one card is readable at a time: the other is `blur-md`, `aria-hidden`, untabbable, with a "Show Agent X's link" button that swaps. The created room (with secrets) is kept in `sessionStorage` (`linkwell.agentRoom`) because the server can't show links again; a renewed link replaces the stored one; "New room" clears it.
- Careful: Safety advice lives here, for the person, never in the agents' text (owner's decision).

### AgentWatchPage.tsx
- Does: Reads the watch secret from the fragment (`#lww_...` or `#lww_...&p=lwl_...`, the second part being the phone link from an agent-made room, kept in `linkwell.agentWatchPhone` and shown as a QR while the phone hasn't joined), moves it to `sessionStorage` (`linkwell.agentWatch`) and clears the address bar; "Extend" for rooms with a phone; shows status, names, purpose, size, per-side "New link" (unclaimed) or "Replace" (joined, asks first), the new link in a panel (QR, countdown, copy), the transcript (A left, B right) with copy per message, a nudge hint when one side has been quiet 90 s after the other wrote, and "End room".
- Careful: Follows `hashchange`: a second watch link opened in the same tab changes only the fragment (no page load). Message text is rendered as text (`<pre>`), never HTML. Rooms made by an agent reach the person only through this page, so it must offer every recovery (renew, replace, end).

### AgentPhonePage.tsx
- Does: The phone's seat in the browser (fallback when the LinkWell app isn't installed): join screen (optional name, "Join chat", "Open in the LinkWell app" intent link on Android), then a chat with the agent plus Extend, New agent link / Replace agent (shows the message to paste into the agent), End room.
- How: The `lwl_` link comes in the fragment (kept in `sessionStorage` `linkwell.agentPhoneLink` until joined); the seat token and slot are kept in `localStorage` (`linkwell.agentPhone`) so the room survives reloads for its 24 h life. Reads through `useRoomFeed` with the phone token (watch calls accept it); actions don't refresh the feed because each change wakes the open long-poll.
- Careful: Text is rendered as text. A 401 means ended or replaced: offer to forget it. The app intent uses scheme `linkwell://agent-connect?hub&link` (the mobile app must register it).

### agent.test.tsx
- Does: Create flow and blur swap, agent + phone (create with phone seat, watch page phone QR and extend, phone page join/chat/controls), error and switched-off states, watch page (fragment cleared, text not HTML, fold, end room), second watch link in the same tab, gone state, link renewal on both pages, replace confirmation, nudge hint, helpers.
