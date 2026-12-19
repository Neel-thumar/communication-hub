# scripts
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: Owner-run release helpers; not part of the build, tests or deploy.

## Files
### make-bucket.mjs
- Does: Second half of `pnpm files:up`: waits for the local object store (RustFS in `compose.yaml`, profile `files`) and creates the bucket, using the `OBJECT_STORE_*` values from `.env` or the compose defaults.

### publish-apk.sh
- Does: `scripts/publish-apk.sh <apk> [--dry-run] [--notes "…"] [--allow-debug]`: reads the APK (aapt2: package, versionName/Code, minSdk, debuggable; apksigner: signature and certificate), creates GitHub release `android-v<versionName>` with asset `linkwell-<versionName>.apk` (notes carry install steps, file SHA-256 and signing-cert SHA-256), checks the public URL answers, then rewrites the `mobileApp` block in `apps/admin-web/src/site/mobileApp.ts` and runs Prettier on it.
- Needs: `gh` logged in, Android SDK build tools (`$ANDROID_HOME`, default `~/Android/Sdk`), a JDK (falls back to `~/.local/jdk/current`), python3.
- Careful: Refuses (unless `--allow-debug`) a package other than `com.linkwell.app`, a debuggable build, or an Android-debug-key signature: a debug-signed APK in people's hands can't be updated by the real release later. Refuses an existing tag (bump versionName). It does not commit or deploy: the site shows the download only after the changed `mobileApp.ts` is released.
