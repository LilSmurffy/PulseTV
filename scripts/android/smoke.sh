#!/usr/bin/env bash
# Runs on an Android emulator. Usage: smoke.sh <apk> <output dir> [older apk to update from]
set -euo pipefail
apk="$1"; out="$2"; old="${3:-}"; app=my.pulse.tv; mkdir -p "$out"
trap 'c=$?; if [ $c -ne 0 ]; then echo "--- device log"; adb logcat -d -b events | grep "my.pulse" | tail -40 | cut -c1-220; adb logcat -d | grep -E "my\.pulse|E AndroidRuntime|F DEBUG|F libc|I chromium|PulseTV" | grep -v MediaFocus | tail -50 | cut -c1-260; fi' EXIT
shot() { adb shell screencap -p /sdcard/s.png && adb pull -q /sdcard/s.png "$out/$1.png" >/dev/null || echo "no picture: $1"; }
ui() { for _ in 1 2 3 4 5 6; do adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb exec-out cat /sdcard/ui.xml && return; sleep 2; done; }
tap() { # tap the button called $1
  local xy; for _ in $(seq 1 12); do
    xy=$(ui | python3 -I -c '
import re,sys
best=None
for m in re.finditer(r"<node [^>]*>", sys.stdin.read()):
    n=m.group(0); g=lambda k: re.search(" "+k+r"=\"([^\"]*)\"",n).group(1)
    b=list(map(int,re.findall(r"\d+",g("bounds"))))
    if "Button" not in g("class") or b[2]-b[0]<20 or b[3]-b[1]<20: continue
    exact=sys.argv[1] in (g("text"),g("content-desc")); part=sys.argv[1] in g("text")+"|"+g("content-desc")
    if exact or (part and not best): best=b
    if exact: break
if best: print((best[0]+best[2])//2,(best[1]+best[3])//2)' "$1")
    [ -n "$xy" ] && { adb shell input tap $xy; echo "tapped $1"; return 0; }; sleep 2; done
  echo "FAILED to find: $1"; ui > "$out/missing.xml"; shot missing; return 1; }
wait_ready() { for _ in $(seq 1 60); do adb logcat -d -s PulseTV:I | grep -q "page ready" && return 0; sleep 2; done; shot not-ready; adb logcat -d | grep -iE "chromium|AndroidRuntime" | tail -40; return 1; }
adb logcat -c
adb shell settings put secure immersive_mode_confirmations confirmed   # skip Android's one-time full-screen tip
if [ -n "$old" ]; then adb install "$old"; adb shell am start -W -n $app/my.pulse.live.Home; sleep 15; shot before-update; adb shell am force-stop $app; fi
adb install -r "$apk"; echo "ok installed"
adb shell dumpsys package $app | grep -E "versionName|versionCode" | head -2
adb shell pm grant $app android.permission.RECORD_AUDIO
adb shell am start -W -n $app/my.pulse.live.Home; wait_ready; echo "ok page ready"; sleep 3; shot home
tap Karaoke; sleep 2; tap "Try a song"; sleep 9; shot stage
adb shell appops get $app RECORD_AUDIO | tee "$out/mic.txt"; grep -q running "$out/mic.txt" && echo "ok microphone is on during the song"
adb shell input keyevent BACK; sleep 3; shot after-back
adb shell appops get $app RECORD_AUDIO > "$out/mic.txt"; if grep -q running "$out/mic.txt"; then echo "FAILED microphone still open"; exit 1; fi; echo "ok microphone closed with the stage"
page=$(ui); case "$page" in *"Sing Twinkle"*) echo "ok Back returned to the song list";; *) echo "FAILED Back"; exit 1;; esac

pid=$(adb shell pidof $app)
for n in 1 2 3; do tap "Sing Twinkle, Twinkle, Little Star"; sleep 7; [ "$(adb shell pidof $app)" = "$pid" ] || { shot restart; echo "FAILED the app restarted in round $n"; exit 1; }; adb shell input keyevent BACK; sleep 5; done
shot settled; adb shell dumpsys window | grep -q "mCurrentFocus.*$app" && echo "ok three more songs, same process, still in front" || { echo "FAILED not in front"; exit 1; }

# Radio needs the internet and a working station, so this part reports without failing the build.
( tap Music; sleep 1; tap Radio; sleep 1; tap "Turn on radio"; sleep 2; tap "Play Nasional FM"; sleep 12; shot radio
  adb shell dumpsys media_session | grep -A14 "PulseTV" | grep -E "state=PlaybackState|description=" | head -2
  adb shell dumpsys activity services $app | grep -E "isForeground|foregroundId" | head -2
  adb shell input keyevent HOME; sleep 8
  adb shell dumpsys audio | grep -E "AudioPlaybackConfiguration.*state:started" | head -3
  adb shell dumpsys media_session | grep -A14 "PulseTV" | grep -oE "state=[A-Z_]+\([0-9]\)|state=PlaybackState \{state=[^,]*, position=[0-9]*" | head -1
  adb shell input keyevent KEYCODE_MEDIA_PAUSE; sleep 2; echo "after a headset pause button:"; adb shell dumpsys media_session | grep -A14 "PulseTV" | grep -oE "PlaybackState \{state=[^,]*" | head -1 ) || echo "radio check did not finish"
adb shell am start -W -n $app/my.pulse.live.Home >/dev/null; sleep 2
adb shell pidof $app >/dev/null && echo "ok still running"
if adb logcat -d -s AndroidRuntime:E | grep -q "$app"; then adb logcat -d -s AndroidRuntime:E | tail -40; exit 1; fi
echo "SMOKE PASSED"
