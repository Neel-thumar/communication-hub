# ADR 10: Accounts, shareable channels and incremental sync

**Date:** 2026-12-13
**Status:** Accepted. All six phases built

## Context

Linkwell is single-owner: one admin manages every device, channel and token.
We want a multi-user product. The API is the product; the bundled chat page is
only one example client (others build their own sites and apps). Clients also
re-download whole chats, and messages cannot reply to each other.

## Decision

### 1. Accounts (replaces the admin table)

- `accounts` table with `role` (`user` | `admin`). One login for everyone; the
  role is set only by the operator CLI (`admin create|promote`), never by HTTP.
- Signup is **invite-only**. Only admins create _signup links_ (single or
  multi use, expiry, revocable). No email in v1: links are copied by hand.
- Password reset: an admin generates a one-time reset link. No MFA in v1.
- Sessions stay server-side cookie + CSRF (ADR 0005), now for every account.
- Users own devices, channels, tokens (`owner_id`, required on every
  repository method so a filter cannot be forgotten). Cross-tenant tests for
  every route. Postgres row-level security is a possible second layer.
- Admin sees only aggregates and events (signups, active devices, message
  counts/sizes, rate-limit hits, reports). **No admin route returns message
  bodies.** Admin actions on users (suspend, delete, reset, quota) are audited.
  This is a policy, not encryption: the database owner can still read rows.
- Per-user quotas (channels, devices, members, links, storage), admin can
  override. Account deletion cascades; users can sign out everywhere.

### 2. Channel membership and invite links

- Access moves from `device_channels` to `channel_members`. A member is an
  account or a guest, with role `owner` | `member` | `readonly`. A member's
  own devices are attached to the channel (drag-and-drop in the UI).
- `channel_invites`, created by **any account that owns or is allowed to
  invite to** the channel. Per-link settings: audience (`account` = must be
  logged in, `anyone` = guest allowed), expiry, max uses, role granted,
  approval required, history (`all` | `from_join`, default `from_join`),
  label, revoke.
- `account` links: the person joins as their account and picks which devices
  to attach (or uses quick-add). `anyone` links create a **guest**: display
  name plus a token kept in the browser, scoped to that one channel, rate
  limited, counted against the channel owner's quota.
- Owners can kick, block, make read-only. Members can leave. Deleting a
  channel wipes its messages. Users can report a channel (metadata only).

### 3. Incremental sync (mostly exists)

- `GET /channels/:id/messages?after=<cursor>` already returns only newer
  messages, oldest first; `before` pages backwards; no cursor returns the
  newest page. Keep, add `Cache`-friendly behavior: empty `after` result is a
  tiny response. Document the sync recipe (store the newest `cursor`, poll or
  WebSocket resume with `after`, dedupe by `id`).
- Add `ETag`/`304` only if measurements justify it.

### 4. Replies

- `POST` message accepts optional `replyTo` (a message id in the same channel;
  validated, else 400). Stored as nullable `reply_to` column, returned as
  `replyTo` in `MessageDto` on REST and live frames. If the target was
  trimmed by retention, `replyTo` stays and clients show "original removed".
- Optionally embed a small `replyPreview` later; not in v1.

### 5. Reference client (`/linkwell-chat`)

- It becomes a thin example over the public API: uses cursors (no full
  reloads), shows replies (swipe/click to reply, quoted preview, jump to
  original), joins via invite links, guest join screen, member list.
- It must only use documented public API calls, so third parties can copy it.

### 6. User app UX (`/app`)

- Preset device cards (phone, laptop, tablet, server/Pi, script), onboarding
  wizard, default chat on signup, drag a device onto a chat, pairing by code
  or QR instead of pasting tokens, "view as device" without a token, plain
  words ("connect key", "chat"), raw API/tokens under an Advanced section.

### 7. Optional client-side encryption (E2E, off by default)

The server never holds keys and never decrypts. Encryption is a convention
between clients, documented so third-party apps can interoperate; people may
also bring their own scheme, since the API carries any chat text or JSON.

- A channel has an `encrypted` flag (default false, set by the owner). It is a
  hint for clients; the server does not verify ciphertext. When set, it only
  checks that a payload looks like the envelope below, so plaintext is not sent
  by accident.
- Envelope: AES-256-GCM via Web Crypto, a fresh 12-byte IV per message, a
  256-bit random key made in the browser. A chat message is
  `{"text": "enc1.<keyId>.<base64url(iv+ciphertext)>"}`; a JSON message is
  `{"enc": "1", "kid": "<keyId>", "ct": "<base64url>"}`. `keyId` is the first
  8 hex characters of SHA-256(key), so a wrong or rotated key is detected, not
  guessed. Chat ciphertext must fit the 2000-character text limit (about 1400
  bytes of plain text), or the limit is raised for encrypted channels.
- Key handling is client side only: the owner generates the key in the channel
  settings and shares it however they like (copy, QR, or in the invite link's
  `#fragment` so it never reaches a server log). Each person pastes it into
  that channel's settings. They choose per channel: remember it in this
  browser, or keep it in memory and re-enter it after each sign-in.
- Without the key (or with a wrong one) a member still opens the channel and
  sees placeholders such as "Encrypted message" plus an "Add key" action.
- Honest limits, stated in the docs: the server still sees who sent a message,
  when, how big, and in which channel; a lost key means lost messages; there is
  no forward secrecy; rotating a key (new `keyId`) leaves old messages readable
  only with the old key.
- Where it lands: the `encrypted` flag and envelope check come with phase 5
  (reference chat page, which does the crypto and key UI); the envelope is
  published in the API docs with a short JavaScript example.

### 8. Data

- Existing Neon data is test data: a new migration resets the schema
  (applied migrations are never edited, per project rules).

## Alternatives

- Separate admin login: rejected; one login with a role flag.
- Open signup: rejected for v1 (abuse, no email service).
- Mandatory or server-side encryption: rejected; keys stay with the people
  who chat, and encryption is optional per channel (section 7).
- Keep device-level assignment only: cannot express guests or sharing.

## Consequences

- Large authorization rewrite; tenant isolation tests are the safety net.
- Guests make abuse possible; quotas, rate limits and revoke are mandatory.
- Public API contract grows (`replyTo`, invites, members); docs, `llms.txt`
  and the console API types must move in step.

## Phases (each shippable and tested)

1. Reset migration, accounts + roles, CLI bootstrap, signup links, owner-scoped
   services, cross-tenant tests, admin/user route split.
2. Channel membership (owner/member/readonly; list, role change, kick, leave),
   devices attach through the owner's membership, session-based "view as
   device". No public way to add a member yet (that is phase 3).
3. Invite links (account + guest), approval, history setting, block.
4. `replyTo` in API, live frames, docs and `llms.txt`; sync guide in docs. (Built.)
5. Chat page rewrite (cursors, replies, join flow, guests, members) and
   optional client-side channel encryption (flag, envelope check, key UI, docs).
   (Built, including the in-chat member list over a device token.)
6. User app UX (presets, pairing, drag-and-drop) and admin stats/events,
   quotas, reports. (Built; pairing offers a code, a link and a QR code.)
