#!/usr/bin/env bash
# 시뮬레이터 시험을 맡는다. GitHub Actions 의 맥에서만 쓴다. 이름(a, b …)마다 시뮬레이터 하나와 시험 서버 하나를 쓴다.
#   sim.sh boot  <이름> [기기]            만들어 켠다(4분쯤 걸려 앱을 만드는 동안 뒤에서 돌린다)
#   sim.sh ready <이름> <Products> <포트>  다 켜지기를 기다려 앱을 넣고 시험 서버를 띄운다
#   sim.sh test  <이름> <Products> <포트> <시험…>   시험을 돌린다
#   sim.sh show  <이름>                    결과와 그림을 작업 기록에 찍는다
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"; what="$1"; name="$2"; shift 2
out="$PWD/out/$name"; mkdir -p "$out"

case "$what" in
boot)
  model="${1:-iPhone 17 Pro}"
  runtime="$(xcrun simctl list runtimes -j | python3 -c "import json,sys; r=[x for x in json.load(sys.stdin)['runtimes'] if x['isAvailable'] and x['identifier'].split('.')[-1].startswith('iOS')]; print(sorted(r,key=lambda x:[int(v) for v in x['version'].split('.')])[-1]['identifier'])")"
  id="$(xcrun simctl create "NG-$name" "$model" "$runtime")"; echo "$id" > "$out/udid"
  echo "기기 $name: $model · ${runtime##*.} · $id"
  # 처음 켜기 전에 말을 한국어로 정한다
  pref="$HOME/Library/Developer/CoreSimulator/Devices/$id/data/Library/Preferences"; mkdir -p "$pref"
  python3 - "$pref/.GlobalPreferences.plist" <<'P'
import plistlib, sys
plistlib.dump({'AppleLanguages': ['ko-KR', 'en-US'], 'AppleLocale': 'ko_KR', 'AppleKeyboards': ['ko_KR@sw=Korean;hw=Automatic', 'en_US@sw=QWERTY;hw=Automatic']}, open(sys.argv[1], 'wb'))
P
  xcrun simctl boot "$id" ;;
ready)
  prod="$1/Debug-iphonesimulator"; port="$2"; cat "$out/boot.log"; id="$(cat "$out/udid")"
  xcrun simctl bootstatus "$id" -b | tail -2
  xcrun simctl status_bar "$id" override --time "14:23" --batteryState discharging --batteryLevel 80 --wifiBars 3 --cellularBars 4 || true
  # 막 켠 시뮬레이터는 설치를 거절할 때가 있어 몇 번 더 해 본다
  put() { for i in 1 2 3 4 5 6 7 8; do xcrun simctl install "$id" "$1" && return 0; echo "설치 다시 $i"; sleep 10; done; return 1; }
  put "$prod/PTLog.app"; put "$prod/PTNoise.app"
  for app in kr.nationalgym.pt kr.nationalgym.pt.noise; do xcrun simctl privacy "$id" grant microphone "$app"; done
  xcrun simctl privacy "$id" grant camera kr.nationalgym.pt
  python3 - "$out/tone.wav" <<'P'
import math, struct, sys, wave
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000)
one = b''.join(struct.pack('<h', int(9830 * math.sin(2 * math.pi * 500 * i / 48000))) for i in range(48000)); w.writeframes(one * 60); w.close()
P
  nohup python3 "$here/tests/server.py" "$id" "$out" "$port" > "$out/server.log" 2>&1 &
  echo $! > "$out/server.pid"; sleep 1
  curl -fsS -m 5 -X POST --data '' "http://localhost:$port/do?w=now"; echo " 서버 $port 준비됨" ;;
test)
  prod="$1"; port="$2"; shift 2; id="$(cat "$out/udid")"; ok=0
  only=(); for t in "$@"; do only+=("-only-testing:$t"); done
  # 두 시뮬레이터가 같은 시험 묶음을 쓰므로 설정 파일을 하나씩 따로 쓴다
  run="$(ls "$prod"/PTLog*.xctestrun | head -1)"; mine="$prod/$name.xctestrun"; cp "$run" "$mine"
  TEST_RUNNER_NG_PORT="$port" TEST_RUNNER_NG_MINUTES="${NG_MINUTES:-5}" xcodebuild test-without-building -xctestrun "$mine" -destination "id=$id" \
    -resultBundlePath "$out/result.xcresult" "${only[@]}" > "$out/test.log" 2>&1 || ok=$?
  echo "$ok" > "$out/code"; exit "$ok" ;;
show)
  id="$(cat "$out/udid")"
  echo "=== [$name] 시험"; grep -E "error:|NG 줄이기|Test Case.*(passed|failed|skipped)|\*\* |Executed" "$out/test.log" | awk '!seen[$0]++' | cut -c1-400 | head -80 || true
  echo "=== [$name] 잰 값"; cut -c1-900 "$out/say.log" || true
  echo "=== [$name] 앱의 기록(끝부분)"; tail -60 "$(xcrun simctl get_app_container "$id" kr.nationalgym.pt data)/Documents/probe.log" || true
  for f in "$out"/*.png; do
    [ -f "$f" ] || continue
    sips -s format jpeg -s formatOptions 60 --resampleHeight 1100 "$f" --out "${f%.png}.jpg" > /dev/null
    bash "$here/../tools/logfile.sh" "${f%.png}.jpg" "$name-$(basename "${f%.png}").jpg"
  done
  kill "$(cat "$out/server.pid")" 2>/dev/null || true ;;
esac
