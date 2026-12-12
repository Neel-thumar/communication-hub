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

- Does: Form for device, permissions (default only `device:read`), allowed channels, and lifetime; warns when channel permissions have no channel; then shows the new token once.
- Careful: After issuing, the dialog is not dismissible and "Done" stays disabled until the admin ticks the confirmation. The token lives only in component state.

### CopyButton.tsx

- Does: Copies text to the clipboard with a short "Copied" state; `iconOnly` for compact use.

### Layout.tsx

- Does: Sidebar navigation including Operations, signed-in user and sign-out (a top bar with scrollable tabs on small screens), and the page outlet.

### icons.tsx

- Does: Small inline SVG icons; no icon library.

### components.test.tsx

- Does: Tests the credential dialog (defaults, warning, exact request, one-time token gating, Escape, server errors) and `ConfirmDialog` error handling.
