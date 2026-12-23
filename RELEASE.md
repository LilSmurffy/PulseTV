# Pulse TV 2.0.0

[Android download](https://raw.githubusercontent.com/LilSmurffy/PulseTV/main/downloads/PulseTV.apk) · [Desktop HTML](downloads/PulseTV.html) · [iOS web bundle](downloads/PulseTV-web.zip) · [Checksums](downloads/SHA256SUMS.txt)

## What changed

- Home Screen web app for iPhone and iPad with a standalone layout, touch icon, safe-area spacing and inline HLS playback. The site requires HTTPS for installation features. Broadcaster pages may open in Safari.
- Redesigned Home, photo banners, new channel cards, animated launch screen and player loading states. Choose from five colour themes in the gear menu.
- Playback checks, a local 30-minute availability filter, an option to hide failures, and a New filter after directory refresh.
- The Android app is `my.pulse.live`, version name `2.0`, version code `3`. Its signing certificate matched the distributed 1.1 APK. A real-device update remains untested.

## Playback check

On 23 December 2026, 13 of 29 sampled directory links showed advancing video in the release browser. Each sample was short and muted. The app includes these 13 URLs under Picks and tests your device separately when you request it.

| Group | Channels that started in the browser |
| --- | --- |
| Malaysia | Upin & Ipin Channel |
| News | Al Jazeera English, DW English, TRT World |
| Documentaries | BBC Earth US, CNA Originals, Curiosity NOW EN, History Hit, Love Nature HD |
| Sports | ACC Digital Network, beIN SPORTS XTRA, FIFA+, FIFA+ Women |

These checks cover startup only. They cannot confirm long sessions, audio, exact programme identity or availability in every country. The other links remain searchable. Refresh can change Picks when a tested link disappears or changes.

## Verification

The browser review covered the launch layout, Home, Settings, channel filters, real playback checks and the local test clip. Phone-width previews used 390 and 340 CSS pixels. Automated checks covered app logic in the original scripts, the standalone HTML and the APK payload, plus APK v2 signing, manifest, resources and bytecode structure. No physical iPhone, iPad, Android or Android TV device was used to test this release.
