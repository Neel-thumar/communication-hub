# apps/admin-web/src/chat

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The public chat pages, a messaging-app UI over the device REST API, needing no admin login. `/linkwell-chat` (`mode="device"`): sign in with device name + token, chats are the device's assigned channels. `/linkwell-chat/new` (`mode="token"`): add any token + chat ID, no sign-in.

## Files

### ChatApp.tsx

- Does: Page shell (sidebar plus conversation, mobile switches between them; on desktop the sidebar is drag/keyboard resizable, 260-560px, double-click resets, width kept in its own `commut-chat:sidebar-width` key), theme (system/light/dark via `data-theme`), CSS variables for accent, bubble radius and text size, dialogs, per-chat drafts.
- Exposes: `ChatApp({ api?, mode? })`; `api` is injectable for tests.
- How: Device mode shows `LoginScreen` until there is a session, then refreshes the channel list on sign-in, every 60 s while visible, and on demand; a 401 signs out with a notice. No session means no chats are passed to the engine.
- Needs: `useChatStore`, `useConversations`, `chat.css`.

### useChatStore.ts, storage.ts

- Does: Chats, settings and (device mode) the session in one `localStorage` key per page (`commut-chat:v1` token page, `commut-chat:device:v1` device page), synced across tabs. `syncChannels` makes the chat list match the server's channels and keeps local choices; a different device signing in starts clean (`lastDeviceId`). `signOut` blanks tokens but keeps local choices.
- Careful: Tokens live here in plain text, only in the visitor's browser. Storage may be blocked or corrupt; every access is guarded.

### MembersDialog.tsx

- Does: Member list (name, role) via `ChatApi.members` = device-token `GET /channels/:id/members`. Guests are not listed.

### useMessageTexts.ts, KeyDialog.tsx

- Does: `useMessageTexts(channelId, messages)` returns `show(message)` = `{text, state}` (`plain`, `ok`, `locked` "Encrypted message", `wrong` key, `pending`); decrypts in the browser with the channel key from `lib/keystore`. `KeyDialog` pastes, generates, shows, copies and forgets the key (remember in this browser, or memory only).
- Careful: Saved chat previews of encrypted messages are the fixed text "🔒 Encrypted message", never plaintext or ciphertext. Everything that displays, searches, copies or exports message text must go through `show`, not `messageText`.

### useConversations.ts

- Does: Polling engine. The open chat: full fetch (marks read) then `after` polling every 3 s with backoff; other chats: `peek` every 20 s for previews and unread counts. Only while the tab is visible. Optimistic sends with retry/discard. Also writes `preview` and `lastSeen` back to the chat.
- Encryption: `send` encrypts (`enc1`, from `lib/crypto`) when `chat.encrypted` (server flag in device mode; on the token page set when an envelope is seen) and fails with "Add the chat key first." without a key. Replies: `send(chat, text, retryId?, replyTo?)`; `Pending.replyTo` survives retry.
- Careful: Background fetches MUST use `peek` or they would mark messages read. A fatal error (401/404) stops polling until `retry`.

### LoginScreen.tsx (pairing)

- Does: Also takes a pairing code (field, or `#pair=CODE` which connects at once and clears the fragment): `ChatApi.pair` then `deviceLogin` with the token it returns. The token never has to be shown or pasted.

### LoginScreen.tsx, AccountDialog.tsx

- Also: `LoginScreen` links to `/login` for account (admin/user) sign-in.

- Does: Device sign-in form (any mismatch shows one generic message) and the device panel (scopes, token expiry, refresh chats, rename device when the token has `device:write`, sign out).

### chatApi.ts

- Does: `fetch` wrapper with the bearer token: `list` (limit/before/after/peek), `send`, `me`, `deviceLogin`, `channels`, `renameDevice`; errors become `ChatApiError` with a `kind`.
- Needs: Server routes `/api/v1/channels/:id/messages` and `/api/v1/devices/me` (optional; needs `device:read`).

### model.ts, theme.ts

- Does: Types, defaults, accent and wallpaper lists, pure helpers (`mergeMessages`, `cmpCursor`, `buildRows` grouping and day separators, `readersOf` receipts, `countUnread`, time formats).
- Careful: Cursors are bigint strings; compare with `cmpCursor`, never `Number`. A message is read when another device's `lastReadCursor` reaches its cursor.

### ConversationView.tsx, Sidebar.tsx, NewChatDialog.tsx, CustomizeDialogs.tsx, ui.tsx

- Does: The screens: message list (replies: hover Reply, composer bar, quoted original that jumps to it, or "Original message removed" / "load earlier" when history is not fully loaded; encrypted placeholders and lock button; sticky-to-bottom scroll, load earlier, tick marks, message info), composer, chat list (scrolls under a fixed header; a filter box shows when there are more than 3 chats), new-chat form (verifies token and chat ID with a `peek` fetch), per-chat customization (name with reset to the original, avatar, colour, wallpaper, pin, mute, hide, nicknames; assigned chats can be hidden but not removed), in-chat search with highlighting, text export, global settings, UI primitives.
- Careful: `ui.tsx` icons take a `className` that REPLACES the default `size-5`, so always pass a size when overriding (an unsized SVG fills its container). Message text is rendered as text; only `http(s)` links are linkified. Renames are local only, never sent to the server.

### chat.css

- Does: Scoped `.cc` theme tokens, wallpapers (gradients only: CSP forbids `data:` images), bubble shapes and animations.

### model.test.ts, ChatApp.test.tsx

- Does: Helper tests; flows with a fake `ChatApi` (token page: add chat, receipts, send, bad token, local renames; device page: sign-in, uniform failure, list sync, sign-out on revoked token, rename, search).

## Decisions

- 2026-12-13 Polling, not WebSocket: production defaults to REST-only (see root note), and `after` keeps polls tiny.
- 2026-12-13 Personalisation is client-side only, so no server change is needed to rename chats or devices.

- 2026-12-13 Chat page is a reference client: only public API calls (cursor sync with `after`, `replyTo`, `enc1`), so third parties can copy it. Local storage key names still say `commut-chat` (pre-rename) so saved sessions survive.
- 2026-12-13 A guest arrives from `/join` with `#name=..&token=..`; `LoginScreen` reads and clears the fragment (it never reaches a server).

## Open items

- Token-page chats cannot learn that encryption was switched off again.
