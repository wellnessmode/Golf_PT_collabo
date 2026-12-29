#!/usr/bin/env bash
# 서명 없이 만든 묶음(.xcarchive)에 권한 목록(entitlements)만 붙인다. 진짜 서명은 올릴 때 애플의 인증서로 다시 한다.
# 이것이 없으면 "집중 모드에서도 울리는 알림"(time-sensitive) 같은 권한이 올리는 판에서 빠진다.
#   쓰는 법: bash native/ios/tools/seal.sh <묶음>
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"; app="$1/Products/Applications/PTLog.app"
# 가장 안쪽 것부터 모두. 권한 목록은 묶음과 이름이 같은 파일이다(PTLog.app → App/PTLog.entitlements)
rights() { local n; n=$(basename "$1"); ls "$here"/*/"${n%.*}.entitlements" 2>/dev/null | head -1 || true; }
find "$app" -depth \( -name '*.framework' -o -name '*.dylib' -o -name '*.appex' -o -name '*.app' \) > "$1/bundles.txt"
while read -r x; do
  e=$(rights "$x"); codesign --force --sign - --timestamp=none ${e:+--entitlements "$e"} --generate-entitlement-der "$x"
done < "$1/bundles.txt"
n=$(grep -c 'CODE_SIGN_ENTITLEMENTS:' "$here/project.yml"); m=$(ls "$here"/*/*.entitlements | wc -l | tr -d ' ')
[ "$n" = "$m" ] || { echo "권한 목록의 수가 project.yml 과 다릅니다: $n / $m"; exit 1; }
codesign --verify --deep --strict "$app"
# 붙인 것을 다시 꺼내 파일과 견준다
while read -r x; do
  e=$(rights "$x"); [ -d "$x" ] || continue
  codesign -d --entitlements - --xml "$x" > "$1/got.plist" 2>/dev/null || true
  python3 - "$1/got.plist" "$e" "${x#"$app"}" <<'P'
import plistlib, sys
got = open(sys.argv[1], 'rb').read(); got = plistlib.loads(got) if got.strip() else {}
want = plistlib.load(open(sys.argv[2], 'rb')) if sys.argv[2] else {}
print('권한', sys.argv[3] or '(앱)', sorted(got) or '없음')
if got != want: sys.exit(f'권한이 파일과 다릅니다: {got} / {want}')
P
done < "$1/bundles.txt"
rm -f "$1/got.plist" "$1/bundles.txt"
echo "묶음 확인됨"
