# apps/api
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Assemble HTTP and local operator entry points.

## Files

### package.json, tsconfig.json

- Does: Reference application, contracts and persistence workspaces. `@fastify/static` delivers the built console when production serving is enabled.
- Careful: Keep `@fastify/static` patched; it handles requests for public assets in the production process.
