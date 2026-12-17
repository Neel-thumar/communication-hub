#!/usr/bin/env bash
# Publish the Android app: check the APK, upload it as a GitHub release asset
# and point the home page's download card (apps/admin-web/src/site/mobileApp.ts)
# at it. The website change still has to be committed and deployed afterwards.
#
#   scripts/publish-apk.sh <path/to/app.apk> [--dry-run] [--notes "text"] [--allow-debug]
#
# Needs: gh (logged in), the Android SDK build tools (aapt2, apksigner), a JDK
# for apksigner, python3, sha256sum.
set -euo pipefail

usage() {
  sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
}

apk=""
dry_run=false
allow_debug=false
notes=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) dry_run=true ;;
    --allow-debug) allow_debug=true ;;
    --notes)
      [[ $# -ge 2 ]] || usage
      notes="$2"
      shift
      ;;
    -h | --help) usage ;;
    -*) echo "Unknown option: $1" >&2; usage ;;
    *) [[ -z "$apk" ]] || usage; apk="$1" ;;
  esac
  shift
done
[[ -n "$apk" ]] || usage

root="$(cd "$(dirname "$0")/.." && pwd)"
config="$root/apps/admin-web/src/site/mobileApp.ts"
expected_package="com.linkwell.app"
asset_prefix="linkwell"

fail() { printf '✖ %b\n' "$*" >&2; exit 1; }

[[ -f "$apk" ]] || fail "No file at: $apk"
[[ "$apk" == *.apk ]] || fail "Not an .apk file: $apk"

sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
tools="$(ls -d "$sdk"/build-tools/*/ 2>/dev/null | sort -V | tail -1)"
[[ -n "$tools" && -x "$tools/aapt2" ]] || fail "Android build tools not found under $sdk/build-tools"
# apksigner is a Java program; use the project's usual JDK when java isn't on PATH.
command -v java >/dev/null || export PATH="$HOME/.local/jdk/current/bin:$PATH"
command -v java >/dev/null || fail "Java is needed for apksigner"
command -v gh >/dev/null || fail "gh (GitHub CLI) is needed"

badging="$("$tools/aapt2" dump badging "$apk" 2>/dev/null)" || fail "Not a readable APK: $apk"
field() { sed -n "s/^package:.* $1='\\([^']*\\)'.*/\\1/p" <<<"$badging" | head -1; }
package="$(field name)"
version="$(field versionName)"
version_code="$(field versionCode)"
min_sdk="$(sed -n "s/^minSdkVersion:'\\([0-9]*\\)'.*/\\1/p" <<<"$badging" | head -1)"
debuggable=false
grep -q '^application-debuggable' <<<"$badging" && debuggable=true

signers="$("$tools/apksigner" verify --print-certs "$apk" 2>&1)" ||
  fail "The APK is not validly signed:\n$signers"
debug_signed=false
grep -q 'CN=Android Debug' <<<"$signers" && debug_signed=true
cert_sha="$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p; s/^V2 Signer: certificate SHA-256 digest: //p' <<<"$signers" | head -1)"

[[ -n "$version" ]] || fail "The APK has no versionName"
[[ "$version" =~ ^[0-9A-Za-z._-]+$ ]] || fail "Unexpected versionName: $version"

problems=()
[[ "$package" == "$expected_package" ]] || problems+=("package is '$package', expected '$expected_package' (a debug or other variant?)")
$debuggable && problems+=("the APK is debuggable (a debug build)")
$debug_signed && problems+=("it is signed with the Android debug key; a later release-signed APK could not update it")
if [[ ${#problems[@]} -gt 0 ]]; then
  for p in "${problems[@]}"; do echo "⚠ $p" >&2; done
  $allow_debug || fail "Refusing to publish. Build a signed release APK (or pass --allow-debug for a test)."
fi

# Android version names by API level, for the "Android X+" line.
case "$min_sdk" in
  21) min_android="5.0" ;; 22) min_android="5.1" ;; 23) min_android="6.0" ;;
  24) min_android="7.0" ;; 25) min_android="7.1" ;; 26) min_android="8.0" ;;
  27) min_android="8.1" ;; 28) min_android="9" ;; 29) min_android="10" ;;
  30) min_android="11" ;; 31) min_android="12" ;; 32) min_android="12L" ;;
  33) min_android="13" ;; 34) min_android="14" ;; 35) min_android="15" ;;
  36) min_android="16" ;; *) min_android="API $min_sdk" ;;
esac

sha256="$(sha256sum "$apk" | cut -d' ' -f1)"
size_mb="$(python3 -c "import os,sys; print(round(os.path.getsize(sys.argv[1]) / 1048576, 1))" "$apk")"
today="$(date -u +%Y-%m-%d)"
repo="$(cd "$root" && gh repo view --json nameWithOwner --jq .nameWithOwner)"
tag="android-v$version"
asset="$asset_prefix-$version.apk"
url="https://github.com/$repo/releases/download/$tag/$asset"

if (cd "$root" && gh release view "$tag" >/dev/null 2>&1); then
  fail "Release $tag already exists. Bump versionName in the app, or delete that release first."
fi

[[ -n "$notes" ]] || notes="Linkwell for Android $version (build $version_code)."
body="$notes

**Install:** open this page on your phone, download \`$asset\`, open it and allow installs from your browser if Android asks, then tap Install. Needs Android $min_android or newer.

**Check the file:** SHA-256 \`$sha256\`
**Signing certificate:** SHA-256 \`${cert_sha:-unknown}\`"

cat <<EOF
APK          $apk
Package      $package (versionName $version, versionCode $version_code)
Android      $min_android+ (minSdk $min_sdk)
Size         $size_mb MB
SHA-256      $sha256
Signer       ${cert_sha:-unknown}$($debug_signed && echo " (DEBUG KEY)")
Release      $tag in $repo, asset $asset
Download URL $url
EOF

if $dry_run; then
  echo "Dry run: nothing uploaded, $config unchanged."
  exit 0
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp "$apk" "$tmp/$asset"
(cd "$root" && gh release create "$tag" "$tmp/$asset" \
  --title "Linkwell for Android $version" \
  --notes "$body" \
  --target main \
  --latest)

# Check the public link really serves the file before pointing the site at it.
code="$(curl -sL -o /dev/null -w '%{http_code}' -r 0-0 "$url")"
[[ "$code" == "200" || "$code" == "206" ]] || fail "Uploaded, but $url answered $code; mobileApp.ts left unchanged."

python3 - "$config" "$url" "$version" "$size_mb" "$min_android" "$sha256" "$today" <<'PY'
import re, sys
path, url, version, size, min_android, sha, day = sys.argv[1:]
src = open(path).read()
block = f'''export const mobileApp: MobileAppRelease = {{
  apkUrl: "{url}",
  version: "{version}",
  sizeMb: {size},
  minAndroid: "{min_android}",
  sha256: "{sha}",
  releasedOn: "{day}",
}};'''
new, n = re.subn(r"export const mobileApp: MobileAppRelease = \{.*?\};", block, src, flags=re.S)
if n != 1:
    sys.exit("Could not find the mobileApp block in " + path)
open(path, "w").write(new)
PY

# Keep the repository's formatting check green.
(cd "$root" && npx --no-install prettier --write "$config" >/dev/null 2>&1) || true

echo "✔ Published $tag. The home page config now points at it:"
echo "  $config"
echo "Next: run the checks, commit and deploy so the download appears on the site."
