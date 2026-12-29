#!/usr/bin/env bash
# 만들어 둔 묶음을 서명해서 TestFlight 에 올린다. 올리는 작업(native-ios-release.yml)만 부른다.
#   쓰는 법: ASC_KEY_ID=… ASC_ISSUER_ID=… ASC_KEY_P8=… APPLE_TEAM_ID=… bash native/ios/tools/upload.sh <묶음> <판 번호(화면에 보일 것)>
set -euo pipefail
tools="$(cd "$(dirname "$0")" && pwd)"; work="${RUNNER_TEMP:-$(mktemp -d)}"; key="$work/key.p8"; log="$work/export.log"; trap 'rm -f "$key"' EXIT
(umask 077; printf '%s\n' "$ASC_KEY_P8" > "$key")
python3 "$tools/export.py" "$APPLE_TEAM_ID" upload "$work/export.plist"
# 기록은 누구나 볼 수 있고, 개인으로 가입하면 팀 이름이 대표님의 실제 이름이다. 애플의 답을 보일 때는 이름을 가린다.
hide() { sed -E -e 's/([Tt]eam) "[^"]*"/\1 "(...)"/g' -e 's/((Apple|iPhone|iOS) (Distribution|Development)): [^("]+/\1: (...) /g'; }
if ! xcodebuild -exportArchive -archivePath "$1" -exportOptionsPlist "$work/export.plist" -exportPath "$work/out" \
  -allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID" > "$log" 2>&1; then
  # 애플이 왜 거절했는지는 따로 적힌 기록에만 있을 때가 있다. 이 맥과 함께 사라지므로 여기서 보인다.
  more=$(ls -td "${TMPDIR:-/tmp}"/*.xcdistributionlogs 2>/dev/null | head -1 || true)
  { grep -E "error:|Error|\*\*" "$log" || tail -5 "$log"
    [ -z "$more" ] || grep -hE '"(status|code|title|detail|resultCode|resultString|userString)" *:' "$more"/*.log || true; } | hide | sort -u | sed -n 1,60p
  echo "::error title=올리지 못했습니다::위의 까닭을 보세요. 네 값을 맞는 칸에 넣었는지, 열쇠의 권한(관리), 약관 동의(developer.apple.com/account), 앱 만들기(식별자 kr.nationalgym.pt), 판 번호(정식으로 낸 것보다 커야 합니다)를 native/ios/올리기.md 의 순서대로 확인하세요. SDK version 이야기가 나오면 만드는 도구가 오래된 것이니 이 글을 그대로 알려 주세요."
  exit 1
fi
tail -5 "$log" | hide
python3 - "$2" <<'P'
import datetime, os, sys
now = datetime.datetime.fromtimestamp(int(os.environ.get('NG_NOW') or datetime.datetime.now().timestamp()), datetime.timezone(datetime.timedelta(hours=9)))
day = lambda n: (lambda d: f'{d.month}월 {d.day}일')(now + datetime.timedelta(days=n))
print(f'::notice title=애플에 올렸습니다::판 번호 {sys.argv[1]}. 이 판은 {day(90)}쯤부터 열리지 않습니다. {day(60)}까지 다시 올리세요. 지금 달력에 적어 두세요. '
      '애플이 처리하고 나면 메일이 옵니다. 새 판을 까는 동안 앱이 꺼지므로, 트레이너는 그날 수업이 모두 끝난 뒤에 TestFlight 에서 업데이트하세요.')
P
