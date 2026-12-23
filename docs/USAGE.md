# Using Pulse TV

[Downloads](../README.md) · [Version notes](../RELEASE.md) · [Build guide](BUILD.md)

## Install and run

### Android phone

1. Download **PulseTV.apk** from the [downloads folder](../downloads).
2. Open the file in Downloads. If Android asks about installing from this source, check the file and publisher before continuing. You can remove the source permission after installation. Leave Play Protect enabled.
3. Launch **Pulse TV 1.1**. Choose the initials at the top right and select **Test the player**. Listen for alternating tones. The left and right labels should match your headphones.
4. Return to **Live TV** and select **IPTV-org**. The offline test checks local media. Live channels also need a network connection and a working source.

**Upgrading from 1.0** · Version 1.1 installs separately. The earlier public build used a one-time signing key. You can keep both apps installed. Your existing favourites, private imports and history stay with the old app. Keep your original playlist and guide files.

Root and bootloader changes are unnecessary. A custom ROM needs a working Android System WebView provider.

### Android TV

Transfer the APK with a USB drive or your usual file-transfer method. Choose it in the TV's file manager and follow the system prompts. Launch Pulse TV from the app list. Use the directional pad to move, OK to choose and Back to close the current view. The app needs a working Android System WebView. If there is no file picker, use a direct HTTPS link or paste the playlist text.

### Browser

Download **PulseTV.html** and open the saved file in a modern browser. Do not paste the file contents into a URL bar. The browser and Android versions keep their settings separately. A private window, moving the HTML file or clearing browser data may remove access to previous settings. Network media and provider pages need an internet connection.

## Watch World TV

Open **Home → World TV → Browse** or **Live TV → IPTV-org**. You can start browsing without downloading or importing anything. The starter catalogue contains 8,349 distinct HTTPS stream URLs in 30 categories. An entry can belong to several categories.

1. Select **Categories** and choose a group such as Sports or Movies. **Countries** narrows the list further. Type inside either menu to find a label quickly. Country names come from the playlist channel ID. They describe the station and do not guarantee availability in that country.
2. Type a channel name to narrow the results. The sort button cycles through channel name, country and original order. Use **Show more** to display another 60 results.
3. Choose a green play symbol. Previous and Next follow the filtered list, including matches outside the visible page. Save a favourite with the heart, or minimise the player to browse while watching.
4. Tap **Refresh** for an updated copy of the [category playlist](https://iptv-org.github.io/iptv/index.category.m3u). Pulse can try the project's GitHub mirror when the main URL fails. A failed or incomplete download leaves the old list intact. Where storage is available, the latest successful refresh is cached on this device.

**Malaysia** combines local stations from World TV with local TV, broadcaster pages and radio in the starter list. For direct links from the supplied directory alone, choose **IPTV-org → Countries → Malaysia**. In the bundled snapshot those entries are Maah TV and Upin & Ipin Channel. Availability changes.

### Watching inside the APK

- **Play symbol** opens the Pulse player. If a direct stream cannot start, the app can try the Android video player within the same APK. You can also use the monitor button or change the default in your profile.
- **TV symbol** opens the broadcaster's own page inside the app. The top bar shows the site name. Use its player controls and choose **Back to Pulse TV** to close the page. In fullscreen, Android Back first exits fullscreen. Some broadcasters require sign-in or decline embedded playback. In the desktop browser edition, a diagonal arrow opens a new tab.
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
| A broadcaster page opens instead of Pulse playback | The TV icon marks a provider page. Select **Live TV → IPTV-org** for direct streams. |
| Playlist URL fails but the site opens | A browser may block a cross-origin request. Download the M3U file from the provider and use File or Paste. |
| No programmes appear | Uncompress the guide, verify the date and UTC offset, and match the XMLTV channel ID to the M3U `tvg-id`. |
| Favourites disappear | Use the same browser profile, file location and edition. Check local storage and avoid clearing app data. |

## Privacy and local data

The Android manifest declares the Internet permission. The file picker opens a document you select. No Pulse account is used. Playlists, full stream URLs, display name, history, favourites, reminders and cached schedules are stored locally. They are not encrypted by Pulse. Keep private playlist URLs out of screenshots, repository files and public issues.

Playing media, opening a provider or requesting a schedule contacts the relevant service. The APK and HTML file include hls.js. Manual refresh requests the IPTV-org playlist and may contact its GitHub mirror. Broadcaster pages use their own cookies and site storage. Check the domain in the viewer before entering information. Clearing storage or uninstalling removes local data. Keep your original playlist and guide files separately because there is no cloud backup.
