/**
 * The Android app's download, in one place. While `apkUrl` is null the home
 * page shows "coming soon"; set it (and the details) when an APK is published
 * and the section turns into a real download with a QR code.
 * `scripts/publish-apk.sh <apk>` uploads a GitHub release and fills this in.
 *
 * `apkUrl` may be absolute (a GitHub release asset) or a path on this site.
 */
export interface MobileAppRelease {
  apkUrl: string | null;
  version: string | null;
  /** Shown as "12.4 MB"; null hides it. */
  sizeMb: number | null;
  /** Lowest supported Android version (the app's minSdk 26 = Android 8.0). */
  minAndroid: string;
  /** SHA-256 of the APK, so careful people can check the file. */
  sha256: string | null;
  /** ISO date of the release; null hides it. */
  releasedOn: string | null;
}

export const mobileApp: MobileAppRelease = {
  apkUrl:
    "https://github.com/Neel-thumar/communication-hub/releases/download/android-v1.7.0/linkwell-1.7.0.apk",
  version: "1.7.0",
  sizeMb: 123.7,
  minAndroid: "8.0",
  sha256: "f12163472887868705e1bbcf97d8b230096d1a0f9e3d2ec22e3b3df75a4c1997",
  releasedOn: "2026-12-31",
};

export const mobileAppAvailable = (release = mobileApp) =>
  release.apkUrl !== null && release.apkUrl.trim() !== "";
