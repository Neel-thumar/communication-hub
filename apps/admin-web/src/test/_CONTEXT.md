# apps/admin-web/src/test

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Shared test setup for the console's vitest suite.

## Files

### setup.ts

- Does: Registers jest-dom matchers, cleans up after each test, and stubs `showModal` and `close` for jsdom's `<dialog>`.

### fakeApi.ts

- Exposes: `fakeApi(overrides)`, a `HubApi` of mocks that defaults to empty lists (including audit events) and rejects unexpected writes (the lists, including assignments, default to empty), plus `unauthorized()` to simulate the server ending a session.
- Careful: Add a default here whenever `HubApi` gains a method, or tests that don't override it will fail with "Unexpected call".
- Careful: Operations tests inject a snapshot explicitly; this method isn't called on Overview.
