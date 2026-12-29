#!/usr/bin/env bash
# 실제 폰·워치에 넣을 출시판 묶음(.xcarchive)을 만든다. 서명은 하지 않고 권한 목록만 붙인다(seal.sh). 진짜 서명은 올릴 때 한다.
#   쓰는 법: bash native/ios/tools/archive.sh <나올 묶음> [올릴 때마다 다른 번호] [판 번호. 없으면 project.yml 의 것]
set -euo pipefail
mkdir -p "$(dirname "$1")"; out="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; number="${2:-1}"
cd "$(dirname "$0")/.."
[ -d PTLog.xcodeproj ] || xcodegen
rm -rf "$out"
# 개발용 서명에는 등록된 아이폰이 있어야 하므로 여기서는 서명하지 않는다
if ! xcodebuild archive -project PTLog.xcodeproj -scheme PTLog -configuration Release -destination 'generic/platform=iOS' -archivePath "$out" \
  -derivedDataPath build-release CODE_SIGNING_ALLOWED=NO CURRENT_PROJECT_VERSION="$number" ${3:+MARKETING_VERSION="$3"} > release.log 2>&1; then
  grep -nE "error:|fatal|\*\*" release.log | sort -u | head -60; tail -30 release.log; exit 1
fi
app="$out/Products/Applications/PTLog.app"
plutil -insert NGBuilt -integer "$(date +%s)" "$app/Info.plist"        # 만든 때(초). TestFlight 판은 90일이 지나면 열리지 않아 앱이 미리 말할 수 있어야 한다
bash tools/seal.sh "$out"
(cd "$app" && find . -type f | sort | head -40; du -sh .)
for f in PTLog PlugIns/PTLive.appex/PTLive Watch/PTWatch.app/PTWatch; do echo "$f $(lipo -archs "$app/$f")"; done
sdk=99
while read -r p; do
  echo "$(plutil -extract CFBundleIdentifier raw "$p/Info.plist") $(plutil -extract CFBundleShortVersionString raw "$p/Info.plist") ($(plutil -extract CFBundleVersion raw "$p/Info.plist")) 만든 도구 $(plutil -extract DTPlatformVersion raw "$p/Info.plist")"
  v=$(plutil -extract DTPlatformVersion raw "$p/Info.plist"); v=${v%%.*}; [ "$v" -ge "$sdk" ] || sdk=$v
done < <(find "$app" \( -name '*.appex' -o -name '*.app' \))
# 2027년 4월부터 애플은 iOS 27 · watchOS 27 도구로 만든 것만 받는다. 한 달 앞서 멈춰 알린다
if [ "$sdk" -lt 27 ] && [ "$(date +%Y%m%d)" -ge 20270301 ]; then echo "::error title=도구가 오래되었습니다::iOS $sdk 용 도구로 만들었습니다. 2027년 4월부터 애플은 27 이상으로 만든 앱만 받습니다."; exit 1; fi
# 시험 도구와 시험용 주소는 출시판에 없어야 한다
if grep -rqa "ngSynth\|ngFace\|localhost" "$app"; then echo "출시판에 시험 도구가 들어 있습니다"; exit 1; fi
echo "여는 곳: $(plutil -extract WKAppBoundDomains json -o - "$app/Info.plist")"
