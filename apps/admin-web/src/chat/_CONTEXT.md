# apps/admin-web/src/chat

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The public chat pages, a messaging-app UI over the device REST API, needing no admin login. `/commut-chat` (`mode="device"`): sign in with device name + token, chats are the device's assigned channels. `/commut-chat/new` (`mode="token"`): add any token + chat ID, no sign-in.

## Files

### ChatApp.tsx

- Does: Page shell (sidebar plus conversation, mobile switches between them; on desktop the sidebar is drag/keyboard resizable, 260-560px, double-click resets, width kept in its own `commut-chat:sidebar-width` key), theme (system/light/dark via `data-theme`), CSS variables for accent, bubble radius and text size, dialogs, per-chat drafts.
- Exposes: `ChatApp({ api?, mode? })`; `api` is injectable for tests.
- How: Device mode shows `LoginScreen` until there is a session, then refreshes the channel list on sign-in, every 60 s while visible, and on demand; a 401 signs out with a notice. No session means no chats are passed to the engine.
- Needs: `useChatStore`, `useConversations`, `chat.css`.

### useChatStore.ts, storage.ts

- Does: Chats, settings and (device mode) the session in one `localStorage` key per page (`commut-chat:v1` token page, `commut-chat:device:v1` device page), synced across tabs. `syncChannels` makes the chat list match the server's channels and keeps local choices; a different device signing in starts clean (`lastDeviceId`). `signOut` blanks tokens but keeps local choices.
- Careful: Tokens live here in plain text, only in the visitor's browser. Storage may be blocked or corrupt; every access is guarded.

### useConversations.ts

- Does: Polling engine. The open chat: full fetch (marks read) then `after` polling every 3 s with backoff; other chats: `peek` every 20 s for previews and unread counts. Only while the tab is visible. Optimistic sends with retry/discard. Also writes `preview` and `lastSeen` back to the chat.
- Careful: Background fetches MUST use `peek` or they would mark messages read. A fatal error (401/404) stops polling until `retry`.

### LoginScreen.tsx, AccountDialog.tsx

- Does: Device sign-in form (any mismatch shows one generic message) and the device panel (scopes, token expiry, refresh chats, rename device when the token has `device:write`, sign out).

### chatApi.ts

- Does: `fetch` wrapper with the bearer token: `list` (limit/before/after/peek), `send`, `me`, `deviceLogin`, `channels`, `renameDevice`; errors become `ChatApiError` with a `kind`.
- Needs: Server routes `/api/v1/channels/:id/messages` and `/api/v1/devices/me` (optional; needs `device:read`).

### model.ts, theme.ts

- Does: Types, defaults, accent and wallpaper lists, pure helpers (`mergeMessages`, `cmpCursor`, `buildRows` grouping and day separators, `readersOf` receipts, `countUnread`, time formats).
- Careful: Cursors are bigint strings; compare with `cmpCursor`, never `Number`. A message is read when another device's `lastReadCursor` reaches its cursor.

### ConversationView.tsx, Sidebar.tsx, NewChatDialog.tsx, CustomizeDialogs.tsx, ui.tsx

- Does: The screens: message list (sticky-to-bottom scroll, load earlier, tick marks, message info), composer, chat list (scrolls under a fixed header; a filter box shows when there are more than 3 chats), new-chat form (verifies token and chat ID with a `peek` fetch), per-chat customization (name with reset to the original, avatar, colour, wallpaper, pin, mute, hide, nicknames; assigned chats can be hidden but not removed), in-chat search with highlighting, text export, global settings, UI primitives.
- Careful: `ui.tsx` icons take a `className` that REPLACES the default `size-5`, so always pass a size when overriding (an unsized SVG fills its container). Message text is rendered as text; only `http(s)` links are linkified. Renames are local only, never sent to the server.

### chat.css

- Does: Scoped `.cc` theme tokens, wallpapers (gradients only: CSP forbids `data:` images), bubble shapes and animations.

### model.test.ts, ChatApp.test.tsx

- Does: Helper tests; flows with a fake `ChatApi` (token page: add chat, receipts, send, bad token, local renames; device page: sign-in, uniform failure, list sync, sign-out on revoked token, rename, search).

## Decisions

- 2026-12-13 Polling, not WebSocket: production defaults to REST-only (see root note), and `after` keeps polls tiny.
- 2026-12-13 Personalisation is client-side only, so no server change is needed to rename chats or devices.
