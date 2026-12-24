#!/usr/bin/env bash
# Builds the Android app for Google Play: a Trusted Web Activity that opens https://elltpulse.com full screen.
# The whole walkthrough is in docs/PLAY.md. Run it from anywhere:   android/build.sh
#
# What the machine needs:
#   - JDK 17 and the Android command-line tools (with "platforms;android-36" and "build-tools;36.x" installed).
#     Bubblewrap asks for both paths the first time and keeps them in ~/.bubblewrap/config.json.
#   - Node 18 or newer. Bubblewrap itself is fetched with npx unless BUBBLEWRAP is set.
#   - The upload key and the file that holds its password. The owner keeps both; they are never in this repository.
#
# Settings (environment variables, all optional):
#   KEYSTORE        the upload key file                 default: ~/elltpulse-keys/elltpulse-upload.keystore
#   PASSWORD_FILE   the file that holds its password    default: ~/elltpulse-keys/upload-key-password.txt
#   OUT             where the Android project is made   default: android/build (ignored by git)
#   BUBBLEWRAP      the Bubblewrap command              default: npx --yes @bubblewrap/cli@1.28.1
#   MAVEN_MIRROR    address of a Maven Central mirror   default: none (Maven Central itself)
#
# The password is read from its file and given to Bubblewrap through the environment. It is never printed.
# Bubblewrap downloads the icons named in twa-manifest.json from the LIVE site, so deploy new icons before building.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEYSTORE="${KEYSTORE:-$HOME/elltpulse-keys/elltpulse-upload.keystore}"
PASSWORD_FILE="${PASSWORD_FILE:-$HOME/elltpulse-keys/upload-key-password.txt}"
OUT="${OUT:-$HERE/build}"
BUBBLEWRAP="${BUBBLEWRAP:-npx --yes @bubblewrap/cli@1.28.1}"

[ -f "$KEYSTORE" ] || { echo "The upload key was not found: $KEYSTORE" >&2; exit 1; }
[ -f "$PASSWORD_FILE" ] || { echo "The password file was not found: $PASSWORD_FILE" >&2; exit 1; }

mkdir -p "$OUT"
cp "$HERE/twa-manifest.json" "$OUT/twa-manifest.json"
cp "$KEYSTORE" "$OUT/elltpulse-upload.keystore"
chmod 600 "$OUT/elltpulse-upload.keystore"
cd "$OUT"

# 1. Make the Android project from twa-manifest.json (name, colours, icons, shortcuts, version).
# shellcheck disable=SC2086
$BUBBLEWRAP update --skipVersionUpgrade --manifest=./twa-manifest.json

# 2. Bubblewrap's template still asks for jcenter(), which Google shut down. Ask Maven Central (or a mirror) instead.
MAVEN_LINE='mavenCentral()'
if [ -n "${MAVEN_MIRROR:-}" ]; then MAVEN_LINE="maven { url \"$MAVEN_MIRROR\" }"; fi
for f in build.gradle app/build.gradle; do
  if [ -f "$f" ]; then sed -i "s|jcenter()|$MAVEN_LINE|g" "$f"; fi
done

# 3. Build the signed bundle (.aab, the file Google Play wants) and a signed .apk (for trying the app on a phone).
BUBBLEWRAP_KEYSTORE_PASSWORD="$(cat "$PASSWORD_FILE")"
BUBBLEWRAP_KEY_PASSWORD="$BUBBLEWRAP_KEYSTORE_PASSWORD"
export BUBBLEWRAP_KEYSTORE_PASSWORD BUBBLEWRAP_KEY_PASSWORD
# shellcheck disable=SC2086
$BUBBLEWRAP build --skipPwaValidation --manifest=./twa-manifest.json

echo
echo "Built in $OUT:"
ls -l app-release-bundle.aab app-release-signed.apk
echo "Upload app-release-bundle.aab to Google Play (docs/PLAY.md, step 4)."
