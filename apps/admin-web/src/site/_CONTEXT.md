# apps/admin-web/src/site

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The logo of the agent watch and phone pages, and the Android release data. The home page itself is in `home/`.

## Files

### mobileApp.ts

- Does: The published Android release (`apkUrl`, `version`, `sizeMb`, `minAndroid`, `sha256`, `releasedOn`), shown by `home/scenes/Mobile.tsx`. While `apkUrl` is null the page says "Coming soon".
- Careful: `scripts/publish-apk.sh` uploads the APK as a GitHub release asset and rewrites this block. `minAndroid` "8.0" matches the app's `minSdk 26`. What the page says about the app must stay true to the app's own project notes.

### SiteShell.tsx

- Exposes: `Logo`. (The old shared header and footer are gone; every public page has its own.)

## Decisions

- 2026-12-18 The APK slot reads one config file (`mobileApp.ts`) so publishing the app is a one-line change; the section ships now as "coming soon" (owner's request).
- 2026-12-13 No animation library: CSS keeps the bundle small; every effect honours `prefers-reduced-motion`.
