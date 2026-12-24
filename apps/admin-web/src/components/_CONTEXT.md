# apps/admin-web/src/components

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Reusable UI building blocks and the app shell.

## Files

### GoogleButton.tsx

- Exposes: `GoogleButton({next?, onLeave?})` (a plain link to `/api/v1/auth/google/start`, so no Google script and no CSP change), `useGoogle()` (`signIn`, `signup` from `publicConfig`; both false until answered or on failure), `OrLine`.

### ui.tsx

- Exposes: `Button` (variants, loading), `Badge`, `Card`, `PageHeader`, `ErrorBanner`, `LoadingRows`, `EmptyState`, `Field` with `TextInput` and `Select`, `StatusDot`, and `tableClasses`.
- Careful: `Field` passes `id` and `aria-describedby` to its input through a render function, so every control has a label. Under `exactOptionalPropertyTypes`, optional props that may receive `undefined` must be declared `T | undefined`.

### dialogs.tsx

- Exposes: `Modal` (native `<dialog>`, focus handling, `dismissible` flag), `ConfirmDialog` (destructive actions, shows the server's error and stays open), and `errorMessage()`.
- Careful: `errorMessage` shows only `ApiError` messages and a generic text otherwise, so internal details never reach the screen. Mount a `Modal` only while open.

### IssueCredentialModal.tsx

- Does: Issue form (device, optional label, permissions, access, lifetime) then a one-time token reveal that can't be dismissed until acknowledged.
- Careful: Access is "all channels assigned to the device" (sends an empty `allowedChannelIds`, the default) or "only specific channels", limited to the device's assigned active channels. `assignments` is optional; without it a restriction has nothing to pick.

### DeviceDetailModal.tsx, ChannelDetailModal.tsx

- Does: The per-device and per-channel panels. Device: rename, enable/disable, assigned channels as chips, tokens with Issue/Edit/Revoke (delegated to the page through callbacks). Channel: edit name, retention and (JSON) size, enable/disable (type shown fixed), member devices as chips.
- Needs: `useAssign` for assign/unassign; the page passes data and reloads through `onChanged`.

### EditCredentialModal.tsx, CredentialParts.tsx

- Does: Edit a live token (label, permissions, all-vs-some channels limited to the device's assigned ones, renew lifetime) sending only changed fields (`label: null` clears). `CredentialParts` has the shared status badges, scope badges, effective-access text and last-used text.

### ChipList.tsx

- Does: Removable chips plus an "Add a <noun>" picker; used for both sides of the device-channel relation.

### CopyButton.tsx

- Does: Copies text to the clipboard with a short "Copied" state; `iconOnly` for compact use.

### ChannelDetailModal.tsx (tabs)

- Also: Two tabs, "Details and devices" and "Sharing and members" (`ChannelSharing`). Owner edits show only for role owner (or unknown role); a non-owner opens on Sharing.

### Layout.tsx

- Does: Sidebar (top bar on mobile) with role-specific navigation: members get Overview, Set up a device, Devices, Channels and Advanced (Credentials, Access, Messages); admins get only Dashboard, Users, Settings, Audit trail and System (`userOnly` / `adminOnly` flags on each item). A `NoticeBanner` (from `publicConfig`) shows read-only mode and the admin's notice above every page, the signed-in account with its role, sign out, and a Docs link (new tab, to `/docs`). Renders the page through `<Outlet>`.

### icons.tsx

- Does: Inline SVG icons (stroke style, `currentColor`), including `AccessIcon`.

### components.test.tsx

- Does: Tests the credential dialog (defaults, warning, exact request, one-time token gating, Escape, server errors) and `ConfirmDialog` error handling.

### ChannelSharing.tsx

- Does: The channel's people and links, gated by role: members (role change, remove, block for the owner; read-only list otherwise), invitation form with every setting and a list with status and revoke, pending requests (approve/deny), guests (remove), blocked people (unblock), and Leave for non-owners. Destructive actions confirm.
- Careful: A plain member only fetches their own links; a read-only member fetches none. The created `/join#<token>` link is shown once via `OneTimeBox`.

### OneTimeBox.tsx

- Does: The shared "shown once, copy it" box for invitation links and guest tokens.

### AccountActions.tsx, ReportsCard.tsx, ChannelReport.tsx

- Does: People page admin pieces. `AccountActions` is the row menu for a user (limits dialog, one-time reset link, suspend with confirmation, reactivate, delete that needs the username typed); admins and the signed-in person show "Command line only". `ReportsCard` lists reports (metadata only) with dismiss and disable. `ChannelReport` is the member's "Report this channel" form (not shown to the owner).

### ChannelEncryption.tsx

- Does: Owner toggle for a channel's `encrypted` flag plus this browser's key (generate, paste, show, copy, forget, remember). Shown at the top of the "Sharing and members" tab to every member; only the owner sees the toggle.
- Careful: Turning encryption on generates a key at once if the browser has none, so the owner is not locked out. The key never goes to the server. Uses `lib/crypto.ts` and `lib/keystore.ts`.

### PresetCards.tsx, PairingBox.tsx, ConnectDeviceDialog.tsx

- Does: `PresetCards` (phone, laptop, tablet, server, script: suggested name, permissions, lifetime; a radio group). `PairingBox` makes a code with the preset's scopes/ttl and shows it with a countdown and the link `/linkwell-chat#pair=CODE`; scripts and servers are told to swap the code themselves (`/docs#step-2`), because opening the link spends it. `ConnectDeviceDialog` wraps them; "Issue a token instead" is under Advanced.
- Needs: `lib/presets.ts`. Careful: the code is only held in component state, never stored.

### QrCode.tsx

- Does: Draws a QR code as SVG squares from `qrcode-generator` (error correction M, 4-module quiet zone). Used by `PairingBox` for the pairing link.
- Careful: SVG shapes, not an image or `data:` URL, because the console CSP forbids those.
