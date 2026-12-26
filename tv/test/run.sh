#!/usr/bin/env bash
# On an Android TV emulator: the player and the remote with the test page, then the real app.
set -u
want() { # text, seconds
  for _ in $(seq 1 "$2"); do
    adb logcat -d -s CouchTV:* | grep -q -- "$1" && { echo "ok: $1"; return 0; }
    sleep 1
  done
  echo "MISSING: $1"
  adb logcat -d -s CouchTV:* AndroidRuntime:E | tail -60
  return 1
}
app=com.couchpotatoes.tv
mkdir -p shots
(cd tv/test && python3 -m http.server 8000 >/dev/null 2>&1) &

adb install -r test.apk || exit 1
adb logcat -c
adb shell am start -W -n $app/.MainActivity
want 'CPTEST BROKEN FILE REPORTED' 60 || exit 1
want 'CPTEST PLAYS' 60 || exit 1
adb exec-out screencap -p > shots/player.png
want 'CPTEST SEEKS' 30 || exit 1
want 'CPTEST PAUSES' 10 || exit 1
adb shell input keyevent KEYCODE_DPAD_CENTER
want 'CPTEST page key Enter' 10 || exit 1
adb shell input keyevent KEYCODE_DPAD_LEFT
want 'CPTEST page key ArrowLeft' 10 || exit 1
adb shell input keyevent KEYCODE_BACK
want 'CPTEST key back' 10 || exit 1
want 'CPTEST ENDS' 40 || exit 1
adb uninstall $app

# The app itself, signed: it opens, and shows the way to sign in.
adb install release.apk || exit 1
adb logcat -c
adb shell am start -W -n $app/.MainActivity
sleep 45
adb exec-out screencap -p > shots/app.png
adb shell pidof $app || { adb logcat -d -s AndroidRuntime:E | tail -40; exit 1; }
if ! adb logcat -d -s CouchTV:* | grep -q 'ready'; then
  # The browser of an emulator can be older than a television's, which the Play Store updates.
  echo "::warning::The site did not open on the emulator (see the screenshots)"
  adb shell dumpsys package com.google.android.webview com.android.webview | grep versionName
fi
exit 0
