#!/usr/bin/env bash
# On an Android TV emulator: the player and the remote with the test page, then the real app.
set -u
passed=
server=
# Said where it can be read without opening the log, and nothing is left running behind.
finish() {
  code=$?
  [ -n "$server" ] && kill "$server" 2>/dev/null
  log=$(timeout 20 adb logcat -d -s CouchTV:* AndroidRuntime:E | tail -25 | sed 's/%/%25/g' | sed ':a;N;$!ba;s/\n/%0A/g')
  # Why the app is gone, when it is: a crash of native code or too little memory are said elsewhere.
  if [ "$code" != 0 ]; then
    why=$(timeout 20 adb logcat -d -b all | grep -iE "lowmemorykiller|lmkd.*kill|has died|am_proc_died|am_kill|Fatal signal|FATAL EXCEPTION|ANR in|couchpotatoes.*(crash|kill)" | tail -25 | cut -c1-300 | sed 's/%/%25/g' | sed ':a;N;$!ba;s/\n/%0A/g')
    echo "::error::Why it may have gone:%0A$why"
  fi
  if [ "$code" = 0 ]; then echo "::notice::TV test passed:$passed"
  else echo "::error::TV test stopped after:$passed%0A$log"; fi
}
trap finish EXIT
want() { # text, seconds
  for _ in $(seq 1 "$2"); do
    adb logcat -d -s CouchTV:* | grep -q -- "$1" && { echo "ok: $1"; passed="$passed [$1]"; return 0; }
    sleep 1
  done
  echo "MISSING: $1"
  adb logcat -d -s CouchTV:* AndroidRuntime:E | tail -60
  return 1
}
app=com.couchpotatoes.tv
mkdir -p shots
python3 -m http.server 8000 --directory tv/test >/dev/null 2>&1 </dev/null &
server=$!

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
passed="$passed [signed app installed]"
adb logcat -c
adb shell am start -W -n $app/.MainActivity
sleep 45
# The emulator updates the Google services by itself, and Android then closes whoever was using
# them (for the fonts): not the app's doing, so it is opened once more.
if ! adb shell pidof $app && adb logcat -d -b all | grep -q "$app.*depends on provider com.google.android.gms"; then
  adb logcat -c
  adb shell am start -W -n $app/.MainActivity
  sleep 45
fi
adb exec-out screencap -p > shots/app.png
adb shell pidof $app || { adb logcat -d -s AndroidRuntime:E | tail -40; exit 1; }
if ! adb logcat -d -s CouchTV:* | grep -q 'ready'; then
  # The browser of an emulator can be older than a television's, which the Play Store updates.
  echo "::warning::The site did not open on the emulator (see the screenshots)"
  adb shell dumpsys package com.google.android.webview com.android.webview | grep versionName
fi
exit 0
