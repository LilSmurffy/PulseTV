# Pulse TV 3.0.1

- **Android installs as a separate app.** The earlier signing key is no longer available, so 3.0.1 uses a new key and the application ID `my.pulse.tv` (version code 5). It sits beside Pulse TV 3.0 and does not replace it. Playlists, favourites and settings do not carry over automatically.
- TV1, TV2, TV3 and other website-only channels explain the provider step first. A matching imported playlist entry plays inside Pulse.
- Dropped HLS streams are retried, including after the device reconnects, and playback errors are more specific.
- Automated tests and the project's APK checks passed. No physical device or live stream was tested.

The notes below describe 3.0.

# Pulse TV 3.0.0

[Android download](https://raw.githubusercontent.com/LilSmurffy/PulseTV/main/downloads/PulseTV.apk) · [Desktop HTML](downloads/PulseTV.html) · [iPhone and iPad web bundle](downloads/PulseTV-web.zip) · [Checksums](downloads/SHA256SUMS.txt) · [User guide](docs/USAGE.md)

## What changed

- Direct channels now show an animated tuning screen with a channel badge, signal rings and progress line. The transition responds to actual playback and buffering. Reduce motion disables the effects.
- Home has four new illustrated shortcuts. Select **Settings → Organise Home** to hide or reorder the nine optional rows.
- Radio includes 1,046 station entries in 121 countries. Choose a region, country and local area where available, or search by name and language. There are five Malaysian presets. Live station availability varies.
- Movies and TV Shows each offer personal video playback, genre browsing, a watchlist and links to Apple TV. The directory includes 441 movie-channel links and 401 series-channel links with some overlap. The 94 movie and 100 TV storefront listings link to the provider. Region, account and purchase restrictions may apply.
- Music plays files chosen on your device. Create and reorder playlists, like tracks, shuffle a selection, seek, repeat and use the mini-player. No subscription catalogue or music downloads are included.
- The APK is version 3.0, code 4, package `my.pulse.live`. Its signing certificate matched the 2.0 download byte for byte. Install over 1.1 or 2.0. The iOS edition remains a Home Screen web app.

## Verification

Automated checks passed on source, standalone HTML and the packaged Android payload. They cover location filters, channel switching, loading and buffering, bookmarks, playlists, watch history, resume points and Home customisation. The APK passed v2 signature and digest checks plus manifest, alignment, resource and DEX structure checks.

Browser checks used 338 and 390 CSS pixel widths and a desktop layout. A local stereo test verified transition to video, track advance, mini-player navigation and video resume. Test fixtures are excluded from the distribution. No physical phone, tablet or TV was used. The directory counts describe listings. No claim is made that every broadcast is online, playable on your network or available in your country.


## Playback check

On 23 December 2026, 13 of 29 sampled directory links showed advancing video in the version 2.0 browser check. Each sample was short and muted. The app includes these 13 URLs under Picks and tests your device separately when you request it.

| Group | Channels that started in the browser |
| --- | --- |
| Malaysia | Upin & Ipin Channel |
| News | Al Jazeera English, DW English, TRT World |
| Documentaries | BBC Earth US, CNA Originals, Curiosity NOW EN, History Hit, Love Nature HD |
| Sports | ACC Digital Network, beIN SPORTS XTRA, FIFA+, FIFA+ Women |

These checks cover startup only. They cannot confirm long sessions, audio, exact programme identity or availability in every country. The other links remain searchable. Refresh can change Picks when a tested link disappears or changes.
