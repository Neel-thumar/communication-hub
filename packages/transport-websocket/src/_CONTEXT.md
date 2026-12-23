# packages/transport-websocket/src
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Parse client frames and run the live-connection hub.

## Files

### protocol.ts

- Exposes: `parseClientFrame(text)` returning a typed frame or an error code, and the frame size limits.
- Careful: Strict: unknown types and extra fields are rejected. Type lookup uses a `Map` (a plain object accepted `"constructor"`). Frame and payload types live in `@hub/contracts` (`LiveClientFrame`, `LiveServerFrame`, `liveProtocolVersion`, `liveCloseCodes`).

### hub.ts

- Exposes: `snapshot()` for current per-device connection/subscription counts; never includes bearer tokens.

- Exposes: `LiveHub` (`canAccept`, `attach`, `messagePublished`, `readMoved`, `presenceChanged`, `callChanged`, `isSubscribed`, `isWatching`, `dropExpired`, `revalidate`, `closeCredential`, `closeDevice`, `channelUnavailable`, `closeAll`), `LiveSocket`, `LiveOptions`/`defaultLiveOptions` (limits: 5 connections per credential, 50 subscriptions, 80,000-byte frames, 1 MiB send buffer, 30 s heartbeat).
- How: Client frames `subscribe` (optional `after` cursor), `unsubscribe`, `publish` (optional `replyTo` message-id string), `ping`; server frames `hello` (sent on connect), `subscribed`, `unsubscribed`, `published`, `message`, `subscription.ended`, `pong`, `error`. Subscribing re-checks authorization through `MessageService.authorizeChannel`; replay frames go out before `subscribed` and the live feed is gap-free (messages arriving during replay are queued, then deduplicated by cursor). The publisher also receives its own message.
- How: Extra events are opt-in (`watch`: reads, presence, calls, typing, channels), so older clients never see new frames. `read` marks a chat read; `typing` is memory only and needs a subscription. A connection holds presence (`deps.presence`).
- How: `pinging()`/`ponged()` track the newest `notify` message per chat the client has not proved it got (a pong confirms what was sent before its ping). When a connection breaks, the rest go to `deps.undelivered` (push); after a clean close (1000/1001) only messages of the last 2 s do.
- Careful: `revalidate()` reads the database for every connection. Never put it on a short timer: that keeps serverless PostgreSQL awake. Overlapping calls share one further run. `dropExpired()` is the memory-only check for the heartbeat.
- Careful: Slow consumers are cut off (close 1008) once the send buffer passes a limit; pending overflow is 1013; binary 1003; oversize 1009; credential no longer valid 4401; shutdown 1001. Publishing is rate limited per credential through the injected limiter. A failing listener never fails a publish (`MessageEvents` port).
