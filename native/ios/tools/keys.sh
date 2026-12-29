#!/usr/bin/env bash
# 올리는 데 쓰는 비밀값 네 개가 있는지, 꼴이 맞는지 본다. 맥을 30분 쓰고 애플에게 거절된 뒤에야 알지 않게. 값은 화면에 내지 않는다.
#   쓰는 법: ASC_KEY_ID=… ASC_ISSUER_ID=… ASC_KEY_P8=… APPLE_TEAM_ID=… bash native/ios/tools/keys.sh
set -euo pipefail
none=(); bad=()
for k in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8 APPLE_TEAM_ID; do [ -n "${!k:-}" ] || none+=("$k"); done
if [ ${#none[@]} -gt 0 ]; then
  echo "::error title=올리지 않았습니다::비밀값이 없습니다: ${none[*]}. GitHub 저장소의 Settings > Secrets and variables > Actions 에 넣은 뒤 다시 누르세요. 만드는 방법은 native/ios/올리기.md 에 있습니다."
  exit 1
fi
[[ "$ASC_KEY_ID" =~ ^[A-Z0-9]{10}$ ]] || bad+=("ASC_KEY_ID 는 키 ID(대문자와 숫자 열 글자)입니다.")
[[ "$ASC_ISSUER_ID" =~ ^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$ ]] || bad+=("ASC_ISSUER_ID 는 Issuer ID(줄표 네 개로 나뉜 긴 값)입니다.")
[[ "$APPLE_TEAM_ID" =~ ^[A-Z0-9]{10}$ ]] || bad+=("APPLE_TEAM_ID 는 팀의 이름이 아니라 팀 ID(대문자와 숫자 열 글자)입니다.")
printf '%s\n' "$ASC_KEY_P8" | openssl pkey -noout > /dev/null 2>&1 || bad+=("ASC_KEY_P8 에는 내려받은 .p8 파일의 내용을 첫 줄(BEGIN PRIVATE KEY)부터 끝 줄(END PRIVATE KEY)까지 모두 넣으세요.")
if [ ${#bad[@]} -gt 0 ]; then echo "::error title=올리지 않았습니다::맞지 않는 비밀값이 있습니다. ${bad[*]} 앞뒤에 빈칸이 없는지도 보세요."; exit 1; fi
echo "비밀값 네 개의 꼴이 맞습니다"
