#!/usr/bin/env bash
# 그레이들을 부른다. 라이브러리를 받아 오는 곳이 잠깐 거절하면(429 따위) 조금 쉬고 다시 한다. 글이 틀렸거나 시험이 실패한 것은 다시 하지 않는다.
log=$(mktemp)
for wait in 30 60 120 0; do
  gradle "$@" --console=plain 2>&1 | tee "$log"; r=${PIPESTATUS[0]}
  [ "$r" = 0 ] && exit 0
  grep -qE "Could not (GET|HEAD) |Received status code (429|5[0-9][0-9])|Read timed out|Connection reset" "$log" || exit "$r"
  [ "$wait" = 0 ] || { echo "-- 라이브러리를 받지 못함. ${wait}초 뒤 다시"; sleep "$wait"; }
done
exit "$r"
