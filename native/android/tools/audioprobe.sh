#!/usr/bin/env bash
# (임시) 에뮬레이터 마이크에 진짜 소리를 넣는 길을 찾는다
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
export ANDROID_USER_HOME="$HOME/.android" ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
img="system-images;android-34;google_apis;x86_64"
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm
( yes 2>/dev/null | sdkmanager --install "emulator" "$img" >/tmp/sdk.log 2>&1 ) &
( sudo apt-get update -q >/dev/null 2>&1; sudo apt-get install -y -q --no-install-recommends pulseaudio pulseaudio-utils libasound2-plugins alsa-utils strace ffmpeg >/tmp/apt.log 2>&1 || tail -5 /tmp/apt.log ) &
( pip install --break-system-packages -q grpcio grpcio-tools >/tmp/pip.log 2>&1 || tail -5 /tmp/pip.log ) &
wait
echo "XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-없음} UID=$UID"
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/tmp/run-$UID}; mkdir -p "$XDG_RUNTIME_DIR"
pulseaudio --start --exit-idle-time=-1 --log-target=file:/tmp/pulse.log; sleep 1
pactl load-module module-null-sink sink_name=gym rate=48000 channels=2; pactl load-module module-null-sink sink_name=speaker; pactl set-default-source gym.monitor; pactl set-default-sink speaker
ls -la "$XDG_RUNTIME_DIR/pulse"; pactl info | head -12; ldconfig -p | grep -E "libpulse|libasound"
q=$ANDROID_HOME/emulator/qemu/linux-x86_64/qemu-system-x86_64-headless; ls -la "$q"; find "$ANDROID_HOME/emulator" -iname '*pulse*' -o -iname '*asound*' | head; strings -n 5 "$q" | grep -i -E "libpulse|libasound|QEMU_PA|QEMU_AUDIO|pulse/pid|pa_threaded|snd_pcm_open" | sort -u | head -30
emulator -help-audio 2>&1 | head -20; ls "$ANDROID_HOME/emulator/lib" | grep -i proto; grep -n -B2 -A26 "rpc injectAudio" "$ANDROID_HOME/emulator/lib/emulator_controller.proto" | head -60
echo no | avdmanager create avd -n t -k "$img" -d pixel_6 --force >/tmp/avd.log 2>&1 || cat /tmp/avd.log
sed -i 's/^hw.audioInput.*/hw.audioInput=yes/' "$ANDROID_AVD_HOME/t.avd/config.ini"
A="-avd t -no-window -gpu swiftshader_indirect -no-snapshot -no-boot-anim -allow-host-audio -memory 3072 -cores 3"
try() {   # 이름, 초, 앞에 붙일 것, 뒤에 붙일 것
  echo "== $1"; eval "$3 timeout -s INT $2 emulator $A $4 >/tmp/e.log 2>&1"; grep -i -E "audio|pulse|alsa" /tmp/e.log | grep -v -i "warning: allowing" | cut -c1-200 | head -6; adb emu kill >/dev/null 2>&1; sleep 4
}
try "그대로(추적)" 25 "strace -f -tt -s 160 -e trace=openat,access,connect,stat,newfstatat,socket -o /tmp/st.txt" ""
grep -i -E "pulse|asound|alsa" /tmp/st.txt | cut -c1-230 | head -40
try "QEMU_PA_SERVER" 20 "QEMU_AUDIO_DRV=pa QEMU_PA_SERVER=unix:$XDG_RUNTIME_DIR/pulse/native PULSE_SERVER=unix:$XDG_RUNTIME_DIR/pulse/native" ""
try "-audio pa" 20 "" "-audio pa"
printf 'pcm.!default { type pulse }\nctl.!default { type pulse }\n' > "$HOME/.asoundrc"
try "-audio alsa" 20 "" "-audio alsa"
try "-audio sdl" 20 "" "-audio sdl"

echo "== 소리 넣는 길(grpc)"
python3 - <<'PY'
import math, struct, wave
w = wave.open('/tmp/click.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
one = [int(16000 * math.sin(2 * math.pi * 1000 * i / 16000)) if i < 320 else int(200 * math.sin(2 * math.pi * 220 * i / 16000)) for i in range(16000)]
b = struct.pack('<16000h', *one); [w.writeframesraw(b) for _ in range(60)]; w.close()
PY
nohup emulator $A -grpc 8554 >/tmp/emulator.log 2>&1 &
epid=$!; s=$(date +%s)
while [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != 1 ]; do kill -0 $epid 2>/dev/null || { tail -20 /tmp/emulator.log; exit 0; }; [ $(( $(date +%s) - s )) -gt 300 ] && exit 0; sleep 2; done
grep -i -E "audio|grpc" /tmp/emulator.log | head; sleep 8; adb shell input keyevent 82
adb install -r -t "$here/../rival/build/outputs/apk/debug/rival-debug.apk"; adb shell pm grant kr.nationalgym.pt.rival android.permission.RECORD_AUDIO
python3 "$here/mic.py" /tmp/click.wav 8554 >/tmp/mic.log 2>&1 & mp=$!
sleep 3; adb logcat -c; adb shell am start -n kr.nationalgym.pt.rival/.RivalActivity --es src mic; sleep 20; adb logcat -d -s rival:I | tail -22; cat /tmp/mic.log; kill -0 $mp && echo "넣는 중"
kill $mp; sleep 3; adb logcat -d -s rival:I | tail -2; adb emu kill; sleep 2; kill $epid 2>/dev/null
exit 0
