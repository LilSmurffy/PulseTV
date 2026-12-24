# What was tested

Version 4.0.0, 24 December 2026. **No physical phone, tablet, TV, iPhone or home PC was used.** Tests ran in desktop Chromium, Android emulators, an iPhone simulator and a Windows server, and against real public sources from a machine in the United States.

## Acceptance scenarios

| Scenario | Result | Where |
| --- | --- | --- |
| Rapid switching on a 10,000-entry list. Only the last choice plays | Pass | Chromium with fixture streams |
| A broken list update keeps the previous list and saved channels, also after a restart | Pass, three kinds of bad reply | Chromium |
| Music → movies → same queue → karaoke → back, never two sounds | Pass | Chromium |
| Microphone denied: lyrics-only mode works | Pass | Chromium, simulated refusal |
| Captioned film resumes within two seconds after a restart, also offline with a local file | Pass | Chromium |
| Karaoke timing against known timestamps | Pass | Unit tests to 1 ms; on-screen sweep in Chromium |
| Pitch scoring with predefined data | Pass: 10,000 for perfect, exact partial value, 0 for silence, 0 for a wrong note | Unit tests, and Chromium with a recorded tone as the microphone |
| Microphone closes on exit | Pass | Chromium, Android 14 and 15 emulators |
| Phone, landscape, tablet and desktop sizes | Pass at six sizes: nothing off screen, every control named, touch targets at least 40 px high | Chromium |
| Large text at 200%, reduced motion, keyboard and arrow keys | Pass | Chromium |
| Text contrast at least 4.5:1 in all 12 theme and accent pairs | Pass | Calculated |
| Local-only mode makes no request | Pass | Chromium, every request recorded |
| History deletion, playlist export, backup and restore | Pass | Chromium |
| Upgrade from the real 3.0 page | Pass: saved items, files, playlists and name | Chromium |

## Platforms

| Platform | Built | Ran | What the run covered |
| --- | --- | --- | --- |
| Android | Yes, Gradle with lint, and the release APK | Emulators, Android 14 and 15 (13 also opened and sang) | Update over 3.0.1, launch, karaoke four times in a row, microphone on and off, Back, live radio in the background with system controls and a headset pause button |
| iOS | Yes, Xcode 16.4, simulator and unsigned device build | iPhone simulator | Launch, keychain, karaoke stage |
| Windows x64 | Yes, .NET 8 | Windows Server on GitHub | Launch, protected storage, karaoke stage (the server has no microphone) |
| Browser | Yes | Chromium | Everything in the first table |

Google's `apksigner` and `aapt2` accept the release APK.

## Real sources, from the United States

| Kind | Played |
| --- | --- |
| Free films from Wikimedia Commons | 9 of 10 sampled |
| Live channels | 8 of 12 sampled |
| RTM radio | 4 of 4 |

TVS and TV AlHijrah answered “not found”, and Awesome TV and France 24 could not be reached. That may differ in Malaysia. The `real-sources` job repeats this check on every build.

## Performance

Headless Chromium, software rendering, 2-core Linux machine, 390 × 844. **These are not phone results.**

| Measure | Result |
| --- | --- |
| Page ready | 191 ms |
| Open Live TV with 8,364 channels | 115 ms |
| Scroll channels, middle and 95th percentile frame | 16.7 ms and 17.8 ms |
| Scroll films, middle and 95th percentile frame | 16.7 ms and 17.4 ms |

On GitHub's busier machine, 12 of 240 film-scrolling frames took longer than 33 ms. 120 Hz was not measured.

## Not tested

- Any physical device, including Xiaomi phones, Android TV remotes, Bluetooth delay, headset removal and phone calls
- Malaysian networks, and TV1, TV2 and TV3 on the broadcasters' own pages
- Real Jellyfin and Navidrome servers. Tests use simulated replies
- Real singing, two-microphone duets, calibration and vocal reduction by ear
- Party control between two real phones. The server and rules are tested separately
- Screen readers in use (TalkBack, VoiceOver, Narrator). Names and roles are checked automatically
- Picture in picture and device casting
- Long sessions and battery use

## Known limits

- TV1, TV2, TV3 and several other Malaysian channels have no authorised direct stream, so they open the broadcaster's page.
- DRM, DASH and streams that need custom headers do not play.
- Browsers block live streams without CORS headers. The Android and Windows apps avoid this. iOS uses its own HLS player.
- Gapless playback preloads the next track. A very short gap can remain, depending on the file.
- True vocal separation is not included, because no suitable redistributable model was bundled. An instrumental file is the reliable option.
- Added media is copied into app storage. Long recordings and large libraries need space.
- The globe view for radio was not built. Country and city lists cover the same stations.
- Very old Android WebView versions (before 100) will not start the app. Update Android System WebView from the Play Store.
