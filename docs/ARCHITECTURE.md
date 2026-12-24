# Architecture

PulseTV is one web app core inside thin native shells. The 3.0 app already worked this way, so upgrades keep their data, and one set of tests covers every platform.

```
app/src/core       storage, settings, network guard, library, backup, 3.0 upgrade, translations
app/src/parse      M3U, XMLTV, LRC, SRT, UltraStar, audio tags. Pure functions
app/src/playback   coordinator, queue, recovery rules, item → address
app/src/providers  bundled directories, film query, Jellyfin and Subsonic
app/src/karaoke    pitch, scoring, stage, microphone, singer order, party rules, QR
app/src/ui         one file per section, plus player, dialogs and focus
app/data           directory snapshots
shells/android     Java activity, playback service, keystore, party server
shells/ios         Swift, WKWebView
shells/windows     C#, WebView2
legacy/v3          the complete 3.0 source
```

`scripts/build.mjs` bundles everything into one page, `build/PulseTV.html`. The shells ship that file.

## Rules worth keeping

- **One coordinator owns sound.** Every request gets a number. Work from an older number is dropped, so a slow channel can never start late. The karaoke stage borrows the speakers with `claim()` and hands them back.
- **One door to the network.** Fetches go through `core/net.js`, and stream addresses through its `allow()`. Local-only mode is enforced there. Artwork uses `externalArt()`.
- **Parse, then replace.** A channel list is saved only after it parses and looks complete.
- **Remote text is data.** The DOM builder inserts text nodes. The content security policy allows only the page's two scripts, by hash.
- **Pure logic stays pure.** Recovery, scoring, pitch, singer order, party rules and “Surprise me” have no DOM, network or clock of their own.

## Data

IndexedDB database `pulsetv`, schema version 1, in `core/db.js`. To change it, add a step to `upgrades` and raise `DB_VERSION`. Never edit a released step. The 3.0 import in `core/migrate.js` runs once and leaves the old data in place.

## Shell messages

The page posts `{ id, type, … }`. A shell answers with `__pulse('reply', { id, value | error })` and sends events such as `__pulse('media', { action })`. A shell lists what it supports in `features`, and the page hides or replaces the rest.

| Feature | Android | iOS | Windows | Browser |
| --- | --- | --- | --- | --- |
| `fetch` for servers without CORS | yes | yes | yes | no |
| `secrets` in the platform store | Keystore | Keychain | DPAPI | session only |
| `party` server | yes | no | no | no |
| `systemPlayer` | yes | no | no | no |

## Security notes

- Android sets `allowUniversalAccessFromFileURLs` for the bundled page because many public streams omit CORS headers. That WebView cannot navigate away from the bundled page. Broadcaster sites open in a separate activity with no bridge.
- Android allows plain HTTP at the platform level because home servers cannot be listed in advance. The app code accepts it only for private addresses.
- The party server listens on the Wi-Fi address only while a party runs. It needs the pairing code and host approval. Traffic is plain HTTP, so anyone able to read that Wi-Fi network could read it.

## Adding a provider

Return items shaped like `{ id, kind, title, url | ref, genres, provider }`, add a switch in `DEFAULT_PREFS.providers`, and list its hosts in Settings. If it needs a token, build the address at play time in `playback/resolve.js` and never store it.
