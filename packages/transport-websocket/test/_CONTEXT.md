# packages/transport-websocket/test
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Verify the live protocol and hub with fake connections.

## Files

### protocol.test.mjs

- Does: Frame parsing, strict validation, and prototype-name (`constructor`) types.

### hub.test.mjs

- Does: Subscribe authorization, replay without gaps or duplicates, publish fan-out, revocation and disable handling, per-connection rate limit, slow-consumer cutoff, close codes, `revalidate`.
