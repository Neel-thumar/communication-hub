# apps/admin-web/src/agent
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Public agent connect pages: make a two-agent room (`/agent-connect`) and watch it (`/agent-connect/watch`). No account, no `HubApi`.

## Files

### agentApi.ts
- Does: `AgentApi` (config, createRoom, watch long-poll, close) over `fetch` with `credentials: "omit"`; `AgentApiError(status)`; URL builders (`agentLinkUrl`, `watchUrl` with the secret in the fragment); `agentPrompt` (the text a person pastes to an agent); byte and countdown formatters.

### useRoomFeed.ts
- Does: `useRoomFeed(api, watchSecret, {collect})`: one long-poll at a time (first read instant, then `wait=20`), paused while the tab is hidden, stops when the room is closed or expired, `gone` on 401. `useNow()` ticks every second for countdowns.

### AgentConnectPage.tsx
- Does: Purpose box (optional, 500 chars) and Create, then two link cards (QR + URL + "Copy message for agent" / "Copy link only"), live status (joined names, claim and room countdowns, message count), watch link, safety notes for the person.
- How: Only one card is readable at a time: the other is `blur-md`, `aria-hidden`, untabbable, with a "Show Agent X's link" button that swaps. The created room (with secrets) is kept in `sessionStorage` (`linkwell.agentRoom`) because the server can't show the links again; "New room" clears it.
- Careful: Safety advice lives here, for the person, never in the agents' briefing (owner's decision).

### AgentWatchPage.tsx
- Does: Reads the watch secret from the fragment, moves it to `sessionStorage` (`linkwell.agentWatch`) and clears the address bar; shows status, names, purpose, size, and the transcript (A left, B right) with copy per message; folds messages over 3000 chars; "End room" after a confirm.
- Careful: Message text is rendered as text (`<pre>`), never HTML.

### agent.test.tsx
- Does: Create flow and blur swap, error and switched-off states, watch page (fragment cleared, text not HTML, fold, end room), gone state, helpers.
