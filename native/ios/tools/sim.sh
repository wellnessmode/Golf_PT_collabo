#!/usr/bin/env bash
# 시뮬레이터 하나를 만들어 켜고(한국어), 시험 앱을 넣고, 시험 서버를 띄운다. GitHub Actions 의 맥에서만 쓴다.
#   쓰는 법: bash native/ios/tools/sim.sh <Build/Products 폴더> <결과 폴더> [기기 이름]     → 환경 변수 UDID 를 $GITHUB_ENV 에 적는다
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"; prod="$1"; out="$2"; model="${3:-iPhone 17 Pro}"
mkdir -p "$out"
runtime="$(xcrun simctl list runtimes -j | python3 -c "import json,sys; r=[x for x in json.load(sys.stdin)['runtimes'] if x['isAvailable'] and x['identifier'].split('.')[-1].startswith('iOS')]; print(sorted(r,key=lambda x:[int(v) for v in x['version'].split('.')])[-1]['identifier'])")"
UDID="$(xcrun simctl create NG "$model" "$runtime")"
echo "기기 $model · $runtime · $UDID"
# 처음 켜기 전에 말을 한국어로 정한다
pref="$HOME/Library/Developer/CoreSimulator/Devices/$UDID/data/Library/Preferences"
mkdir -p "$pref"
python3 - "$pref/.GlobalPreferences.plist" <<'P'
import plistlib, sys
plistlib.dump({'AppleLanguages': ['ko-KR', 'en-US'], 'AppleLocale': 'ko_KR', 'AppleKeyboards': ['ko_KR@sw=Korean;hw=Automatic', 'en_US@sw=QWERTY;hw=Automatic']}, open(sys.argv[1], 'wb'))
P
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b | tail -3
xcrun simctl status_bar "$UDID" override --time "14:23" --batteryState discharging --batteryLevel 80 --wifiBars 3 --cellularBars 4 || true
# 막 켠 시뮬레이터는 설치를 거절할 때가 있어 몇 번 더 해 본다
put() { for i in 1 2 3 4 5 6; do xcrun simctl install "$UDID" "$1" && return 0; echo "설치 다시 $i"; sleep 15; done; return 1; }
put "$prod/Debug-iphonesimulator/PTLog.app"
put "$prod/Debug-iphonesimulator/PTNoise.app"
xcrun simctl privacy "$UDID" grant microphone kr.nationalgym.pt
xcrun simctl privacy "$UDID" grant microphone kr.nationalgym.pt.noise
xcrun simctl privacy "$UDID" grant camera kr.nationalgym.pt
[ -n "${GITHUB_ENV:-}" ] && echo "UDID=$UDID" >> "$GITHUB_ENV"
python3 - "$out/tone.wav" <<'P'
import math, struct, sys, wave
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000)
w.writeframes(b''.join(struct.pack('<h', int(9830 * math.sin(2 * math.pi * 500 * i / 48000))) for i in range(48000 * 60))); w.close()
P
nohup python3 "$here/tests/server.py" "$UDID" "$out" > "$out/server.log" 2>&1 &
echo $! > "$out/server.pid"
sleep 2; curl -fsS -m 5 -X POST --data '' "http://localhost:8088/do?w=now"; echo
