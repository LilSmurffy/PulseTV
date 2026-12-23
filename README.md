<p align="center"><img src="android/banner.png" width="230" alt="Pulse TV"></p>

# Pulse TV 3.0

A personal TV, radio, video and music player for Android, Android TV, iPhone, iPad and desktop. Pick a theme, find a live stream that works on your network and save your favourite channels. The app connects directly to broadcasters.

**[Android APK](https://raw.githubusercontent.com/LilSmurffy/PulseTV/main/downloads/PulseTV.apk)** · [Desktop HTML](https://github.com/LilSmurffy/PulseTV/raw/refs/heads/main/downloads/PulseTV.html) · [iOS web app bundle for hosting](https://github.com/LilSmurffy/PulseTV/raw/refs/heads/main/downloads/PulseTV-web.zip) · [Checksums](downloads/SHA256SUMS.txt) · [Release notes](RELEASE.md)

<img src="assets/sarawak.webp" width="100%" alt="A rhinoceros hornbill in a Borneo rainforest, the new Pulse TV nature banner">

## New in 3.0

| Section | Start here |
| --- | --- |
| Radio | Choose a region, country or local area. Search 1,046 station entries in 121 countries, or use the Malaysia shortcut. |
| Movies and TV Shows | Choose live channels, add videos from your device or save Apple TV listings to your watchlist. On phones, both sections are under Watch. |
| Music | Select personal files, create playlists and use the queue, shuffle, repeat and mini-player. |
| Home | Go to Settings → Organise Home to move or hide rows. |
| Player | See the channel and loading state while the connection starts. Enable Reduce motion for a still transition. |

[Full walkthrough](docs/USAGE.md#new-in-pulse-tv-30) · [What was tested](RELEASE.md)

## Install

| Device | What to do |
| --- | --- |
| Android 8.0 or newer | Open the APK with a current Android System WebView installed. Install over 1.1 or 2.0. All three builds use the same app ID and signing certificate. |
| Android TV | Transfer the APK, install from a file manager and use the remote. The device needs a working WebView. |
| iPhone or iPad | Open a hosted edition of Pulse TV in Safari. Choose **Share → Add to Home Screen**, turn on **Open as Web App** if shown, then tap **Add**. |
| Web host | Extract the [web bundle](downloads/PulseTV-web.zip) to its own HTTPS directory. Open the directory URL in Safari. [Hosting instructions](docs/BUILD.md#host-the-iphone-and-ipad-edition) |
| Desktop | Save the single HTML file to disk and open it in a current browser. |

The iOS edition is a Home Screen web app. The ZIP contains its website files. It cannot be installed directly as an IPA. Earlier Android 1.0 builds have a separate app ID and keep separate data.

## Find something that plays

1. Open **Live TV → Picks**. The 13 links in Picks started playing during the [release check](RELEASE.md#playback-check). The selection includes sports, documentaries, news and a Malaysian kids channel.
2. Choose **Check channels**. Pulse tries up to eight public video feeds, one at a time, with sound muted. This uses data. A successful batch turns on **Available only**. Repeat to test other feeds in your selection.
3. **Available only** shows your own recent playback results on Home and Live TV. A check requires advancing video. Results expire after 30 minutes. No broadcaster is guaranteed to stay online.
4. Turn off **Available only** to browse other channels. Try **Malaysia**, **All** or **IPTV-org**. Combine a category, country and search term. **Refresh** updates the list and **New** shows URLs added since the previous successful snapshot.

The bundled directory contains 8,349 unique HTTPS HLS links across 30 categories. Picks is a subset. Location, rights, codecs and network conditions can change what plays.

## Make it yours

- **Settings** is the gear at the top. Choose Lagoon, Iris, Ember, Lime or Daylight. Manage sound, motion, viewing history, playback checks and imports.
- **Home** features an animated launch screen, channel artwork, Quick tune and category shortcuts. Illustrations represent genres. They do not show the current programme.
- **Player** supports a mini-player, filtered channel switching and a sleep timer. Android has a second built-in video player and a separate broadcaster viewer. Website links can open in Safari on iOS.
- **TV guide** reads XMLTV in Malaysia time. **My list** holds favourites, history, reminders and imports on this device.

## Guides

- [Setup, sample playlists, controls, privacy and troubleshooting](docs/USAGE.md)
- [Build, host and verify the app](docs/BUILD.md)
- [Publish a GitHub release](docs/PUBLISH.md)
- [Directory sources and licences](docs/SOURCES.md)

Use channels you have permission to access. Pulse TV does not host or record broadcasts, issue subscriptions or supply credentials.
