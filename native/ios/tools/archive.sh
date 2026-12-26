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
bash tools/seal.sh "$out"
app="$out/Products/Applications/PTLog.app"
(cd "$app" && find . -type f | sort | head -40; du -sh .)
for f in PTLog PlugIns/PTLive.appex/PTLive Watch/PTWatch.app/PTWatch; do echo "$f $(lipo -archs "$app/$f")"; done
for p in "$app" "$app/PlugIns/PTLive.appex" "$app/Watch/PTWatch.app"; do
  echo "$(plutil -extract CFBundleIdentifier raw "$p/Info.plist") $(plutil -extract CFBundleShortVersionString raw "$p/Info.plist") ($(plutil -extract CFBundleVersion raw "$p/Info.plist"))"
done
# 시험 도구와 시험용 주소는 출시판에 없어야 한다
if grep -rqa "ngSynth\|ngFace\|localhost" "$app"; then echo "출시판에 시험 도구가 들어 있습니다"; exit 1; fi
echo "여는 곳: $(plutil -extract WKAppBoundDomains json -o - "$app/Info.plist")"
