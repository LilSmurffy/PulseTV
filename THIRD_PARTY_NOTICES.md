# Third-party notices

New PulseTV code is under the [MIT licence](LICENSE). No source code from the projects in [docs/references.md](docs/references.md) is included.

## In the app

| Component | Version | Licence | Used for |
| --- | --- | --- | --- |
| [hls.js](https://github.com/video-dev/hls.js) | 1.6.13 | [Apache-2.0](licences/HLS-LICENSE.txt) | HLS playback, `app/assets/hls.min.js` |
| [DM Sans](https://github.com/googlefonts/dm-fonts) | Regular, Bold | [OFL-1.1](licences/DM-Sans-LICENSE.txt) | Typeface |
| [Lucide](https://lucide.dev) | selected icons | [ISC](licences/Lucide-LICENSE.txt) | Most icons in `app/src/ui/icons.js` |

## In the Windows app only

| Component | Version | Licence |
| --- | --- | --- |
| Microsoft.Web.WebView2 SDK | 1.0.2903.40 | Microsoft WebView2 SDK licence (BSD-style, redistributable) |
| .NET runtime and Windows Forms | 8.0 | MIT |
| System.Security.Cryptography.ProtectedData | 8.0.0 | MIT |

The Android and iOS apps use only their platform SDKs.

## Data

| File | Source | Terms | Snapshot |
| --- | --- | --- | --- |
| `app/data/channels.json` | [IPTV-org](https://github.com/iptv-org/iptv) | Unlicense. Lists links only | December 2026 |
| `app/data/radio.json` | [Radio Browser](https://www.radio-browser.info) | Public domain directory data | December 2026 |
| `app/data/films.json` | [Wikidata](https://www.wikidata.org), licence and media details from [Wikimedia Commons](https://commons.wikimedia.org) | Wikidata is CC0. Each film records its own licence and credit | 24 December 2026 |
| `app/data/store.json` | Apple storefront links kept from 3.0 | Links and poster addresses only. Off by default | December 2026 |

The film list accepts only public domain, CC0, CC BY and CC BY-SA entries, as recorded on Commons. That record can be wrong or differ by country.

## Made for PulseTV

The app icon, banner, karaoke backing tracks and charts are original. The four pictures in `app/assets/*.webp` were generated for Pulse TV and carried over from 3.0. The two built-in songs use tunes and words published before 1930: “Ah! vous dirai-je, maman” (1761) with Jane Taylor's words (1806), and “New Britain” (1829) with John Newton's words (1779). The backing audio is synthesised on the device.

No vocal-separation model is included.

## Build tools (not distributed)

esbuild 0.28.2 (MIT), Playwright 1.63.0 (Apache-2.0), Android Gradle Plugin 8.7.3 (Apache-2.0), AOSP dx (Apache-2.0), Python cryptography (Apache-2.0 or BSD).
