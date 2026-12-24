# Build and verify Pulse TV

[Downloads](../README.md) · [User guide](USAGE.md) · [Publish a release](PUBLISH.md)

## Repository map

| Path | Purpose |
| --- | --- |
| `assets/index.html`, `assets/app.css`, `assets/icons.js` | App shell, responsive layout and icons |
| `assets/app.js` | Navigation, profile, searches, history, favourites, direct playback, timer and remote controls |
| `assets/data.js` | Built-in channel catalogue, URL validation, M3U reader, XMLTV matching and Malaysia time formatting |
| `assets/directory.js`, `assets/stations.js`, `catalogue.cjs` | World TV parser, embedded snapshot and refresh logic |
| `assets/browse.js`, `assets/live.css` | Category and country menus, sorting and filtered playback queue |
| `assets/hls.min.js` | Bundled hls.js engine, version 1.6.13 |
| `assets/availability.js` | Muted video checks, cancellation, time-limited playback results and directory changes |
| `assets/studio.js`, `assets/studio.css` | Settings, themes, launch screen, channel artwork and responsive controls |
| `web.py`, `assets/manifest.webmanifest`, `assets/worker.js` | Static Home Screen edition, icon metadata and first-party shell caching |
| `assets/guide.js` | Import forms, file and network limits, listings, reminders and channel removal |
| `assets/collection.js`, `assets/listening.js`, `assets/media.css` | Radio, video and music libraries, loading transitions, play queue and Home layout |
| `media.py`, `assets/media-data.js` | Filtered Radio Browser and Apple listing metadata |
| `assets/stereo.mp4` | Local ten-second video with alternating audio channels |
| `browser.py` | Embeds the scripts, CSS, fonts, artwork and sample video in a portable HTML file |
| `android/native.py` | Local interface, file chooser, internal video player and isolated broadcaster viewer with fullscreen controls |
| `android/dex.py`, `android/resources.py` | Small DEX emitter, binary Android manifest and icon resources |
| `android/package.py`, `android/check.py` | APK packaging, signing and structural checks |
| `test.cjs` | Offline logic tests using a simulated DOM and media player |
| `downloads/` | The distributed 3.0 files and their SHA-256 checksums |

The Android application ID is `my.pulse.tv` from 3.0.1 (`my.pulse.live` up to 3.0). Java classes keep the `my.pulse.live` package. Version 3.0.1 has version code 5, minimum API 26 and target API 34. The build scripts generate a small Android wrapper directly. This project has no Gradle or Android Studio setup.

## Build locally

Run these commands from the repository root with Python 3.11 or newer. Use a virtual environment if desired. The browser packer uses the Python standard library. The Android packer uses `cryptography`.

```powershell
python -m pip install cryptography
python browser.py
python -B android/package.py
python -B android/check.py
```

On systems where Python 3 is named `python3`, replace `python` with `python3`. The output files are `PulseTV.html` and `PulseTV.apk` at the repository root. The published copies in `downloads/` stay unchanged. The Android packer embeds the HTML and restricts the script policy to local inline code.

## Host the iPhone and iPad edition

The [web ZIP](../downloads/PulseTV-web.zip) contains the contents of an HTTPS web root. Extract it to its own static hosting directory. Serve `index.html`, `worker.js`, `manifest.webmanifest` and all assets together. Use the correct JavaScript and manifest MIME types. Keep direct media requests on HTTPS and allow media and connect requests to the chosen providers. Do not add private playlist links to public site files.

To generate the same layout from source, run the following in a clean checkout.

```text
python web.py dist
```

Serve the generated `dist` directory at its own HTTPS root or subdirectory. The manifest and service worker use relative paths. The worker caches static app assets and excludes cross-origin media requests. Use a fresh download of the page after a new release. The portable `PulseTV.html` file and the APK do not register a service worker.

On an iPhone, open the hosted address in Safari and follow [the Home Screen steps](USAGE.md#iphone-and-ipad). No Xcode project, signed IPA or App Store listing is included.

## Signing and updates

Version 3.0.1 starts a new signing series because the earlier key is no longer available. Later releases with the ID `my.pulse.tv` must use the same new key. The paragraph below covers versions up to 3.0.

Version 1.0 used a one-time signing key. Versions 1.1, 2.0 and 3.0 share a package ID and signing certificate. They coexist with 1.0. The signing key for the supplied build is outside the repository. **A build signed with a different key cannot update this APK in place.** Preserve your playlist URLs and guide files before replacing it. Removing an installed app can erase its local settings.

For your own update series, set `PULSE_KEY` to the path of your own unencrypted RSA PEM private key **outside the repository** before packaging. Restrict access to the key, keep a secure backup, and never add the key to Git, release assets, logs or chat. The default build creates a fresh key in memory if the variable is absent. Keep the same key and signing certificate for future versions. Increase `versionCode` and update `versionName` in `android/resources.py` for each release. See [Android app signing](https://developer.android.com/studio/publish/app-signing).

## Verify the distributed files

From the repository root, run these commands in Windows PowerShell.

```powershell
Get-FileHash .\downloads\PulseTV.apk -Algorithm SHA256
Get-FileHash .\downloads\PulseTV.html -Algorithm SHA256
Get-FileHash .\downloads\PulseTV-web.zip -Algorithm SHA256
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

The tests cover catalogue and navigation state, filtering, playlist parsing, duplicates, input escaping, time conversion, XMLTV fixtures, favourites, reminders, mini-player state, channel changes and removal. They also check themes, saved settings, batch video motion, URL-bound picks and expired reports. They simulate the HLS error path, Android fallback, failed refresh, mirror and cache behaviour. Assertions use the 25-entry starter list and the 8,349-link World TV snapshot. Update the fixture counts when replacing the list.

Local checks inspect the ZIP, resources, manifest, DEX layout and APK v2 signature. They do not emulate Android, run a video decoder, render a screen or contact a channel server. Official Android SDK verification and on-device results are still pending for this version.

## Suggested device checks

1. Install the APK. Open the offline stereo clip in portrait and landscape.
2. Play an available direct feed. Minimise it, switch channels and try the timer.
3. Try a broadcaster page. Check that the domain and return button are visible, then enter fullscreen. Verify that Back exits fullscreen and returns to Pulse without an external browser.
4. Import a short playlist from a file, add a favourite and restart the app to check persistence.
5. Import an XMLTV file and leave Pulse open for a test reminder.
6. On a TV, test remote focus, OK and Back, including the source dialog.

## Android playback paths

The home activity loads an embedded HTML document. Direct media starts with the video element or bundled hls.js, depending on HLS support. If both inline paths fail to begin playback, the foreground player can use the APK's private VideoView activity. A closed or superseded player ignores stale callbacks. The video activity receives a validated HTTPS URL via an explicit internal intent.

Broadcaster entries open in a second, non-exported activity. The provider WebView has an Android return control, shows the current domain and blocks non-HTTPS navigation. It has no JavaScript bridge, file access or file chooser. The document picker belongs to the local import screen. The Android wrapper contains no external browser launch action.

## Rebuild World TV

The packaged catalogue is ready for offline browsing. To prepare a newer snapshot, download [the category M3U](https://iptv-org.github.io/iptv/index.category.m3u) and pass its local path to the packer.

```text
node catalogue.cjs /path/to/index.category.m3u
```

Review the generated `assets/stations.js` and counts, update the tests and documentation, then rebuild the HTML and APK. The snapshot generator and Live TV refresh use the same filtering logic. Review the Picks in `assets/browse.js` after a source change. They require both the channel identifier and the exact tested URL fingerprint. Repeat the playback check before replacing an entry. The public playlist stays separate from personal imports. Do not commit private playlists.

## Change the starter catalogue

Edit `assets/data.js`. Each station has a stable ID, display name, category, provider, language, guide ID, provider page and optional direct HTTPS URL. Preserve existing IDs to keep favourites attached. If a station is removed, also check the featured list, logo rules, catalogue table and tests. To change the starting profile for a new installation, edit `prefs` in `assets/app.js`. Build the HTML again before making the APK.

## Rebuild radio and title metadata

Run `python3 media.py` to download JSON metadata from Radio Browser and Apple. The existing snapshot is sufficient for a normal build. The generator fetches no stream content. It limits the directory to HTTPS listings, removes duplicate URLs, filters tags for spoken formats, and omits signed query strings. Review changes to country codes, topics, artwork hosts and counts in the output before release. Update the region map in collection.js if a new country appears. Recheck the associated test fixtures, user guides and release notes.

File media uses IndexedDB and object URLs. The tests use simulated players and local test blobs. Browser QA should also include a real file chosen from the device, local storage after a restart, the mini-player, playlist order, reduced motion and checking that stale playback events cannot interrupt a new selection.
