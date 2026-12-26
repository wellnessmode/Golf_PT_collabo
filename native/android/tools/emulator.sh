#!/usr/bin/env bash
# GitHub 컴퓨터에서 에뮬레이터를 켜고 emu.py 를 돌린다.
#   쓰는 법: bash tools/emulator.sh <API> <묶음> [분] [토막,토막]      묶음이 app 이면 진짜 수업일지 화면으로 수업을 끝까지 돌린다(native/e2e)
set -uo pipefail
api=$1; what=$2; min=${3:-5.4}; only=${4:-}
here=$(cd "$(dirname "$0")" && pwd); out=$RUNNER_TEMP/out; mkdir -p "$out"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
# 가상 폰을 만드는 도구와 켜는 도구가 같은 곳을 보게 한다(그냥 두면 서로 다른 곳을 본다)
export ANDROID_USER_HOME="$HOME/.android" ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
img="system-images;android-$api;google_apis;x86_64"

echo "::group::준비"
# KVM(빠른 가상 기계)을 쓸 수 있게
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm
( yes 2>/dev/null | sdkmanager --install "emulator" "$img" >/tmp/sdk.log 2>&1; ls "$ANDROID_HOME/${img//;//}/system.img" || tr '\r' '\n' </tmp/sdk.log | tail -20 ) &
# 꾸러미 서버가 답하지 않아 끝없이 기다리던 일이 있어, 멈추면 끊고 다시 한다
( for n in 1 2 3; do command -v ffmpeg >/dev/null && break; sudo timeout 60 apt-get update -q >/dev/null 2>&1; sudo timeout 150 apt-get install -y -q --no-install-recommends ffmpeg >/tmp/apt.log 2>&1 || tail -5 /tmp/apt.log; done ) &
# 에뮬레이터 마이크에 소리를 넣는 데 쓴다(mic.py). 없어도 시험은 돈다
case $what in keep|old|app|page) timeout 120 pip install --break-system-packages -q grpcio grpcio-tools >/tmp/pip.log 2>&1 || tail -5 /tmp/pip.log;; esac &
wait
emulator -version 2>/dev/null | head -1; ls -la /dev/kvm; free -g | sed -n 2p; nproc
echo no | avdmanager create avd -n t -k "$img" -d pixel_6 --force >/tmp/avd.log 2>&1 || cat /tmp/avd.log
sed -i 's/^hw.audioInput.*/hw.audioInput=yes/' "$ANDROID_AVD_HOME/t.avd/config.ini"; grep -E "audio|camera|ramSize" "$ANDROID_AVD_HOME/t.avd/config.ini"
go() { nohup emulator -avd t -no-window -gpu swiftshader_indirect -no-snapshot -no-boot-anim -allow-host-audio -grpc 8554 -camera-back emulated -camera-front emulated -memory 3072 -cores 3 ${1:-} >/tmp/emulator.log 2>&1 & epid=$!; }
up() { [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; }
go
echo "::endgroup::"
# 보통 1분 안에 켜지는데, 켜지다 멎는 일이 가끔 있다. 3분을 기다려도 켜지지 않으면 끄고 처음부터 다시 켠다(두 번까지)
for k in 1 2 3; do
  s=$(date +%s)
  until up || ! kill -0 $epid 2>/dev/null || [ $(( $(date +%s) - s )) -gt 180 ]; do sleep 2; done
  up && break
  echo "켜지지 않음($k번째)"; tail -n 30 /tmp/emulator.log
  [ $k = 3 ] && exit 1
  kill -9 $epid 2>/dev/null; sleep 4; rm -f "$ANDROID_AVD_HOME"/t.avd/*.lock; go -wipe-data
done
echo "부팅 $(( $(date +%s) - s ))초"; grep -i -E "audio|error" /tmp/emulator.log | head -8
sleep 8; adb shell input keyevent 82

if [ "$what" = app ]; then
  # 옛 웹뷰(115 이하)는 갓 켠 에뮬레이터에서 Play 서비스가 다시 켜질 때 함께 꺼진다. 까닭은 emu.py 의 prepare 에 적었다
  adb root >/dev/null 2>&1; sleep 3; adb wait-for-device; v=$(adb shell dumpsys webviewupdate | sed -n 's/.*Current WebView package.*(\([a-z.]*\), \([0-9]*\).*/\2/p' | head -1)
  [ "${v:-999}" -ge 100 ] && [ "${v:-999}" -lt 116 ] && adb shell pm disable com.google.android.gms/.fonts.provider.FontsProvider
  # 갓 켠 에뮬레이터는 처음 하는 일이 밀려 무엇이든 몇 초씩 걸리고, 1분 남짓 Play 서비스가 스스로 꺼졌다 켜진다. 조용해진 뒤에 시작한다(길어야 2분)
  n=0; g=; until [ $n = 24 ]; do n=$((n+1)); l=$(adb shell cat /proc/loadavg | cut -d. -f1); was=$g; g=$(adb shell pidof com.google.android.gms.persistent | tr -d '\r'); [ "${l:-9}" -lt 4 ] && [ -n "$g" ] && [ "$g" = "$was" ] && break; sleep 5; done; echo "조용해지기까지 $((n * 5))초(일 ${l:-?}개)"
  # 갓 켠 에뮬레이터는 마이크를 처음 여는 데 2초까지 걸리고, 아예 열지 못하는 때도 있다. 시험용 앱으로 소리가 올 때까지 열었다 닫아 둔다(세 번까지)
  adb install -r -t "$here/../rival/build/outputs/apk/debug/rival-debug.apk" | tail -n 1; r=kr.nationalgym.pt.rival; adb shell pm grant $r android.permission.RECORD_AUDIO
  for k in 1 2 3; do adb shell "am start -W -n $r/.RivalActivity --es src mic >/dev/null; sleep 5; am force-stop $r; sleep 1"; l=$(adb logcat -d -s rival:I | grep -o "mic peak=.*" | tail -n 1 | tr -d '\r'); echo "마이크 데우기 $k번째: ${l:-소리 없음}"; [ -n "$l" ] && break; done; adb shell pm uninstall $r
  bash "$here/../../e2e/android.sh" "$out" "$min"; code=$?
  echo "==== 앱 기록 ===="; adb logcat -d -s ngpt:* | grep -v wrist | cut -c1-260 | tail -n 60
  echo "==== 앱의 프로세스가 꺼진 까닭(시험이 끈 것도 들어 있다) ===="; adb shell dumpsys activity exit-info kr.nationalgym.pt.trial | grep -E "timestamp=|process=|reason=|description=" | tr -s ' ' | cut -c1-240 | head -n 60
  adb logcat -d -b system,events | grep -E "Killing|has died|am_kill|am_proc_died|am_crash|orce stopping" | grep -E "nationalgym|android\.gms|webview" | cut -c1-220 | tail -n 40
else python3 "$here/emu.py" "$what" --min "$min" --out "$out" ${only:+--only "$only"}; code=$?; fi
for f in "$out"/*.jpg; do [ -f "$f" ] && bash "$here/../../tools/logfile.sh" "$f" "$api-$what-$(basename "$f")"; done
adb emu kill >/dev/null 2>&1; sleep 2; kill $epid 2>/dev/null
exit $code
