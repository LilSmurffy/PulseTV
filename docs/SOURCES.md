# Sources and credits

[Downloads](../README.md) · [Usage and privacy](USAGE.md)

The catalogue contains provider pages and direct public media URLs. The starter records are in [data.js](../assets/data.js) and the World TV snapshot is in [stations.js](../assets/stations.js). URLs can change. The player does not host, redistribute or record the programmes.

## World TV

[IPTV-org](https://github.com/iptv-org/iptv) maintains the [category M3U](https://iptv-org.github.io/iptv/index.category.m3u). The source for this build is the published `gh-pages/index.category.m3u` file, Git blob `c8c4410b6800ced634faf736e8f5679eb004d1c2`. [Directory processing](../assets/directory.js) selects compatible direct HTTPS HLS records, merges repeated URLs and retains category membership. The snapshot contains 8,349 links, 30 category labels and 180 region codes. Labels and addresses can change on refresh. The project supplies metadata and links. Video stays on the hosts.

## Providers and directories

- [RTMKlik](https://rtmklik.rtm.gov.my/) and [Tonton](https://browse.tonton.com.my/live) supply broadcaster pages. Other links point to [Astro Awani](https://www.astroawani.com/video-terkini), [Bernama](https://www.bernama.com/tv/), [Al Jazeera](https://www.aljazeera.com/video/live/), [NASA+](https://plus.nasa.gov/) and [FIFA+](https://www.plus.fifa.com/).
- Public directory references include [weareblahs/freeview](https://github.com/weareblahs/freeview/blob/main/mytv_broadcasting.m3u8), [iptv-org Malaysia](https://github.com/iptv-org/iptv/blob/master/streams/my.m3u), [iptv-org France](https://github.com/iptv-org/iptv/blob/master/streams/fr.m3u) and [DW English](https://namifm.com/station/dw-english-hd-de).
- The [MYTV XMLTV feed](https://weareblahs.github.io/epg/mytv.xml) is a third-party listing source. Pulse can also read a user-supplied XMLTV file.
- Both builds include [hls.js 1.6.13](https://github.com/video-dev/hls.js/releases/tag/v1.6.13) from the [cdnjs distribution](https://github.com/cdnjs/cdnjs/tree/master/ajax/libs/hls.js/1.6.13). See the [copyright notices](../assets/HLS-LICENSE.txt) and [Apache License 2.0](../assets/Apache-2.0.txt).

A public listing does not guarantee access or grant redistribution rights. Provider terms, subscriptions and geographic restrictions apply. The project has no affiliation with the broadcasters.

## Bundled assets

- [DM Sans licence](../assets/DM-Sans-LICENSE.txt)
- [Lucide licence](../assets/Lucide-LICENSE.txt)
- The app uses generated genre illustrations including the rhinoceros hornbill banner, custom channel labels and an original stereo test clip. Channel names and marks belong to their respective owners.

## Radio and entertainment

- [Radio Browser](https://api.radio-browser.info/) provides the community station metadata. This release has 1,042 selected HTTPS links plus the four existing RTM presets. Station tags are approximate. Pulse does not relay the broadcasts.
- The [Malaysia movies](https://itunes.apple.com/my/rss/topmovies/limit=100/json) and [US TV seasons](https://itunes.apple.com/us/rss/toptvseasons/limit=100/json) feeds supply Apple storefront listings. Artwork is requested from Apple's image hosts while browsing and can be disabled. Ownership stays with the respective rights holders. No films, episodes, trailers or songs are bundled.
- The four section illustrations were made for Pulse. The project uses original navigation and player code. Radio Garden, Spotify, Flix37 and Prism are design references. Pulse does not depend on their code, accounts or stream mirrors.
