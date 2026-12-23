# apps/admin-web/src/docs/reference

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Every public endpoint as data, for the index, the group pages, the curl commands and Find.

## Files

### types.ts, index.ts

- Exposes: `Call`, `CallGroup`, `whoText`, `callGroups` (in the order of the index). A group's `slug` is its address `/docs/api/<slug>`; a call's `id` is its #anchor. Keep both: people link to them.

### device.ts, account.ts, platform.ts

- Does: The calls: messages, own device, files, calls / channels, devices, members, sign-in / rooms, hub, admin.

### curl.ts

- Does: Builds the curl command from the data. A new required field needs a value in `samples` or a `sample` on the call, a new path parameter a name in `variables`.

### reference.test.ts, serverSource.ts

- Does: Fails when a route of the server is missing here or the other way round, or when an error text isn't in the server's source (`${...}` templates included).
- Careful: Fields, limits and answers are not compared. Read the route when it changes.
