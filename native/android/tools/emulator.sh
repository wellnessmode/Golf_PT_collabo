#!/usr/bin/env bash
# GitHub 컴퓨터에서 에뮬레이터를 켜고 emu.py 를 돌린다.
#   쓰는 법: bash tools/emulator.sh <API> <묶음> [분]
set -uo pipefail
api=$1; what=$2; min=${3:-5.4}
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
( sudo apt-get update -q >/dev/null 2>&1; sudo apt-get install -y -q --no-install-recommends pulseaudio pulseaudio-utils ffmpeg >/tmp/apt.log 2>&1 || tail -5 /tmp/apt.log ) &
wait
emulator -version 2>/dev/null | head -1; ls -la /dev/kvm; free -g | sed -n 2p; nproc

# 가짜 마이크: 1초마다 '딱' 소리를 들려준다. 에뮬레이터 마이크로 이 소리가 들어가면 마이크 길까지 진짜로 시험하는 셈이다.
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/tmp/run-$UID}; mkdir -p "$XDG_RUNTIME_DIR"
pulseaudio --start --exit-idle-time=-1 --log-target=file:/tmp/pulse.log; sleep 1
pactl load-module module-null-sink sink_name=gym rate=48000 channels=2 >/dev/null && pactl load-module module-null-sink sink_name=speaker rate=48000 channels=2 >/dev/null
pactl set-default-source gym.monitor; pactl set-default-sink speaker; pactl info | grep Default
python3 - "$min" <<'PY'
import math, struct, sys, wave
sec = int(float(sys.argv[1]) * 60) + 900; w = wave.open('/tmp/click.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
one = [int(16000 * math.sin(2 * math.pi * 1000 * i / 16000)) if i < 320 else int(200 * math.sin(2 * math.pi * 220 * i / 16000)) for i in range(16000)]
b = struct.pack('<16000h', *one); [w.writeframesraw(b) for _ in range(sec)]; w.close()
PY
(paplay --device=gym /tmp/click.wav; echo "딱 소리 끝") & 
echo no | avdmanager create avd -n t -k "$img" -d pixel_6 --force >/tmp/avd.log 2>&1 || cat /tmp/avd.log
sed -i 's/^hw.audioInput.*/hw.audioInput=yes/' "$ANDROID_AVD_HOME/t.avd/config.ini"; grep -E "audio|camera|ramSize" "$ANDROID_AVD_HOME/t.avd/config.ini"
nohup emulator -avd t -no-window -gpu swiftshader_indirect -no-snapshot -no-boot-anim -allow-host-audio -camera-back emulated -camera-front emulated -memory 3072 -cores 3 >/tmp/emulator.log 2>&1 &
epid=$!
echo "::endgroup::"
s=$(date +%s)
while [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != 1 ]; do
  kill -0 $epid 2>/dev/null || { echo "에뮬레이터가 꺼짐"; tail -40 /tmp/emulator.log; exit 1; }
  [ $(( $(date +%s) - s )) -gt 420 ] && { echo "부팅이 끝나지 않음"; tail -40 /tmp/emulator.log; exit 1; }
  sleep 2
done
echo "부팅 $(( $(date +%s) - s ))초"; grep -i -E "audio|warn|error" /tmp/emulator.log | head -12
sleep 8; adb shell input keyevent 82; pactl list source-outputs short | head -3

python3 "$here/emu.py" "$what" --min "$min" --out "$out"; code=$?
pactl list source-outputs short | head -3
for f in "$out"/*.jpg; do [ -f "$f" ] && bash "$here/../../tools/logfile.sh" "$f" "$api-$what-$(basename "$f")"; done
adb emu kill >/dev/null 2>&1; sleep 2; kill $epid 2>/dev/null
exit $code
