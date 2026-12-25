#!/usr/bin/env bash
# 스토어에 올릴 정식판을 만들고, 서명까지 맞는지 확인한다. 올리지는 않는다.
#   쓰는 법: bash native/android/tools/release.sh
#   넣는 것(환경 변수): NGPT_KEYSTORE 열쇠 파일이 있는 자리 · NGPT_KEYSTORE_PASSWORD 비밀번호 · NGPT_KEY_ALIAS 열쇠 이름(안 적으면 upload)
#                       NGPT_BUILD 판 번호. 스토어에 올릴 때마다 앞의 것보다 커야 한다
#   열쇠와 비밀번호는 저장소 · 기록 · 대화 어디에도 남기지 않는다. 이 글도 그 값을 찍지 않는다.
set -euo pipefail
cd "$(dirname "$0")/.."
for k in NGPT_KEYSTORE NGPT_KEYSTORE_PASSWORD NGPT_BUILD; do [ -n "${!k:-}" ] || { echo "$k 가 비어 있습니다. native/android/올리기.md 를 보세요."; exit 1; }; done
[ -s "$NGPT_KEYSTORE" ] || { echo "열쇠 파일이 없습니다."; exit 1; }
export NGPT_KEY_ALIAS=${NGPT_KEY_ALIAS:-upload}

bash tools/gradle.sh :app:bundleRelease :app:assembleRelease :wear:bundleRelease :wear:assembleRelease
tools=$(ls -d "$ANDROID_HOME"/build-tools/36.*.* | sort -V | tail -1)
for m in app:폰 wear:워치; do
  n=${m%%:*}; aab=$n/build/outputs/bundle/release/$n-release.aab; apk=$n/build/outputs/apk/release/$n-release.apk
  jarsigner -verify "$aab" | grep -q '^jar verified' || { echo "$aab 의 서명이 맞지 않습니다."; exit 1; }
  "$tools/apksigner" verify "$apk" || { echo "$apk 의 서명이 맞지 않습니다."; exit 1; }
  echo "${m#*:}: 올릴 파일 native/android/$aab ($(stat -c %s "$aab") 바이트)"
  "$tools/aapt2" dump badging "$apk" | sed -n 1p | cut -d' ' -f1-4
done
echo "업로드 열쇠의 지문(Play Console 의 '업로드 키 인증서'와 같아야 한다. 폰과 워치가 같아야 서로 말할 수 있다):"
for n in app wear; do keytool -printcert -jarfile $n/build/outputs/bundle/release/$n-release.aab 2>/dev/null | grep -m1 'SHA256:' | tr -d ' \t'; done
