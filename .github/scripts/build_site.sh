#!/usr/bin/env bash
# 앱 주소(GitHub Pages)에 올릴 파일만 _site 폴더로 모은다.
#   쓰는 곳: .github/workflows/static.yml (배포) · tests/site_build.test.js (시험)
#   사용법 : bash .github/scripts/build_site.sh [나갈 폴더=_site]
#
# 올리는 것 — 앱이 실제로 쓰는 파일: 화면(html·css·js·assets·vendor), 설정(config.js), PT 앱(pt/),
#             짧은 주소(l/), 타석 PC 가 내려받는 프로그램·스크립트(agent/).
# 빼는 것   — 앱이 부르지 않는 파일: 서버 쪽 코드(worker/), 시험(tests/), 문서(docs/ · *.md — vendor/ 안의 안내 파일은 둠), 화면 시안(mockups/),
#             DB 스크립트(*.sql), 인바디 공용 PC 묶음(agent/inbody/ — 설치 파일로 직접 전달), 설치형 PT 앱의 소스(native/).
# 빼는 목록 방식이다 — 새 폴더·파일은 기본으로 올라간다(앱에 필요한 파일이 빠져 화면이 깨지는 것을 막으려는 선택).
# 올리면 안 되는 새 폴더를 만들면 아래 목록에 추가할 것.
set -euo pipefail
OUT="${1:-_site}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
rm -rf "$OUT"
mkdir -p "$OUT"
# 저장소에 등록된 파일만 대상으로 한다(작업 중 생긴 임시 파일은 올라가지 않는다).
while IFS= read -r -d '' f; do
  case "$f" in
    .github/*|worker/*|tests/*|docs/*|mockups/*|native/*|agent/inbody/*) continue ;;
    vendor/*) ;;                                   # 가져다 쓰는 라이브러리는 안내 파일까지 그대로 둔다
    *.md|*.sql|*.log|.gitignore|*/.gitignore) continue ;;
  esac
  mkdir -p "$OUT/$(dirname "$f")"
  cp -p "$f" "$OUT/$f"
done < <(git ls-files -z)

# ---- 확인: 하나라도 어긋나면 실패로 끝낸다(배포가 멈추고 앱 주소는 이전 그대로 남는다) ----
fail=0
need=(index.html report.html consent.html manual.html swing_test.html sw.js version.json config.js manifest.json
      css/style.css js/app_core.js js/app_measure.js assets/logo.png l/index.html
      pt/index.html pt/log.html pt/report.html pt/sw.js
      agent/agent.js agent/ftmf-parser.js agent/start-hidden.vbs agent/config.sample.json
      agent/update.ps1 agent/gpt-admin.ps1 agent/remote-setup.ps1 agent/remote-admin-setup.ps1 agent/remote-vnc-setup.ps1
      agent/player-diag.ps1 agent/vnc-indicator.ps1 agent/ftmf-diag.ps1 "agent/상태확인.bat")
for f in "${need[@]}"; do
  if [ ! -s "$OUT/$f" ]; then echo "[build_site] 빠진 파일: $f" >&2; fail=1; fi
done
for d in worker tests docs mockups native agent/inbody .github .git; do
  if [ -e "$OUT/$d" ]; then echo "[build_site] 올라가면 안 되는 폴더: $d" >&2; fail=1; fi
done
if find "$OUT" -path "$OUT/vendor" -prune -o \( -name '*.md' -o -name '*.sql' -o -name '*.log' \) -print | grep -q .; then
  echo "[build_site] 올라가면 안 되는 파일(*.md · *.sql · *.log)이 들어 있음" >&2; fail=1
fi
# 화면·서비스 워커·매니페스트가 가리키는 파일이 빠지지 않았는지 (빠지면 앱 화면이 깨지거나 설치·업데이트가 실패한다)
if command -v node >/dev/null 2>&1; then
  node "$ROOT/.github/scripts/check_site.js" "$ROOT" "$OUT" || fail=1
else
  echo "[build_site] 주의: node 가 없어 참조 확인(check_site.js)을 건너뜀" >&2
fi
if [ "$fail" -ne 0 ]; then echo "[build_site] 실패 — 올리지 않습니다" >&2; exit 1; fi
echo "[build_site] ok — $(find "$OUT" -type f | wc -l) 개 파일, $(du -sh "$OUT" | cut -f1)"
