# Using Pulse TV

[Downloads](../README.md) · [Version notes](../RELEASE.md) · [Build guide](BUILD.md)

## Install and run

### Android phone

1. Download **PulseTV.apk** from the [downloads folder](../downloads).
2. Open the file in Downloads. If Android asks about installing from this source, check the file and publisher before continuing. You can remove the source permission after installation. Leave Play Protect enabled.
3. Launch **Pulse TV 3.0**. Open **Settings → Test the player**. Listen for alternating tones. The left and right labels should match your headphones.
4. Return to **Live TV** and select **IPTV-org**. The offline test checks local media. Live channels also need a network connection and a working source.

**Updating Android** · The 3.0 download has the same package ID and signing certificate as 1.1 and 2.0. Install over the existing app to retain local data. Version 1.0 installs separately. The earlier public build used a one-time signing key. You can keep both apps installed. Your existing favourites, private imports and history stay with the old app. Keep your original playlist and guide files.

Root and bootloader changes are unnecessary. A custom ROM needs a working Android System WebView provider.

### Android TV

Transfer the APK with a USB drive or your usual file-transfer method. Choose it in the TV's file manager and follow the system prompts. Launch Pulse TV from the app list. Use the directional pad to move, OK to choose and Back to close the current view. The app needs a working Android System WebView. If there is no file picker, use a direct HTTPS link or paste the playlist text.

### iPhone and iPad

1. Open the hosted Pulse TV address in Safari. If the host limits access, sign in with the account that has access.
2. Open **Share → Add to Home Screen**, enable **Open as Web App** if it appears, then tap **Add**. See [Apple’s instructions](https://support.apple.com/en-my/guide/iphone/iphea86e5236/ios).
3. Launch from the icon and save favourites in that copy. A separate browser tab or another device can have different storage. Use a current Safari version with JavaScript and website data enabled.
4. Direct channels use the inline player and can use Safari’s HLS support. A provider website may open separately. If automatic playback is blocked, tap the video control.

The public repository provides a [ready-to-host web bundle](../downloads/PulseTV-web.zip). If you only have a ZIP, [host its contents](BUILD.md#host-the-iphone-and-ipad-edition) before using the Safari steps. The APK is for Android.

### Desktop browser

Download **PulseTV.html** and open the saved file in a modern browser. Do not paste the file contents into a URL bar. The browser and Android versions keep their settings separately. A private window, moving the HTML file or clearing browser data may remove access to previous settings. Network media and provider pages need an internet connection.

## New in Pulse TV 3.0

The four picture shortcuts on Home open **Movies**, **TV Shows**, **Radio** and **Music**. On a phone, **Watch** opens Movies and includes a tab for TV Shows. The heart in the top bar opens **My list**. On large screens, use the named navigation tabs. The gear opens Settings. The TV guide remains available inside Live TV.

### Make Home yours

Open **Settings → Organise Home**. Use the eye to hide or show a row, and the up or down controls to move it. Changes are saved immediately on this device. **Reset layout** restores the default order and visibility. The large feature and four shortcuts stay in place. A row with nothing to show appears when it has content. Turn off **Show cover art** to stop loading Apple cover images. **Reduce motion** also applies to channel transitions.

### Tune in by place

Open **Radio**. Choose a region, a country, then a local area where the directory has state or city information. The **Malaysia** shortcut shows BFM 89.9 plus the four RTM presets. **Reset** clears the location, topic and search. The last selected place is remembered. Search also matches language, country name, country code and station name. Combine search with News, Talk, Sports, Weather, Information, RTM or Saved. The sort control cycles between Recommended, A–Z and Country.

Tap a station to start it in Pulse. Select the heart to save it. Minimise the player to keep listening while browsing. Next and Previous follow the selection captured when playback began. The list button shows the current queue near the playing item. The moon sets a sleep timer. A failed station can be retried or skipped. The TV availability check does not test radio. Station names, formats and locations come from directory metadata and may be incomplete.

To add a station you have permission to listen to, open **Live TV → Add source → Stream**, supply its HTTPS address and enter **Radio** as its category. M3U entries labelled Radio work too. The **Imported** radio filter appears when you have added one. Reset location filters to see imports that have no location.

### Movies and TV shows

- **Explore** shows personal videos, live channels and Apple TV listings. Search for a title, genre, year or channel. Select a cover to view its year, creator or series, genre and provider.
- **Live channels** plays direct feeds inside Pulse. There are 441 links tagged Movies and 401 tagged Series in the bundled IPTV-org directory. Some links appear in both categories. Use the channel-check shortcut to open Live TV with that genre selected. The availability and failed-stream settings apply to these feeds.
- **My videos** opens local media selected through **Add videos**. Choose the Movies or TV Shows section before adding. Use names like `Show S01E02.mp4` to sort episodes together. Direct MP4 imports labelled Movies or Series also appear here. With history enabled, Pulse saves the playhead and resumes unfinished videos. Completing a video clears its position. The Android compatibility player cannot report progress.
- **Watchlist** remembers saved storefront entries. The combined list lives under **My list → Watchlist**. The 94 movie listings use Apple's Malaysian store. The 100 TV listings use the US store and can include seasons or box sets of the same show. These are discovery links. Streaming or buying a title depends on the provider, your account and your region. Pulse includes no movie subscriptions or mirror access.

### Music and playlists

Choose **Music → Add music** to select one or more audio files. File support depends on the device. Try MP3, AAC or M4A. Pulse recognises filenames such as `Artist - Track.m4a`. Use the sort control to group by artist or title. The heart adds a track to Liked. Select the options beside a track to create a playlist or toggle its membership in existing ones.

Open a playlist to play or shuffle its contents. Track options let you move an item up or down. The playlist options let you rename or delete it. Deleting a playlist leaves its audio in the library. In the player you can seek, mute, repeat one track, skip and open the queue. Playback advances through the selected queue. The mini-player continues while you browse Pulse. Leaving the app pauses playback.

### Privacy and storage

Files are selected through the device picker. Pulse stores a local copy in IndexedDB when available. Large files use device storage. If a copy cannot be saved it remains available for that session and Pulse shows a notice. Removing a copy also removes references to that item in playlists. Original files are unaffected. Keep the originals and backups. Clearing app storage or browser data may remove the library and preferences.

The app stores playlists, library preferences, saved titles and playback positions on the device. It does not upload selected media. Browsing with cover art enabled requests images from Apple. Tuning in contacts the selected stream provider directly. Providers can see network information such as your IP address and apply their own policies.

### Channel loading

Selecting a direct feed opens a transition with the channel name and available details. The progress line indicates that Pulse is waiting for a stream. It fades when playback starts and returns during buffering. The player tries another supported method where possible. Use Retry, Next or Back if a stream is unavailable. The Android provider viewer has its own loading indicator. Choosing the native Android player uses Android's separate controls.


## Settings and appearance

The gear in the upper right opens **Settings**. Select Lagoon, Iris, Ember, Lime or Daylight to change the interface immediately. The launch indicator follows your theme. **Reduce motion** disables animated transitions, including the launch animation. **Start muted** affects direct playback in the Pulse player. Android users can also choose the built-in Android compatibility player.

**Viewing history** and **playback checks** are separate. Use **Clear history** to remove recent plays and video positions. Use **Clear playback checks** to forget success and failure information. The app stores preferences on this device.

## Check available channels

**Live TV** opens with Picks when Available only is off. These links played in a short [release check](../RELEASE.md#playback-check). You can also select Malaysia, IPTV-org or All before checking. Enter a channel name to narrow the batch.

- **Check channels** plays short, muted samples of up to eight direct public video links from the selection. It contacts each provider and can use mobile data. Tap **Stop check** to cancel. Repeat for the next group. Personal imports, music, radio and provider websites are excluded from batch checks.
- A successful batch turns on **Available only**. The player must receive video with dimensions and advancing playback time. Opening a playlist or loading a thumbnail is insufficient. Tapping a direct channel and watching in the Pulse player can also add it. Direct radio uses advancing audio time. The separate Android player and broadcaster pages cannot provide playback results.
- **Available only** filters Home and Live TV for 30 minutes from a successful check or playback. A tick marks a recent success on this device. Favourites remain in My list. If the list is empty, check more channels or use **Show all**. Turn the switch off to browse unchecked channels.
- **Hide failed streams** is on by default. It hides recent failures for 30 minutes. A timeout or blocked autoplay may be inconclusive. Try manual playback or clear playback checks if the network changes.
- **New** shows links added by the latest successful refresh relative to the preceding list. It starts empty. Select **Refresh**, then **New**. Disable Available only to see additions you have not played yet.

## Watch World TV

Open **Home → World TV → Browse** or **Live TV → IPTV-org**. You can start browsing without downloading or importing anything. The starter catalogue contains 8,349 distinct HTTPS stream URLs in 30 categories. An entry can belong to several categories.

1. Select **Categories** and choose a group such as Sports or Movies. **Countries** narrows the list further. Type inside either menu to find a label quickly. Country names come from the playlist channel ID. They describe the station and do not guarantee availability in that country.
2. Type a channel name to narrow the results. The sort button cycles through channel name, country and original order. Use **Show more** to display another 60 results.
3. Choose a green play symbol. Previous and Next follow the filtered list, including matches outside the visible page. Save a favourite with the heart, or minimise the player to browse while watching.
4. Tap **Refresh** for an updated copy of the [category playlist](https://iptv-org.github.io/iptv/index.category.m3u). Pulse can try the project's GitHub mirror when the main URL fails. A failed or incomplete download leaves the old list intact. Where storage is available, the latest successful refresh is cached on this device.

**Malaysia** combines local stations from World TV with local TV, broadcaster pages and radio in the starter list. For direct links from the supplied directory alone, choose **IPTV-org → Countries → Malaysia**. In the bundled snapshot those entries are Maah TV and Upin & Ipin Channel. Availability changes.

### Watching inside the APK

- **Play symbol** opens the Pulse player. If a direct stream cannot start, the app can try the Android video player within the same APK. You can also use the monitor button or change the default in your profile.
- **TV symbol** opens the broadcaster's own page inside the app. The top bar shows the site name. Use its player controls and choose **Back to Pulse TV** to close the page. In fullscreen, Android Back first exits fullscreen. Some broadcasters require sign-in or decline embedded playback. In the desktop browser edition, the globe opens a new tab.
- **IPTV-org** uses supported direct feeds only. The app omits plain HTTP, DASH, custom player directives, embedded credentials and unsupported query forms from the directory. A listed stream can still be offline or restricted.

## Find a channel

Select the search icon or press `/` on a keyboard. Enter a channel name such as `TV3`, a group such as `News` or a provider such as `RTMKlik`. With guide data loaded, you can also search for the current title. Select **Clear filters** to reset the search.

The home banner can be swiped or changed using its arrows. To save a channel, select its heart in the banner or in Live TV. Select the heart again to remove it. **My list → History** keeps up to 30 recent entries. Turn history off in the profile to stop adding entries. Clear existing history separately.

## Add your own channels

Open **Add source** from Live TV or select the list-plus icon.

| What you have | Choose | What to enter |
| --- | --- | --- |
| One live media address | Stream | A name, direct HTTPS URL and optional category |
| A playlist hosted online | Playlist → URL | An HTTPS link to the M3U file |
| A downloaded playlist | Playlist → File | The uncompressed M3U file |
| Copied playlist text | Playlist → Paste | The playlist text, including its media URLs |
| A programme schedule | TV guide → URL, File or Paste | Uncompressed XMLTV data |

**Stream** works with direct media URLs such as an HLS `.m3u8` manifest or an MP4 file. A normal webpage, YouTube watch page or provider login page is not a direct media URL. If you have an HLS manifest, enter the original URL under **Stream**.

### Example playlist

This example uses a reserved example domain. Replace the address with a playable HTTPS media URL from your provider. Save as `my-channels.m3u` in UTF-8 or paste the text directly.

```m3u
#EXTM3U
#EXTINF:-1 tvg-id="local.sport" group-title="Sports",My Sports
https://example.org/live/sport.m3u8
```

- `#EXTM3U` identifies the playlist. Each `#EXTINF` line describes the following URL.
- `tvg-id` matches the channel in the programme guide. `group-title` controls its category. The text after the comma is its display name.
- After import, go to **Live TV → Imported**. Remove channels under **My list → Imports**.
- Pulse skips duplicate URLs. Imports are saved snapshots. To replace a changed entry, remove the old entry and import its replacement. Removing a channel also removes its favourite and reminders.
- The combined personal import limit is 3,000. The built-in World TV catalogue is separate. Pasting the exact IPTV-org category URL under Playlist triggers a directory update. Selected and fetched files are limited to 12 MiB. Use smaller files if local storage fills up.
- The importer accepts HTTPS media and ignores custom player directives. It does not supply custom headers, access cookies, DRM keys or MPEG-DASH playback. URLs with embedded usernames and passwords are rejected.

## Programme guide and reminders

Open **TV guide** to load Malaysian listings when there is no usable cached guide. **Load MY guide** refreshes the third-party schedule. If the feed fails or a station has no data, the app shows that state. Availability of guide information and video playback are independent.

To supply your own guide, choose **XMLTV**. The example below links to the sample playlist by `local.sport`. Change the date to today or tomorrow, choose a future time, and save it as `guide.xml`. The format is year, month, day, hour, minute and second followed by a UTC offset. Malaysia uses `+0800`.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<tv>
  <channel id="local.sport">
    <display-name>My Sports</display-name>
  </channel>
  <programme channel="local.sport"
             start="20261224200000 +0800" stop="20261224210000 +0800">
    <title>Example match</title>
  </programme>
</tv>
```

The importer retains matching programmes still running or starting within the next seven days. Choose a schedule row and select the bell next to an upcoming show. **My list → Reminders** shows pending reminders. Alerts appear in the open app. There is no background notification service.

## Playback controls

| Control | Behaviour |
| --- | --- |
| Play or pause | Controls the selected stream. Live servers may restart at the live edge. |
| Previous or next | Moves through direct video or radio within the selected results. |
| Mini-player | Keeps playback visible while browsing inside Pulse. Select the title to expand. |
| Expand | Hides the surrounding controls. Use the corner button or Back to restore them. |
| Moon | Stops the current Pulse playback after 15, 30, 45 or 60 minutes. Switching streams resets the timer. |
| Monitor on Android | Tries Android video playback inside the APK. The mini-player and sleep timer belong to the Pulse player. |
| Arrow keys and Enter | Navigate and choose a control. Escape or Android Back closes the active view. |

The mini-player stays inside Pulse. Opening another app or leaving the browser tab can pause playback. Broadcaster pages and the Android compatibility player have their own controls.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| Android rejects the APK | Check the download size and SHA-256. Confirm Android 8 or later. An installed build signed with another key may conflict. Preserve playlists before uninstalling anything. |
| Black screen on startup | Check that Android System WebView is enabled and current. Restart Pulse and try the offline test. |
| Test clip works but a live stream fails | Try another direct stream. Try the Android player or the provider link when available. A URL may have expired or be restricted by region or provider. |
| A broadcaster page opens instead of Pulse playback | The TV or globe icon marks a provider page. Select **Live TV → IPTV-org** for direct streams. |
| Playlist URL fails but the site opens | A browser may block a cross-origin request. Download the M3U file from the provider and use File or Paste. |
| No programmes appear | Uncompress the guide, verify the date and UTC offset, and match the XMLTV channel ID to the M3U `tvg-id`. |
| Favourites disappear | Use the same browser profile, file location and edition. Disable Available only to see unchecked entries. Check local storage and avoid clearing app data. |

## Privacy and local data

The Android manifest declares the Internet permission. The file picker opens a document you select. No Pulse account is used. Playlists, full stream URLs, display name, history, favourites, reminders and cached schedules are stored locally. They are not encrypted by Pulse. Keep private playlist URLs out of screenshots, repository files and public issues.

Playing or checking media, opening a provider or requesting a schedule contacts the relevant service. Playback checks store a local identifier, outcome and timestamp. The hosted web app can cache its own interface. The service worker excludes live streams and provider pages. The APK and HTML file include hls.js. Manual refresh requests the IPTV-org playlist and may contact its GitHub mirror. Broadcaster pages use their own cookies and site storage. Check the domain in the viewer before entering information. Clearing storage or uninstalling removes local data. Keep your original playlist and guide files separately because there is no cloud backup.
