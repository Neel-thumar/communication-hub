# apps/admin-web/src/components

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Reusable UI building blocks and the app shell.

## Files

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

### Layout.tsx

- Does: Sidebar (top bar on mobile) with navigation (Overview at `/overview`, Devices, Credentials, Channels, Access, Messages, Security, Operations), the signed-in admin, sign out, and a Docs link (new tab, to `/docs`). Renders the page through `<Outlet>`.

### icons.tsx

- Does: Inline SVG icons (stroke style, `currentColor`), including `AccessIcon`.

### components.test.tsx

- Does: Tests the credential dialog (defaults, warning, exact request, one-time token gating, Escape, server errors) and `ConfirmDialog` error handling.
