#!/usr/bin/env bash
# 작은 파일(화면 그림 등)을 GitHub Actions 작업 기록에 글자로 찍는다. 기록에서 다시 꺼내는 것은 fromlog.py.
#   쓰는 법: bash native/tools/logfile.sh <파일> [기록에 남길 이름]
set -euo pipefail
f="$1"; n="${2:-$(basename "$f")}"
echo "NGFILE-BEGIN $n $(wc -c < "$f" | tr -d ' ')"
base64 < "$f" | tr -d '\n' | fold -w 900; echo
echo "NGFILE-END $n"
