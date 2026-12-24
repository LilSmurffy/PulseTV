# Reference projects

Every repository below was fetched on 24 December 2026 and the listed files were read. **No code, artwork, naming or screens were copied.** PulseTV's versions were written from the idea, from public format descriptions, or both. “Read in part” means an excerpt.

| Project | Revision | Licence | Files read | Useful idea | In PulseTV |
| --- | --- | --- | --- | --- | --- |
| [VLC Android](https://github.com/videolan/vlc-android) | `1254d0d373` | GPL-2.0 | `media/PlaylistManager.kt` (in part) | One manager owns the queue, resume state and player events | `app/src/playback/coordinator.js` |
| [IPTV-org](https://github.com/iptv-org/iptv) | `687ce79ae9` | Unlicense | Repository layout; the playlist format via our parser | Country-tagged guide IDs | `parse/m3u.js`, data snapshot |
| [IPTV Mine Pro](https://github.com/samyak2403/IPTVMine-Pro) | `12a0f94d70` | MIT | `player/PlaybackRecoveryCoordinator.kt` | Recovery as a testable decision, separate from the player, with a retry budget | `playback/recovery.js` |
| [IPTVnator](https://github.com/4gray/iptvnator) | `a5f887b3a9` | MIT | `workers/epg-streaming-parser.ts` (in part) | Parse guides off the interface thread without a document tree | `parse/xmltv.js`, `core/worker.js` |
| [Metrolist](https://github.com/MetrolistGroup/Metrolist) | `61bd8f5f0c` | GPL-3.0 | `playback/QueueSource.kt`, `lyrics/LyricsUtils.kt` (in part) | Keep manual queue additions distinct from generated ones | Queue insert and append in `playback/queue.js` |
| [Prism](https://github.com/Yigder/Prism) | `2655ff3450` | GPL-3.0 | `data/lyrics/LyricSearch.kt` (in part) | Find a song from a remembered line | On-device lyric search in `core/library.js` |
| [SimpMusic](https://github.com/maxrave-dev/SimpMusic) | `f94e80a4f6` | GPL-3.0 | `player/content/CrossfadeEffects.kt` (in part) | Let the player take colour from the record | Player tint in `ui/player.js` |
| [Spotube](https://github.com/team-spotube/spotube) | `8fbb86ea43` | AGPL-3.0 | `plugin/guard/MetadataPluginGuard.kt` | A missing provider shows a clear state instead of breaking the page | Per-provider switches in `core/state.js` |
| [Musify](https://github.com/gokadzev/Musify) | `e4cd73ffef` | GPL-3.0 | `services/lyrics/lrc_parser.dart` | LRC cases to cover: offsets, repeated stamps, word stamps | `parse/lyrics.js` |
| [WikiStream](https://github.com/magnusmanske/wikistream) | `dceadd6021` | GPL-3.0 | `scripts/wikistream.php` (in part) | Use Wikidata's video statement, exclude trailers, check rights | `providers/films-query.js` |
| [NewPipe](https://github.com/TeamNewPipe/NewPipe) | `da0f329abc` | GPL-3.0 | `model/StreamStateEntity.kt` | Ignore the first seconds and treat the ending as finished | `core/history.js` |
| [PeerTube](https://github.com/Chocobozzz/PeerTube) | `0f75cdc2c9` | AGPL-3.0 | `upnext/end-card.ts` (in part) | Make “what next” explicit and cancellable | “Next: name” on the karaoke result |
| [UltraStar Play](https://github.com/UltraStar-Deluxe/Play) | `a4aaa0b313` | MIT | `PlayerScoreControl.cs`, `PlayerMicPitchTracker.cs` (in part) | Judge each beat once; golden beats count double; reward whole lines | `karaoke/scoring.js` |
| [UltraStar format](https://github.com/UltraStar-Deluxe/format) | `7328e4df4a` | MIT | The unversioned format description | The specification for charts | `parse/ultrastar.js` |
| [Karaoke Eternal](https://github.com/bhj/KaraokeEternal) | `e9aa629146` | ISC | `selectors/getRoundRobinQueue.ts` | Rotate singers rather than songs | `karaoke/rota.js` |
| [Nightingale](https://github.com/rzru/nightingale) | `9956bd3f79` | GPL-3.0 | `lib/pitch/detect.ts` | Gate pitch by loudness, clarity and range | `karaoke/pitch.js`, written from the McLeod method |
| [KaraokeArcade](https://github.com/matt-antone/KaraokeArcade) | `f8eb3e0d80` | ISC | `schemas/003-queue-linked-list.sql` | Reordering needs a stable order | Rota entries with their own IDs |
| [IPTV Live](https://github.com/UsamaSarwar/iptv) | `5ff84166f6` | MIT | File layout only | Channel watch page structure | Not used directly |
| [TeeVee](https://github.com/housamz/iptv) | `7f2494517d` | Apache-2.0 | File layout only | A small browse, search and play flow | Not used directly |
| [Globe TV](https://github.com/HarryJiang266/globe-tv) | `91b6b00732` | MIT | `assets/js/globe.js` (in part) | Country discovery | Country lists. A globe view was not built |
| [Tiwee](https://github.com/neffex97/Tiwee) | `8a4a454d5c` | GPL-3.0 | `core/utils/single_flight.dart` | Share one running refresh between callers | `singleFlight` in `core/util.js` |
