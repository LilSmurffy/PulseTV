<p align="center"><img src="android/banner.png" width="240" alt="Pulse TV"></p>

# Pulse TV 1.0.0

A player for Malaysian TV, radio and your own playlists. Browse by channel, see what's on in Malaysia time and switch streams without leaving the player. No Pulse account is needed.

**[Download the Android APK](https://raw.githubusercontent.com/LilSmurffy/PulseTV/main/downloads/PulseTV.apk)** · **[Download the browser edition](https://github.com/LilSmurffy/PulseTV/raw/refs/heads/main/downloads/PulseTV.html)** · [Verify your download](downloads/SHA256SUMS.txt) · [Version 1.0 notes](RELEASE.md)

On a phone, open the APK link in your browser. If GitHub shows a preview, select **Download raw file**. For the browser edition, save the HTML file first. You can also [download the full project as a ZIP](https://github.com/LilSmurffy/PulseTV/archive/refs/heads/main.zip) and open the **downloads** folder.

| Edition | What you need | How to start |
| --- | --- | --- |
| Android phone or tablet | Android 8.0 or newer and a current Android System WebView | Download the APK and open it on the device. |
| Android TV | A compatible Android TV device with WebView | Transfer the APK to the TV, open it in a file manager and use the remote. Provider links need a compatible browser or app. |
| Desktop browser | A current browser with JavaScript enabled | Download the HTML file and open it locally. |

**Public edition** · Your local profile starts as Pulse Viewer. The package ID is `my.pulse.viewer`.

**Build status** · This is a public test build. Local package and logic checks passed. Visual layout, Android installation and live feeds still need device testing. The APK uses a one-time signing key. Keep copies of your playlists before replacing it with a future build.

## First five minutes

1. Open the initials at the top right. Choose **Test the player**. The offline clip loops for 10 seconds and alternates the left and right audio channels.
2. Choose **Live TV → In-app**. Select a channel with a green play symbol. Try TVS for video or Traxx FM for audio.
3. Select a heart. The channel moves to **Quick tune** and appears under **My list → Favourites**.
4. Open **TV guide**. If listings load, choose a row and select the bell beside a future programme. Keep Pulse open for the reminder.
5. Choose **Add source** to import an M3U playlist or a direct HTTPS stream. The [user guide](docs/USAGE.md) includes a sample playlist and a matching XMLTV example.

## What the channel icons mean

| Icon | What happens |
| --- | --- |
| Green play triangle | Pulse tries to play the media URL directly. Its controls include a mini-player and a sleep timer. |
| Diagonal arrow ↗ | Pulse opens a provider website or app. The provider may require sign-in, a channel selection or a subscription. |
| Heart | Save or remove a favourite. This does not download the video. |
| Bell | Remind you in Pulse while the app is open. |

The starting catalogue has **25 entries**. Six are direct video links, four are direct radio feeds and 15 open providers. Availability can vary by region, schedule, device and provider. The app includes no subscription credentials or premium channel access.

| Route | Included entries |
| --- | --- |
| Direct video | TVS, TV AlHijrah, Awesome TV, Maah TV, DW English, France 24 |
| Direct radio | Nasional FM, Traxx FM, Ai FM, Minnal FM |
| RTMKlik | TV1, TV2, Sukan RTM, TV Okey, Berita RTM, TV6 |
| Tonton | TV3, 8TV, TV9, NTV7 |
| Other provider pages | Astro Awani, Bernama TV, Al Jazeera, NASA+, FIFA+ |

## How it works

The Android app loads a local interface inside Android System WebView. It sends HTTPS media requests to the chosen servers. For a compatible direct stream, the Android build also offers the system video player. The browser edition has the same interface and its own local settings. Pulse runs without a backend or channel relay.

- **Home** shows featured channels, favourites, imported stations, recently opened channels and categories. The artwork illustrates genres and does not identify the current programme.
- **Live TV** searches channels, providers, groups, languages, channel IDs and current programme titles when listings are available.
- **TV guide** reads XMLTV and matches programmes to channels by ID or name. Times use Asia/Kuala_Lumpur.
- **My list** manages favourites, history, reminders and imported channels.

## Learn more

- [Installation, playlists, controls, privacy and troubleshooting](docs/USAGE.md)
- [Build from source, understand the code and verify the APK](docs/BUILD.md)
- [How to publish a GitHub release](docs/PUBLISH.md)
- [Sources and credits](docs/SOURCES.md)

Keep personal playlists and signing keys out of the repository. Use streams you have permission to access.
