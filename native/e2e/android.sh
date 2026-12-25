#!/usr/bin/env bash
# 켜진 에뮬레이터에 시험판을 넣고 진짜 수업일지 화면으로 수업 두 개를 끝까지 돌린다: 화면을 끈 수업, 화면을 끈 사이에 앱까지 꺼진 수업.
#   쓰는 법: bash native/e2e/android.sh <결과 폴더> <화면을 꺼 둘 분>      (native/android/tools/emulator.sh 가 부른다)
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); and=$here/../android; out=$1; sec=$(python3 -c "print(int(float('${2:-4}') * 60))"); code=0
adb root >/dev/null 2>&1; sleep 3; adb wait-for-device
adb shell "settings put global hide_error_dialogs 1; svc power stayon false; settings put system screen_off_timeout 1800000; locksettings set-disabled false" >/dev/null
adb install -r -t "$and/app/build/outputs/apk/debug/app-debug.apk" | tail -1
# 마이크로 들어가는 소리: 14 까지는 에뮬레이터 마이크에 넣어 준다. 그 뒤 판의 에뮬레이터는 1초쯤 뒤부터 받지 않아, 시험판에 든 시험용 소리를 쓴다
if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" -le 34 ]; then export E2E_MIC="python3 $here/sound.py 8554"; else export E2E_MICID=n:test; fi
node "$here/run.js" android "$sec" "$out/a" || code=1
adb logcat -d -b crash | tail -20
node "$here/run.js" android 60 "$out/b" close || code=1
adb logcat -d -b crash | tail -20
for d in a b; do for f in "$out/$d"/*.png; do [ -f "$f" ] && ffmpeg -loglevel error -y -i "$f" -vf scale=540:-2 -q:v 4 "$out/$d-$(basename "${f%.png}").jpg"; done; done
exit $code
