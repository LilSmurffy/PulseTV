# Build and verify Pulse TV

[Downloads](../README.md) · [User guide](USAGE.md) · [Publish a release](PUBLISH.md)

## Repository map

| Path | Purpose |
| --- | --- |
| `assets/index.html`, `assets/app.css`, `assets/icons.js` | App shell, responsive layout and icons |
| `assets/app.js` | Navigation, profile, searches, history, favourites, direct playback, timer and remote controls |
| `assets/data.js` | Built-in channel catalogue, URL validation, M3U reader, XMLTV matching and Malaysia time formatting |
| `assets/guide.js` | Import forms, file and network limits, listings, reminders and channel removal |
| `assets/stereo.mp4` | Local ten-second video with alternating audio channels |
| `browser.py` | Embeds the scripts, CSS, fonts, artwork and sample video in a portable HTML file |
| `android/native.py` | Home activity, file chooser, link routing and the optional Android VideoView activity |
| `android/dex.py`, `android/resources.py` | Small DEX emitter, binary Android manifest and icon resources |
| `android/package.py`, `android/check.py` | APK packaging, signing and structural checks |
| `test.cjs` | Offline logic tests using a simulated DOM and media player |
| `downloads/` | The distributed v1.0 files and their SHA-256 checksums |

The Android package ID is `my.pulse.viewer`. Version 1.0 has version code 1, minimum API 26 and target API 34. The build scripts generate a small Android wrapper directly. This project has no Gradle or Android Studio setup.

## Build locally

Run these commands from the repository root with Python 3.11 or newer. Use a virtual environment if desired. The browser packer uses the Python standard library. The Android packer uses `cryptography`.

```powershell
python -m pip install cryptography
python browser.py
python -B android/package.py
python -B android/check.py
```

On systems where Python 3 is named `python3`, replace `python` with `python3`. The output files are `PulseTV.html` and `PulseTV.apk` at the repository root. The published copies in `downloads/` stay unchanged. The Android packer embeds the HTML and restricts the script policy to local inline code.

## Signing and updates

The supplied APK has a one-time signing key. The private key is not available for signing future builds. **A new build signed with another key cannot be installed as an in-place update to this APK.** Preserve your playlist URLs and guide files before replacing it. Removing an installed app can erase its local settings.

For your own update series, set `PULSE_KEY` to the path of your own unencrypted RSA PEM private key **outside the repository** before packaging. Restrict access to the key, keep a secure backup, and never add the key to Git, release assets, logs or chat. The default build creates a fresh key in memory if the variable is absent. Keep the same key and signing certificate for future versions. Increase `versionCode` and update `versionName` in `android/resources.py` for each release. See [Android app signing](https://developer.android.com/studio/publish/app-signing).

## Verify the distributed files

From the repository root, run these commands in Windows PowerShell.

```powershell
Get-FileHash .\downloads\PulseTV.apk -Algorithm SHA256
Get-FileHash .\downloads\PulseTV.html -Algorithm SHA256
Get-Content .\downloads\SHA256SUMS.txt
```

On Linux, change to `downloads` and run `sha256sum -c SHA256SUMS.txt`. Matching hashes show that the files match the listed bytes. They do not establish who published the list.

For the project's package checks, run `python -B android/check.py downloads/PulseTV.apk` from a clean checkout. If a root-level `PulseTV.html` exists, the checker also compares it with the packaged app. A locally modified HTML build may differ. To independently check the APK with Android SDK Build Tools, use [apksigner](https://developer.android.com/tools/apksigner).

```text
apksigner verify --verbose --print-certs downloads/PulseTV.apk
```

## Run the logic tests

Use Node.js 20 or newer and install the test-only dependency in the project folder.

```text
npm install --no-save --package-lock=false xml-js
node test.cjs
node test.cjs downloads/PulseTV.html
```

The tests cover catalogue and navigation state, filtering, playlist parsing, duplicates, input escaping, time conversion, XMLTV fixtures, favourites, reminders, mini-player state, channel changes and removal. They expect the original 25-entry catalogue. Adjust the catalogue assertions when editing the list.

Local checks inspect the ZIP, resources, manifest, DEX layout and APK v2 signature. They do not emulate Android, run a video decoder, render a screen or contact a channel server. Official Android SDK verification and on-device results are still pending for this version.

## Suggested device checks

1. Install the APK. Open the offline stereo clip in portrait and landscape.
2. Play an available direct feed. Minimise it, switch channels and try the timer.
3. Open an external provider link. Check that Back returns to Pulse.
4. Import a short playlist from a file, add a favourite and restart the app to check persistence.
5. Import an XMLTV file and leave Pulse open for a test reminder.
6. On a TV, test remote focus, OK and Back, including the source dialog.

## Change the catalogue

Edit `assets/data.js`. Each station has a stable ID, display name, category, provider, language, guide ID, provider page and optional direct HTTPS URL. Preserve existing IDs to keep favourites attached. If a station is removed, also check the featured list, logo rules, catalogue table and tests. To change the starting profile for a new installation, edit `prefs` in `assets/app.js`. Build the HTML again before making the APK.
