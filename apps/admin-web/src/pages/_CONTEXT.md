# apps/admin-web/src/pages

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: One component per screen of the console.

## Files

### ResetPage.tsx

- Does: Public `/reset#<token>`: new password form for an admin-issued one-time link; reads and clears the fragment; does not sign in.

### GoogleSignupPage.tsx

- Does: Public `/signup/google`: a new person back from Google picks a username (suggested by the server; the ticket is an HttpOnly cookie), then goes to `/overview`, or `/join` with `?next=join`. An expired ticket shows "Start again".
- Also: The Google button is on `LoginPage`, `SignupPage` (only when new people are allowed) and `JoinPage`. `LoginPage` explains `?google=<reason>` once and removes it from the address. `JoinPage` keeps its invitation in sessionStorage (`linkwell.joinInvite`) only while the person is at Google, because the hash is lost on the way.

### JoinPage.tsx

- Does: Public `/join`. Reads the token from `location.hash` and clears it, previews the channel (name, who invited, role, approval, history), then: signed in -> Join (joined/pending/already member); signed out with an account link -> inline sign-in; signed out with an `anyone` link -> guest name form, token shown once (use as a bearer token, or sign in at `/linkwell-chat`), polling `guestStatus` every 5 s while approval is pending.
- Careful: The guest request token is kept in `sessionStorage` (`linkwell.guestRequest`) only so a reload keeps waiting.

### PeoplePage.tsx

- Does: Admin-only. Invitations (create with label, uses, days; the link `/signup#<token>` is shown once with a copy box; list with status, "by <member>" for member-made ones, and Revoke after confirmation) and the accounts table.
- Careful: The token is never kept after the dialog is closed; the server cannot show it again.

### SignupPage.tsx

- Does: Public `/signup`. Reads the invitation from `location.hash` and clears it from the address bar, checks username/password rules client-side, shows the server's error, signs in and goes to `/overview`.

### LoginPage.tsx

- Does: The one sign-in form (served at `/login` and for any anonymous console URL), with links to device chat sign-in (`/linkwell-chat`) and the token page (`/linkwell-chat/new`). Clears the password after a failure and shows a generic message (never which part was wrong).

### OverviewPage.tsx

- Careful: Members only (admins are redirected to `/dashboard`). Routed at `/overview` (`/` is the public landing page).

- Does: Service status, counts, relationship stats (active devices without channels, active channels without devices, both link to Access), quick links (Access, the public `/linkwell-chat` device sign-in and `/linkwell-chat/new` token page, opened in a new tab), credentials expiring within 14 days, and a getting-started checklist (register, create channel, give a device a channel, issue a credential). Counts show "N+" at the list caps.

### DevicesPage.tsx

- Does: Device table (search, status filter, assigned channels, active token count) with register, "Open chat" (makes a 30-day chat pairing code, opens `/linkwell-chat#pair=CODE` in a new tab so the device is signed in at once), "Connect", "Manage" (opens `DeviceDetailModal`: rename, enable/disable, channels, tokens) and "Issue token". Edit-token and revoke dialogs stack above the open panel.
- Needs: `listDevices/Credentials/Channels/Assignments`; every change reloads devices, credentials and assignments.

### CredentialsPage.tsx

- Does: Credential table with device and status filters, label, scopes, effective access (`AccessSummary`: all the device's channels or only named ones), expiry and last-use text, Edit (`EditCredentialModal`), revoke with confirmation, and issuing.
- Careful: Status text depends on `credentialStatus`: revoked shows when it was revoked, expired shows when it expired. Only active tokens can be edited (the API refuses revoked ones).

### ChannelsPage.tsx

- Does: Channel table with a role badge (non-owners get "Members" instead of "Manage"; search, status filter, device count), create dialog (type is permanent; KiB converted to bytes for JSON channels), "Manage" (opens `ChannelDetailModal`: edit, enable/disable, member devices), and a link to the channel's messages.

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

- Does: Admin-only, shown as "System" (platform numbers moved to the Dashboard). Shows each channel by owner, never name. Reads a snapshot on navigation and manual refresh: WebSocket availability, connected devices/subscriptions, relation sizes, audit retention and retained message counts against channel limits.
- Careful: Not a provider quota view; no polling, so it does not keep the database awake.

## Decisions

- Tables are kept to few columns so they fit beside the sidebar; secondary facts sit under the main text.

### pages.test.tsx

- Does: Page-level tests with a fake API: matrix toggle, rollback and filter; device rename, disable, enable and channel edits; channel edit and members; credential edit (changed fields only, `label: null`).

### StartPage.tsx

- Does: Guided setup at `/start`: pick a kind and name, pick or create a chat, then make a pairing code. Creates the device, the chat and the assignment on "Set it up"; kept in state so a retry after a failure makes no duplicates. Linked from the Overview "Get started" card and the nav.
- Also: `AccessPage` lets you drag a device name (row header) onto a channel heading to assign it (active devices only; no-op if already assigned); checkboxes remain the keyboard path. `DevicesPage` register dialog has the preset cards and goes straight to Connect.

### AdminDashboardPage.tsx

- Does: Admin home at `/dashboard`: attention strip (open reports, suspended accounts, many failed sign-ins), count tiles (accounts, active this week, signups, invitations, devices, channels, messages today, failed sign-ins), a 14-day bar chart (messages / sign-ins / new accounts, with a screen-reader table), channels by type, and the last 24 h of events. Reads only `platformStats`; counts, never content.

### SettingsPage.tsx

- Does: Admin `/settings`: every platform flag from `listSettings` grouped (Access, Limits, Features, Agent connect, Maintenance) with a switch, number or text field, "Use default", and Unsaved/Changed badges. One Save sends only the changed keys (`updateSettings`); out-of-range numbers disable Save before the server sees them.
- Careful: Labels and ranges come from the server definitions, so a new flag shows up here without a console change.
