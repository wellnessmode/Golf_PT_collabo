#!/usr/bin/env bash
# 시뮬레이터 시험을 맡는다. GitHub Actions 의 맥에서만 쓴다. 이름(a …)마다 시뮬레이터 하나와 시험 서버 하나를 쓴다.
#   sim.sh boot  <이름> [기기]            켠다(처음에는 3~4분 걸린다)
#   sim.sh ready <이름> <Products> <포트>  다 켜지기를 기다려 앱을 넣고 시험 서버를 띄운다
#   sim.sh test  <이름> <Products> <포트> <시험…>   시험을 돌린다
#   sim.sh show  <이름>                    결과와 그림을 작업 기록에 찍는다
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"; what="$1"; name="$2"; shift 2
out="$PWD/out/$name"; mkdir -p "$out"

# 처음 켠 시뮬레이터는 시험과 상관없는 시스템 일꾼(푸시 연결, 사진 분석, 단축어, 건강, 뉴스 …)이 맥의 처리기 세 개를 10분 넘게 모두 차지한다.
# 특히 푸시 연결(apsd)은 이 맥에서 이어지지 않아 끝없이 다시 시도하며 1초에 2천 줄씩 기록을 쏟는다. 시험이 앱이 아니라 맥의 빠르기를 재게 되므로 이 시뮬레이터 안에서만 꺼 둔다.
idle="apsd suggestd mediaanalysisd photoanalysisd amsengagementd siriactionsd fitnessintelligenced fitnesscoachingd healthd newsd weatherd modelcatalogd intelligenceplatformd siriinferenced siriknowledged triald"
# iOS 27 에서 더 바쁜 것(추천, 시스템 업데이트, 메일·연락처·워치 맞추기)
idle="$idle duetexpertd mobile.softwareupdated ecosystemanalyticsd icloudmailagent dataaccess.dataaccessd spotlightknowledged spotlightknowledged.updater addressbooksyncd companionappd NPKCompanionAgent"
calm() { printf '%s\n' $idle | xargs -P 4 -n 1 sh -c 'for x in disable bootout; do xcrun simctl spawn "$0" launchctl $x "system/com.apple.$1"; done' "$1" > /dev/null 2>&1 || true; }

case "$what" in
boot)
  # 가장 새 iOS 의 아이폰 프로. 이 맥에 이미 만들어져 있는 것을 쓴다(없으면 만든다)
  xcrun simctl list -j | python3 -c "
import json, re, subprocess, sys
d = json.load(sys.stdin); want = sys.argv[1] if len(sys.argv) > 1 else ''
runs = [r for r in d['runtimes'] if r['isAvailable'] and r['identifier'].split('.')[-1].startswith('iOS')]
for r in sorted(runs, key=lambda x: [int(v) for v in x['version'].split('.')], reverse=True):
    have = [x for x in d['devices'].get(r['identifier'], []) if x['isAvailable'] and (x['name'] == want if want else re.fullmatch(r'iPhone \d+ Pro', x['name']))]
    if have: print(have[-1]['udid'], have[-1]['name'].replace(' ', '_'), r['version']); break
    kinds = [k for k in r.get('supportedDeviceTypes', []) if (k['name'] == want if want else re.fullmatch(r'iPhone \d+ Pro', k['name']))]
    if kinds: print(subprocess.check_output(['xcrun', 'simctl', 'create', 'NG', kinds[-1]['identifier'], r['identifier']], text=True).strip(), kinds[-1]['name'].replace(' ', '_'), r['version']); break
" "$@" > "$out/device"
  read -r id kind os < "$out/device"; echo "$id" > "$out/udid"; echo "기기 $kind · iOS $os"
  # 처음 켜기 전에 말을 한국어로 정한다
  pref="$HOME/Library/Developer/CoreSimulator/Devices/$id/data/Library/Preferences"; mkdir -p "$pref"
  python3 - "$pref/.GlobalPreferences.plist" <<'P'
import plistlib, sys
plistlib.dump({'AppleLanguages': ['ko-KR', 'en-US'], 'AppleLocale': 'ko_KR', 'AppleKeyboards': ['ko_KR@sw=Korean;hw=Automatic', 'en_US@sw=QWERTY;hw=Automatic']}, open(sys.argv[1], 'wb'))
P
  xcrun simctl boot "$id"; calm "$id" ;;
ready)
  prod="$1/Debug-iphonesimulator"; port="$2"; id="$(cat "$out/udid")"
  xcrun simctl bootstatus "$id" -b | tail -2; calm "$id"
  xcrun simctl status_bar "$id" override --time "14:23" --batteryState discharging --batteryLevel 80 --wifiBars 3 --cellularBars 4 || true
  # 막 켠 시뮬레이터는 설치를 거절할 때가 있어 몇 번 더 해 본다
  put() { for i in 1 2 3 4 5 6 7 8; do xcrun simctl install "$id" "$1" && return 0; echo "설치 다시 $i"; sleep 10; done; return 1; }
  put "$prod/PTLog.app"; put "$prod/PTNoise.app"; echo "$PWD/$prod/PTLog.app" > "$out/app"
  for app in kr.nationalgym.pt kr.nationalgym.pt.noise; do xcrun simctl privacy "$id" grant microphone "$app"; done
  xcrun simctl privacy "$id" grant camera kr.nationalgym.pt
  python3 - "$out/tone.wav" <<'P'
import math, struct, sys, wave
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000)
one = b''.join(struct.pack('<h', int(9830 * math.sin(2 * math.pi * 500 * i / 48000))) for i in range(48000)); w.writeframes(one * 60); w.close()
P
  nohup python3 "$here/tests/server.py" "$id" "$out" "$port" > "$out/server.log" 2>&1 &
  echo $! > "$out/server.pid"
  for i in $(seq 1 40); do curl -fs -m 5 -X POST --data '' "http://localhost:$port/do?w=now" > /dev/null && break; sleep 1; done
  curl -fsS -m 5 -X POST --data '' "http://localhost:$port/do?w=now" || { cat "$out/server.log"; exit 1; }; echo " 서버 $port 준비됨($i)"
  # 인텔 맥은 더 느리다. 갓 켠 시뮬레이터가 제 일(위젯 그리기 따위)을 마치고 조용해지기를 기다린다
  if [ "$(uname -m)" = x86_64 ]; then for i in $(seq 1 24); do l=$(sysctl -n vm.loadavg | awk '{ print int($2) }'); echo "맥의 짐 $l"; [ "$l" -lt 15 ] && break; sleep 15; done; fi ;;
test)
  prod="$1"; port="$2"; shift 2; id="$(cat "$out/udid")"; ok=0
  only=(); for t in "$@"; do only+=("-only-testing:$t"); done
  run="$(ls "$prod"/PTLog*.xctestrun | head -1)"; mine="$prod/$name.xctestrun"
  # 시험 도구가 시험 내내 화면을 영상으로 찍지 않게 한다(맥의 힘을 많이 쓴다). 그림은 시험이 스스로 찍는다.
  python3 - "$run" "$mine" <<'P'
import plistlib, sys
d = plistlib.load(open(sys.argv[1], 'rb')); n = [0]
def walk(x):
    if isinstance(x, dict):
        if 'TestBundlePath' in x: x['PreferredScreenCaptureFormat'] = 'screenshots'; x['SystemAttachmentLifetime'] = 'keepNever'; n[0] += 1
        for v in list(x.values()): walk(v)
    elif isinstance(x, list): [walk(v) for v in x]
walk(d); plistlib.dump(d, open(sys.argv[2], 'wb')); print('시험 묶음', n[0])
P
  TEST_RUNNER_NG_PORT="$port" TEST_RUNNER_NG_MINUTES="${NG_MINUTES:-5}" TEST_RUNNER_NG_FULL="${NG_FULL:-0}" xcodebuild test-without-building -xctestrun "$mine" -destination "id=$id" \
    -resultBundlePath "$out/result.xcresult" -collect-test-diagnostics never "${only[@]}" > "$out/test.log" 2>&1 || ok=$?
  echo "$ok" > "$out/code"; exit "$ok" ;;
show)
  id="$(cat "$out/udid")"
  echo "=== [$name] 시험"; grep -E "error:|NG 줄이기|Test Case.*(passed|failed|skipped)|\*\* |Executed" "$out/test.log" | awk '!seen[$0]++' | cut -c1-400 | sed -n 1,80p || true
  echo "=== [$name] 잰 값"; cut -c1-1800 "$out/say.log" || true
  echo "=== [$name] 맥이 바빴던 정도"; cut -c1-330 "$out/load.log" | sed -n 1,150p || true
  for f in "$out"/board-*.log; do [ -f "$f" ] || continue; echo "=== [$name] 시스템의 기록"; cut -c1-3000 "$f"; done
  echo "=== [$name] 앱의 기록(끝부분)"; grep -v "박동$" "$(xcrun simctl get_app_container "$id" kr.nationalgym.pt data)/Documents/probe.log" | tail -30 || true
  cp "$(xcrun simctl get_app_container "$id" kr.nationalgym.pt data)/Documents/cards.png" "$out/" 2>/dev/null || true
  for f in "$out"/*.png; do
    [ -f "$f" ] || continue
    sips -s format jpeg -s formatOptions 60 --resampleHeight 1100 "$f" --out "${f%.png}.jpg" > /dev/null
    bash "$here/../tools/logfile.sh" "${f%.png}.jpg" "$name-$(basename "${f%.png}").jpg"
  done
  if [ -f "$out/alerts.log" ]; then gzip -9 -c "$out/alerts.log" > "$out/alerts.log.gz"; bash "$here/../tools/logfile.sh" "$out/alerts.log.gz" "$name-alerts.log.gz"; fi
  kill "$(cat "$out/server.pid")" 2>/dev/null || true ;;
esac
