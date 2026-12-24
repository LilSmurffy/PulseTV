# PulseTV

Live TV, Music, Movies and Karaoke in one app. Free, open source, no ads, no account, no tracking.

**Version 4.0.0** · [User guide](docs/USAGE.md) · [Build it](docs/BUILD.md) · [Architecture](docs/ARCHITECTURE.md) · [What was tested](docs/TESTING.md)

![Home, Live TV, Music, Movies and Karaoke](docs/screenshots/overview.png)

## Get it

| Platform | How |
| --- | --- |
| Android 8 or newer, Android TV | [PulseTV.apk](downloads/PulseTV.apk). Installs over 3.0.1 and keeps your data |
| Any modern browser | Download [PulseTV.html](downloads/PulseTV.html) and open it |
| Windows 10 and 11, 64-bit | Open the newest passing [build](../../actions/workflows/build.yml) and download `PulseTV-windows-x64` (needs a GitHub sign-in) |
| iPhone and iPad | Build with Xcode. See [the steps](docs/BUILD.md#iphone-and-ipad) |

Pulse TV 3.0 and earlier used a different signing key, so 4.0 installs beside them. [Checksums](downloads/SHA256SUMS.txt)

## What it does

- **Live TV.** Your M3U lists, 8,000 public channels by country, programme guide, reminders and automatic recovery when a feed drops.
- **Music.** Your files or your own Jellyfin or Navidrome server, synced lyrics, playlists, mixes made on your device, and about 1,000 radio stations.
- **Movies.** About 2,600 public-domain and openly licensed films, your own videos, captions and resume.
- **Karaoke.** Tap **Sing this song** and the player becomes a stage. UltraStar charts, live pitch, transparent scoring, duets and a fair singer queue.
- **Surprise me.** Pick a mood and a time limit, get one thing to play.
- English and Bahasa Melayu.

Online sources are off until you turn them on, and **Local-only mode** stops every network request.

## Licence

[MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and the [projects studied](docs/references.md). PulseTV hosts no media. Channels and films belong to their owners, and availability depends on them. The 3.0 source is in [`legacy/v3`](legacy/v3).
