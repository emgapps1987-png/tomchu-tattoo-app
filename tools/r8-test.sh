#!/bin/bash
# מתקין את שתי הגרסאות (עם ובלי דחיסה) ומפעיל בהן את אותן פעולות
P=com.tomchutattoo.app
set -x; exec > >(tee out/device-run.log) 2>&1
adb() { timeout 60 /usr/bin/env adb "$@"; }
adb shell "echo 'webview $1' > /data/local/tmp/webview-command-line"
adb shell settings put global hidden_api_policy 1
for v in base r8; do
  adb wait-for-device
  adb uninstall $P >/dev/null 2>&1
  adb install out/$v.apk | tail -1
  adb shell pm grant $P android.permission.POST_NOTIFICATIONS
  adb logcat -c
  adb shell am start -W -n $P/.MainActivity | tee out/$v-start.txt
  sleep 25
  adb exec-out screencap -p > out/$v-1.png
  PID=$(adb shell pidof $P | tr -d '\r')
  adb forward --remove-all; adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
  timeout 150 node tools/r8-test.mjs > out/$v-plugins.txt 2>&1
  sleep 4; adb exec-out screencap -p > out/$v-2.png
  adb shell input keyevent HOME; sleep 2
  adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 4
  adb exec-out screencap -p > out/$v-3.png
  sleep 25; adb shell dumpsys notification --noredact | grep -E "NotificationRecord.*$P|android.title|android.text" | head -20 > out/$v-notif.txt
  echo "pid before=$PID after=$(adb shell pidof $P)" >> out/$v-plugins.txt
  adb logcat -d > out/$v-logcat.txt
  adb logcat -d -b crash > out/$v-crash.txt
done
exit 0
