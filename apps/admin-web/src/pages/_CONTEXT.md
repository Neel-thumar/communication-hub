# apps/admin-web/src/pages

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: One component per screen of the console.

## Files

### LoginPage.tsx

- Does: Sign-in form. Clears the password after a failure and shows a generic message (never which part was wrong).

### OverviewPage.tsx

- Careful: Routed at `/overview` (`/` is the public landing page).

- Does: Service status, counts, relationship stats (active devices without channels, active channels without devices, both link to Access), quick links (Access, the public `/commut-chat` device sign-in and `/commut-chat/new` token page, opened in a new tab), credentials expiring within 14 days, a failed-sign-ins card, and a getting-started checklist (register, create channel, give a device a channel, issue a credential). Counts show "N+" at the list caps.

### DevicesPage.tsx

- Does: Device table (search, status filter, assigned channels, active token count) with register, "Manage" (opens `DeviceDetailModal`: rename, enable/disable, channels, tokens) and "Issue token". Edit-token and revoke dialogs stack above the open panel.
- Needs: `listDevices/Credentials/Channels/Assignments`; every change reloads devices, credentials and assignments.

### CredentialsPage.tsx

- Does: Credential table with device and status filters, label, scopes, effective access (`AccessSummary`: all the device's channels or only named ones), expiry and last-use text, Edit (`EditCredentialModal`), revoke with confirmation, and issuing.
- Careful: Status text depends on `credentialStatus`: revoked shows when it was revoked, expired shows when it expired. Only active tokens can be edited (the API refuses revoked ones).

### ChannelsPage.tsx

- Does: Channel table (search, status filter, device count), create dialog (type is permanent; KiB converted to bytes for JSON channels), "Manage" (opens `ChannelDetailModal`: edit, enable/disable, member devices), and a link to the channel's messages.

### AccessPage.tsx

- Does: The Access matrix (devices as rows, channels as columns, sticky headers, filter box) with a plain-language explainer. Toggling a cell assigns or unassigns at once.
- How: `overlay` holds the person's unconfirmed changes over the server's assignments; a failed call removes its entry (rollback) and shows an error toast. Disabled devices and channels are dimmed but still editable.

### MessagesPage.tsx

- Does: Channel picker (`?channel=`, default first active), newest-first messages, "Load older" via `nextCursor`, manual refresh by default, and opt-in 5-second polling only while the tab is visible and no refresh is in flight.
- Careful: Chat text and JSON are rendered as text, never HTML. Older pages are tied to the snapshot they extend, so Refresh starts again from the newest.

### SecurityPage.tsx

- Does: Audit trail table (when, event badge, by, details, address) with a filter (stored in `?filter=`), "Load older events" via `nextCursor`, and Refresh.
- Careful: Older pages are tied to the snapshot they extend, as on the Messages page. Details come from `lib/audit.ts` and are rendered as text.

### OperationsPage.tsx

- Does: Reads a snapshot on navigation and manual refresh: WebSocket availability, connected devices/subscriptions, relation sizes, audit retention and retained message counts against channel limits.
- Careful: Not a provider quota view; no polling, so it does not keep the database awake.

## Decisions

- Tables are kept to few columns so they fit beside the sidebar; secondary facts sit under the main text.

### pages.test.tsx

- Does: Page-level tests with a fake API: matrix toggle, rollback and filter; device rename, disable, enable and channel edits; channel edit and members; credential edit (changed fields only, `label: null`).
