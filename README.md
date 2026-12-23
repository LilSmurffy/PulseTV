<p align="center"><img src="android/banner.png" width="240" alt="Pulse TV"></p>

# Pulse TV 1.1.0

Watch live TV, browse radio and organise your own channels. The Android app plays supported streams in Pulse and opens broadcaster websites in a separate viewer inside the APK. No Pulse account is required.

**[Download the Android APK](https://raw.githubusercontent.com/LilSmurffy/PulseTV/main/downloads/PulseTV.apk)** · [Browser edition](https://github.com/LilSmurffy/PulseTV/raw/refs/heads/main/downloads/PulseTV.html) · [SHA-256 checksums](downloads/SHA256SUMS.txt) · [Release notes](RELEASE.md)

**Already using 1.0?** Open the new launcher named **Pulse TV 1.1**. It installs alongside 1.0 because the earlier build used a one-time signing key. The two apps have separate settings, favourites and imports. Keep 1.0 until you have saved the original links or files you need.

## Start watching

1. Open **Home → World TV → Browse** or **Live TV → IPTV-org**. The [IPTV-org category playlist](https://iptv-org.github.io/iptv/index.category.m3u) is built in.
2. Combine **Categories**, **Countries** and search. Try **Sports**, **Movies** or **News**. The **Malaysia** shortcut also includes local broadcaster pages and radio.
3. Tap a channel to watch. In the Pulse player, **Previous** and **Next** stay within your selected results. Use the mini-player to keep watching while browsing. A heart saves the channel in **My list**.
4. Tap **Refresh** in Live TV for a newer catalogue. Pulse keeps the existing list if the update fails. Catalogue browsing works offline. Live viewing needs internet.

The included snapshot has **8,349 unique HTTPS HLS stream links in 30 categories**. A channel listed under several categories appears in each one. Live availability depends on the broadcaster, region, device and current schedule.

## Pick a version

| Platform | Setup |
| --- | --- |
| Android phone or tablet | Open the APK on Android 8.0 or later with a current Android System WebView. |
| Android TV | Transfer the APK, open it in a file manager and use the directional pad, OK and Back. The TV needs a working WebView. |
| Desktop browser | Save the HTML file before opening it. The browser edition opens provider pages in a new tab. |

If GitHub shows a preview instead of downloading, select **Download raw file**. The [full project ZIP](https://github.com/LilSmurffy/PulseTV/archive/refs/heads/main.zip) contains both builds in the **downloads** folder.

## What opens when you tap a channel

| Symbol | Android behaviour |
| --- | --- |
| Green play triangle | Uses a direct stream with Pulse controls. The built-in Android video player can take over if inline playback fails to start. |
| TV screen | Opens the broadcaster's page in Pulse TV. Use **Back to Pulse TV** to return. Some providers ask you to select a stream, sign in or use a supported device. |
| Heart | Saves a favourite locally. |
| Bell | Shows a reminder while Pulse is open. |

Alongside World TV, the starter list includes TVS, TV AlHijrah, Awesome TV, Maah TV, DW English, France 24, four radio stations and 15 links to broadcasters including RTMKlik and Tonton. Overlapping direct links are merged. **TV guide** displays matching XMLTV listings in Malaysia time. **Add source** accepts personal M3U playlists and direct HTTPS streams.

## Learn more

- [Installation, controls, privacy, sample playlists and troubleshooting](docs/USAGE.md)
- [Build from source and verify the APK](docs/BUILD.md)
- [Publish a GitHub release](docs/PUBLISH.md)
- [Directory sources, licences and credits](docs/SOURCES.md)

The local logic, APK structure and signature checks passed. This build still needs on-device playback testing. Pulse does not host channels or supply subscriptions. Use sources you are allowed to watch and keep private URLs and signing keys out of the repository.
