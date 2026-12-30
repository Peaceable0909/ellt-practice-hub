# The Android app

ELLTPulse goes to Google Play as a **Trusted Web Activity**: a thin Android wrapper that opens the website full screen, with no browser bar. The site stays the only thing to maintain; a change to the site reaches the app as soon as it is deployed.

- `twa-manifest.json` is the one file that describes the Android app (package name `com.elltpulse.learning`, name, colours, icons, shortcuts, version, the upload key's fingerprint).
- `build.sh` turns it into a signed `.aab` (for Google Play) and `.apk` (for trying on a phone) with Bubblewrap.
- The upload key (`*.keystore`) and its password are **not** here and must never be added: `.gitignore` blocks them.
- `../public/.well-known/assetlinks.json` is the site's half of the handshake. It must list the same fingerprints as `twa-manifest.json` (`tests/play.test.mjs` checks this).

The step-by-step guide, for the owner and for whoever builds the app next, is [`docs/PLAY.md`](../docs/PLAY.md).
