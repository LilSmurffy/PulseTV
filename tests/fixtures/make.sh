#!/bin/sh
# Creates small synthetic media for the browser tests. Nothing here ships with the app.
set -e
out="${1:-build/fixtures}"; mkdir -p "$out/hls"
q="ffmpeg -y -loglevel error"
for i in 1 2 3; do $q -f lavfi -i "sine=frequency=$((220*i)):duration=$((14+i))" -metadata title="Test Song $i" -metadata artist="The Fixtures" -metadata album="Sine Waves" -metadata track=$i -b:a 64k "$out/song$i.mp3"; done
printf '[ti:Test Song 1]\n[00:01.00]First line of the song\n[00:03.00]Second line goes here\n[00:05.00]Marmalade skies above\n[00:08.00]Last words\n' > "$out/song1.lrc"
$q -f lavfi -i "testsrc2=size=640x360:rate=24:duration=60" -f lavfi -i "sine=frequency=330:duration=60" -c:v libvpx-vp9 -deadline realtime -cpu-used 8 -b:v 300k -g 48 -c:a libopus "$out/Test Film.webm"
printf '1\n00:00:01,000 --> 00:00:59,000\nCaption is showing\n' > "$out/Test Film.srt"
for c in a b; do s=testsrc; [ $c = b ] && s=smptebars; mkdir -p "$out/hls/$c"
$q -f lavfi -i "$s=size=320x180:rate=12:duration=24" -f lavfi -i "sine=frequency=440:duration=24" -c:v libvpx-vp9 -deadline realtime -cpu-used 8 -g 24 -c:a libopus -f hls -hls_time 2 -hls_playlist_type vod -hls_segment_type fmp4 -strict -2 -hls_segment_filename "$out/hls/$c/s%d.m4s" "$out/hls/$c/index.m3u8"; done
$q -f lavfi -i "sine=frequency=261.63:duration=12" -b:a 64k "$out/chart.mp3"
printf '#TITLE:Chart Song\n#ARTIST:The Fixtures\n#MP3:chart.mp3\n#BPM:60\n#GAP:1000\n: 0 8 0 La \n: 8 8 0 la \n- 16\n: 18 8 0 laa\nE\n' > "$out/chart.txt"
$q -f lavfi -i "color=c=0x2a6f97:size=300x450:rate=1:duration=1" -frames:v 1 "$out/poster.jpg"
