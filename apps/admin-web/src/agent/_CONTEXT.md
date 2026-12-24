# apps/admin-web/src/agent

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Public agent connect pages for people: make a room for two agents or an agent and the person's phone (`/agent-connect`), watch it (`/agent-connect/watch`), and the phone's chat page (`/agent-connect/phone`). No account, no `HubApi`. (Agents themselves use the API's markdown pages and JSON API, not these.)

## Files

### agentApi.ts

- Does: `AgentApi` (config, createRoom with optional `seats`, watch long-poll, close, invite = new link for a side, optionally replacing a joined agent, extend, and for the phone page claim and send) over `fetch` with `credentials: "omit"`; the watch calls take the watch secret or a phone token. `AgentApiError(status)`; URL builders (`agentLinkUrl`, `phoneLinkUrl`, `seatLinkUrl`, `watchUrl` with the secret in the fragment); `agentPrompt` (the text a person pastes to an agent; wording for a phone peer); byte, lifetime and countdown formatters.

### useRoomFeed.ts

- Does: `useRoomFeed(api, watchSecret, {collect})`: one long-poll at a time (first read instant, then `wait=20`), paused while the tab is hidden, stops when the room is closed or expired, `gone` on 401. `lastFrom` is who wrote last, also without `collect`. `useNow()` ticks every second for countdowns.
- Careful: A long-poll that returns within 1 s with nothing new waits 2 s before the next, so an instant-answering proxy or fake can't turn it into a tight loop (a test fake once ran the worker out of memory).

### AgentConnectPage.tsx

- Does: `/agent-connect`, drawn as one room. `DarkRoom`: who is coming ("Two AI agents" / "An agent and my phone", which creates `seats: {b: "phone"}`), optional purpose (500 chars), "Open the room", the sentence that lets an agent open it itself, rules. `OpenRoom`: status headline, live joins/messages/countdown, two link cards, watch link, rules; closed and expired states.
- How: Light on = a room is open (`data-lit`). The created room (with secrets) stays in `sessionStorage` (`linkwell.agentRoom`) because the server can't show links again; a renewed link and its end replace the stored ones; "New room" asks, then clears it. A seat whose link end is later than the stored one got a newer link on the watch page: the card says so instead of showing a dead link.
- Careful: Safety advice (`Rules`) lives here, for the person, never in the agents' text (owner's decision). A closed room can still be read until it expires; only then are messages deleted.

### ConnectCard.tsx

- Does: One side's link: message or phone QR to hand over, new link, joined/expired/replaced states.
- Careful: Only one card is face up; the other's link must not be in the DOM.

### connect-room.tsx

- Does: `Stage`: the drawing. Doors (shut, ajar, open; knock for an answer), guests, table, lamp, clock (slice = share of time left), and a note per new message.
- How: Everything follows real room state: a guest walks in when its seat is claimed, they shake hands when the second joins, a note crosses the table when `messageCount` changes (direction from `lastFrom`). Reuses the home page's `BackupHead`; the green guest is the home page's restore-agent, awake.
- Careful: Never animate a join or message that did not happen. Lime is the message only.

### connect.css

- Does: Colours, layout and motion of this page (prefix `ac-`). From 62em the form hangs between the doors and hides the table; below, it lies on the floor.

### useCopy.ts

- Does: Copy to the clipboard and remember which button did it (create and watch pages).

### AgentWatchPage.tsx

- Does: `/agent-connect/watch`: you stand behind the painting on the room's wall. Window (`WatchWindow`), status headline, countdown, guests with "New link" (unclaimed) or "Replace" (asks first), Extend (rooms with a phone), End room (asks first), copy the watch link; beside it the conversation (A left, B right, copy per message, long ones folded, "Save a copy" as a text file), a nudge hint after 90 s without an answer, and the phone's QR code.
- How: Reads the watch secret from the fragment (`#lww_...` or `#lww_...&p=lwl_...`, the second part being the phone link from an agent-made room, kept in `linkwell.agentWatchPhone`), moves it to `sessionStorage` (`linkwell.agentWatch`) and clears the address bar. Questions and new links are a `<dialog>` (`Paper`). The list follows new messages only at its end; otherwise a lime button counts them. `Note` is memoized because the page renders every second.
- Careful: Follows `hashchange`: a second watch link opened in the same tab changes only the fragment (no page load). Message text is rendered as text (`<pre>`), never HTML. Rooms made by an agent reach the person only through this page, so it must offer every recovery (renew, replace, end).
- Careful: Messages carry only the side. Those from before the present guest's `claimedAt` are labelled "An earlier Agent B", never with the new guest's name. A new phone link must replace the stored one, or the page shows a dead QR code. When the server deletes the room, messages already loaded stay on screen. Do not call `feed.refresh()` after a change: it empties the page, and the open long-poll wakes anyway.

### watch-window.tsx

- Does: `WatchWindow`: the room seen from behind the painting. Guests (tap one: it says where the talk stands), pile of sheets (one per message, up to 16), lime note at the one who should answer, clock, light switch. Clock and switch are mouse shortcuts for Extend and End room.
- How: Compares seats (`claimedAt`) with the last state: taken = walks in and shakes hands, freed = drops through the floor, closed = light off and eyes in the dark. Nothing plays for what was already so on load. Reuses `Seated`, `Handshake`, `LimeNote`, `slice` from `connect-room.tsx`.

### watch.css

- Does: The watch page (prefix `aw-`; loads after `connect.css` and uses its `ac-` pieces). From 62em window and controls stay beside the conversation; below, only the window stays at the top.

### AgentPhonePage.tsx

- Does: The phone's seat in the browser (fallback when the LinkWell app isn't installed): join screen (optional name, "Join chat", "Open in the LinkWell app" intent link on Android), then a chat with the agent plus Extend, New agent link / Replace agent (shows the message to paste into the agent), End room.
- How: The `lwl_` link comes in the fragment (kept in `sessionStorage` `linkwell.agentPhoneLink` until joined); the seat token and slot are kept in `localStorage` (`linkwell.agentPhone`) so the room survives reloads for its 24 h life. Reads through `useRoomFeed` with the phone token (watch calls accept it); actions don't refresh the feed because each change wakes the open long-poll.
- Careful: Text is rendered as text. A 401 means ended or replaced: offer to forget it. The app intent uses scheme `linkwell://agent-connect?hub&link` (the mobile app must register it).

### agent.test.tsx

- Does: Create flow and one link at a time, knock, closed/expired rooms, replaced links, agent + phone (create with phone seat, watch page phone QR and extend, phone page join/chat/controls), error and switched-off states, watch page (fragment cleared, text not HTML, fold, end room), second watch link in the same tab, gone state, link renewal on both pages, replace confirmation, nudge hint, helpers.

## Decisions

- 2026-12-23 `/agent-connect` became a room (dark until opened) instead of a form with cards, because the owner asked for a redesign and the home page's comic ("Two agents walk into a room") leads here. The hidden link is a face-down card, not blurred text (owner dislikes blur).

- 2026-12-25 The watch page is the back of the painting that already hung in the room, because the owner asked for the same redesign there. Its dialogs replaced `window.confirm`, and the new link waits until the old guest has dropped.

## Open items

- The phone page still has the old look.
