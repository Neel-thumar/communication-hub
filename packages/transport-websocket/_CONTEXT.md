# packages/transport-websocket
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Live message delivery protocol and hub, independent of any socket library and of PostgreSQL.

## Files

### package.json, tsconfig.json

- Does: Depend on `@hub/application`, `@hub/contracts`, `@hub/domain`. Registered in the root `tsconfig.json` references and the root `test` script.

## Decisions

- 2026-12-12 The hub talks to an abstract connection (`LiveSocket`: `send`, `close`, `bufferedAmount`) so the `ws` adapter lives in `apps/api` and the logic is tested without sockets.
