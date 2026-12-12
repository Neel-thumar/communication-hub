# apps/admin-web/src/pages
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: One component per screen of the console.

## Files

### LoginPage.tsx

- Does: Sign-in form. Clears the password after a failure and shows a generic message (never which part was wrong).

### OverviewPage.tsx

- Does: Service status (live and ready), counts, credentials expiring within 14 days, a failed-sign-ins card (last 24 hours, links to the Security page), and a getting-started checklist. Counts show "N+" at the list caps.

### DevicesPage.tsx

- Does: Device table with register, issue-credential, and disable (with confirmation); also loads credentials to show active counts.

### CredentialsPage.tsx

- Does: Credential table with device and status filters, expiry and last-use text, revoke with confirmation, and issuing.
- Careful: Status text depends on `credentialStatus`: revoked shows when it was revoked, expired shows when it expired.

### ChannelsPage.tsx

- Does: Channel table, create dialog (type is permanent; KiB converted to bytes for JSON channels), disable with confirmation, and a link to the channel's messages.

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
