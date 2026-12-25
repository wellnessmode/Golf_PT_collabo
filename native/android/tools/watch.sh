#!/usr/bin/env bash
# GitHub 컴퓨터에서 워치 에뮬레이터를 켜고 watch.py 를 돌린다.
#   쓰는 법: bash tools/watch.sh <워치 API> <워치 그림 이름> <워치 모양> [폰 API | wear]
#     watch.sh 36 android-wear-signed wearos_large_round        워치 하나
#     watch.sh 34 android-wear wearos_large_round 36            폰도 함께 켜서, 폰 앱이 보내려는 말을 워치에 옮겨 넣는다
#     watch.sh 34 android-wear wearos_large_round wear          워치를 하나 더 켜서 폰 노릇을 시키고, 둘을 진짜로 잇는다(README)
set -uo pipefail
api=$1; kind=$2; shape=$3; phone=${4:-}
here=$(cd "$(dirname "$0")" && pwd); out=$RUNNER_TEMP/out; mkdir -p "$out"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
export ANDROID_USER_HOME="$HOME/.android" ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
arch=x86_64; [ "$api" -lt 33 ] && arch=x86
wimg="system-images;android-$api;$kind;$arch"; pimg="system-images;android-$phone;google_apis;x86_64"; pdev=pixel_6
[ "$phone" = wear ] && { pimg=$wimg; pdev=$shape; }

echo "::group::준비"
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm
( n=0; until ls "$ANDROID_HOME/${wimg//;//}/system.img" "$ANDROID_HOME/emulator/emulator" >/dev/null 2>&1 || [ $n = 3 ]; do n=$((n+1)); yes 2>/dev/null | sdkmanager --install "emulator" "$wimg" ${phone:+"$pimg"} >/tmp/sdk.log 2>&1; done; ls "$ANDROID_HOME/${wimg//;//}/system.img" || tr '\r' '\n' </tmp/sdk.log | tail -20 ) &
( for n in 1 2 3; do command -v ffmpeg >/dev/null && break; sudo timeout 60 apt-get update -q >/dev/null 2>&1; sudo timeout 150 apt-get install -y -q --no-install-recommends ffmpeg >/tmp/apt.log 2>&1 || tail -5 /tmp/apt.log; done ) &
wait
avdmanager list device -c 2>/dev/null | grep -i wear | tr '\n' ' '; echo
echo no | avdmanager create avd -n w -k "$wimg" -d "$shape" --force >/tmp/avd.log 2>&1 || cat /tmp/avd.log
[ -n "$phone" ] && { echo no | avdmanager create avd -n p -k "$pimg" -d "$pdev" --force >/tmp/avd.log 2>&1 || cat /tmp/avd.log; }
grep -E "lcd|round|skin|ramSize" "$ANDROID_AVD_HOME/w.avd/config.ini"
opts="-no-window -gpu swiftshader_indirect -no-snapshot -no-boot-anim -no-audio"
declare -A pid
go() { nohup emulator -avd $1 -port $2 $opts -memory $3 -cores 2 ${4:-} >/tmp/$1.log 2>&1 & pid[$2]=$!; }
up() { [ "$(timeout 10 adb -s emulator-$1 shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; }
# adb 를 먼저 켜 열쇠를 만들어 둔다. 에뮬레이터는 켜질 때 그 열쇠를 읽어 간다. 둘이 같은 때에 만들면 서로 다른 열쇠를 갖게 되어,
# 사람에게 파는 것과 같은 워치 그림(android-wear-signed)이 adb 를 끝까지 받아 주지 않는다(unauthorized)
adb start-server 2>&1 | tail -n 1; ls "$ANDROID_USER_HOME"/adbkey*
[ -n "$phone" ] && go p 5554 3072
go w 5556 1536
echo "::endgroup::"
# 보통 1분 안에 켜지는데, 켜지다 멎는 일이 가끔 있다. 3분을 기다려도 켜지지 않으면 끄고 처음부터 다시 켠다(두 번까지)
for d in "w 5556 1536" ${phone:+"p 5554 3072"}; do
  read -r n p m <<<"$d"
  for k in 1 2 3; do
    s=$(date +%s)
    until up $p || ! kill -0 ${pid[$p]} 2>/dev/null || [ $(( $(date +%s) - s )) -gt 180 ]; do sleep 2; done
    up $p && { echo "부팅 $p $(( $(date +%s) - s ))초"; continue 2; }
    echo "켜지지 않음 $p ($k번째)"; adb devices; tail -n 12 /tmp/$n.log | cut -c1-200
    [ $k = 3 ] || { kill -9 ${pid[$p]} 2>/dev/null; adb kill-server; sleep 4; adb start-server; rm -f "$ANDROID_AVD_HOME/$n.avd"/*.lock; go $n $p $m -wipe-data; }
  done
  exit 1
done
sleep 8
python3 "$here/watch.py" --out "$out" $([ "$phone" = wear ] && echo --pair || echo "${phone:+--phone}"); code=$?
for f in "$out"/*.jpg; do [ -f "$f" ] && bash "$here/../../tools/logfile.sh" "$f" "w$api${phone:+-$phone}-$(basename "$f")"; done
for d in 5554 5556; do adb -s emulator-$d emu kill >/dev/null 2>&1; done
sleep 2; kill "${pid[@]}" 2>/dev/null
exit $code
