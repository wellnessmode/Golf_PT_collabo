#!/usr/bin/env bash
# 서명 없이 만든 묶음(.xcarchive)에 권한 목록(entitlements)만 붙인다. 진짜 서명은 올릴 때 애플의 인증서로 다시 한다.
# 이것이 없으면 "집중 모드에서도 울리는 알림"(time-sensitive) 같은 권한이 올리는 판에서 빠진다.
#   쓰는 법: bash native/ios/tools/seal.sh <묶음>
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"; app="$1/Products/Applications/PTLog.app"
seal() { codesign --force --sign - --timestamp=none ${2:+--entitlements "$2"} --generate-entitlement-der "$1"; }
# 안쪽부터: 틀(Frameworks) → 카드 → 워치 앱 → 앱
find "$app" -type d -name '*.framework' -o -type f -name '*.dylib' | while read -r f; do seal "$f"; done
for x in "$app"/PlugIns/*.appex; do seal "$x"; done
for x in "$app"/Watch/*.app; do seal "$x"; done
seal "$app" "$here/App/PTLog.entitlements"
codesign --verify --deep --strict "$app" && echo "묶음 확인됨"
codesign -d --entitlements - --xml "$app" 2>/dev/null | plutil -convert json -o - - ; echo
