# Pulse TV 1.1.0

[Android APK](https://raw.githubusercontent.com/LilSmurffy/PulseTV/main/downloads/PulseTV.apk) · [Browser edition](https://github.com/LilSmurffy/PulseTV/raw/refs/heads/main/downloads/PulseTV.html) · [Checksums](downloads/SHA256SUMS.txt) · [User guide](docs/USAGE.md)

## Android installation

The launcher is **Pulse TV 1.1**. The package ID is `my.pulse.live`, version name `1.1`, version code `2`. Install it alongside the earlier public build. Version 1.0 used a different signing key and package ID. Favourites, history, guides, settings and private imports do not transfer automatically.

## New in this build

- The APK opens broadcaster links in an internal viewer with a visible return button and a fullscreen video handler. The desktop HTML edition still uses a separate browser tab.
- World TV bundles 8,349 distinct HTTPS HLS links from the IPTV-org category list, with 30 categories. Search, filter by country, sort or jump to Malaysia.
- Previous and Next follow the current selection in the Pulse player. Manual refresh keeps the previous catalogue if the download is invalid or fails.
- Both builds include hls.js 1.6.13. The Android build has an additional built-in video player for compatible streams.

## Checks and limitations

The APK v2 signature, package structure and file hashes passed local checks. Offline tests exercised the source, the packaged HTML and the interface extracted from the APK. They simulated playback errors and catalogue refresh. No Android device, live channel or provider sign-in was tested for this release.

HTTP-only feeds, DASH, links requiring custom headers and certain URL parameters are excluded from World TV. Some supported links may still be offline, geoblocked or incompatible. Provider websites may decline embedded playback. No DRM keys or subscription credentials are included.
