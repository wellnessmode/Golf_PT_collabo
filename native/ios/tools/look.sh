#!/usr/bin/env bash
# 잠깐 쓰는 것: 시험하는 맥이 왜 바쁜지 본다. 까닭을 찾으면 지운다.
set -u
id="$(cat out/a/udid)"
mask() { sed -E 's/0x[0-9a-fA-F]+/#/g; s/[0-9A-Fa-f]{8}-[0-9A-Fa-f-]{27}/#/g; s/[0-9A-Fa-f]{16,}/#/g; s/[0-9]{3,}/#/g' | cut -c1-230; }
top() { echo "--- $1"; python3 -I - <<'P'
import subprocess, time
def snap():
    d = {}
    for x in subprocess.run(['ps', '-Ao', 'pid=,ppid=,rss=,time=,comm='], capture_output=True, text=True).stdout.splitlines():
        p = x.split(None, 4)
        if len(p) < 5: continue
        v = 0.0
        for y in p[3].replace('-', ':').split(':'): v = v * 60 + float(y)
        d[p[0]] = (v, int(p[2]), p[1], p[4])
    return d
a = snap(); t = time.time(); time.sleep(20); b = snap(); u = time.time() - t
r = sorted((((v[0] - (a[k][0] if k in a else 0)) / u * 100, v[1] // 1024, int(k), v[2], v[3]) for k, v in b.items()), reverse=True)
print('모두 %d%% · 기억 %dMB · 프로세스 %d개' % (sum(x[0] for x in r), sum(x[1] for x in r), len(r)))
for x in r[:14]: print('%5.0f%% %5dMB %6d<%-6s %s' % (x[0], x[1], x[2], x[3], x[4][-110:]))
print('기억이 큰 것: ' + ', '.join('%s %d' % (x[4].split('/')[-1][:26], x[1]) for x in sorted(r, key=lambda x: -x[1])[:16]))
P
}
top "앱을 넣은 뒤"
echo "--- 기록을 흘려 보는 것"; ps -Ao pid=,ppid=,args= | grep -E "[ /]log (stream|show)|[C]onsole|idevicesyslog" | cut -c1-200
echo "--- 맥의 기록을 많이 적는 것(5초)"; log show --last 5s --info --debug --style compact 2>/dev/null | awk '{print $4}' | sed 's/[:[].*//' | sort | uniq -c | sort -rn | head -8
echo "--- 시뮬레이터의 기록을 많이 적는 것(5초)"; xcrun simctl spawn "$id" log show --last 5s --info --debug --style compact 2>/dev/null | awk '{print $4}' | sed 's/[:[].*//' | sort | uniq -c | sort -rn | head -12
echo "--- apsd 가 적는 것"; xcrun simctl spawn "$id" log show --last 4s --info --debug --style compact --predicate 'process == "apsd"' 2>/dev/null | cut -c25- | mask | sort | uniq -c | sort -rn | head -24
echo "--- 맥의 apsd 가 적는 것"; log show --last 4s --info --debug --style compact --predicate 'process == "apsd"' 2>/dev/null | cut -c25- | mask | sort | uniq -c | sort -rn | head -12
echo "--- 시뮬레이터 안의 이름"; xcrun simctl spawn "$id" launchctl list | grep -iE "apsd|diagnosticd|logd|amsengagement|health|fitness|mediaanalysis|photo|searchd|suggest|siri|news|stocks|weather|chrono|assetsd|mobileasset|duet|intelligence" | head -70
xcrun simctl spawn "$id" launchctl print system 2>&1 | head -5
xcrun simctl spawn "$id" launchctl print system/com.apple.apsd 2>&1 | head -12
for h in "bootout system/com.apple.apsd" "bootout user/$(id -u)/com.apple.apsd" "disable system/com.apple.apsd" "stop com.apple.apsd"; do
  echo "· launchctl $h → $(xcrun simctl spawn "$id" launchctl $h 2>&1 | head -2) $?"; done
sleep 5; xcrun simctl spawn "$id" launchctl list | grep -iE "apsd|diagnosticd"
top "apsd 를 끈 뒤"
echo "--- 시뮬레이터의 기록을 많이 적는 것(5초)"; xcrun simctl spawn "$id" log show --last 5s --info --debug --style compact 2>/dev/null | awk '{print $4}' | sed 's/[:[].*//' | sort | uniq -c | sort -rn | head -12
echo "--- 도구의 설명"; man xcodebuild.xctestrun 2>/dev/null | col -b | grep -iE -A4 "PreferredScreenCaptureFormat|AttachmentLifetime" | head -40; xcodebuild -help 2>&1 | grep -iE -A1 "collect-test-diagnostics" | head
ls native/ios/build/Build/Products; plutil -p "$(ls native/ios/build/Build/Products/*.xctestrun | head -1)" | grep -iE "Capture|Lifetime|Diagnost|TestTimeouts|FormatVersion|ContainerInfo|\" => \{" | head -40
exit 0
