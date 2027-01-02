@echo off
title 인바디 - 기존 측정 앱에 넣기
cd /d "%~dp0"
echo.
echo  ========================================================
echo    기존 인바디 측정을 피티앤골프 앱 회원 기록에 넣기
echo  ========================================================
echo   번호와 이름이 둘 다 같은 회원에게만 넣습니다.
echo   못 찾은 측정은 건너뜁니다(대기함으로 보내지 않음).
echo   여러 번 실행해도 같은 측정을 두 번 넣지 않습니다.
echo.
echo   기본: config.json 의 CSV 폴더. 다른 폴더나 파일은
echo   이 파일 위에 끌어다 놓으면 그것을 읽습니다.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo  [오류] Node.js 가 설치되어 있지 않습니다.
  pause
  exit /b
)
if not exist "%~dp0config.json" (
  echo  [오류] config.json 이 없습니다. 인바디_설치_자동시작.bat 을 먼저 실행하세요.
  pause
  exit /b
)

echo  1단계: 넣을 수 있는 측정을 세는 중 (아직 넣지 않음)...
echo.
node "%~dp0inbody-agent.js" --backfill-check %*
if errorlevel 1 (
  echo.
  echo  [오류] 확인하지 못했습니다. 위 내용을 확인하세요.
  pause
  exit /b
)
echo.
echo  위 숫자대로 넣으려면 아무 키나 누르세요. 그만두려면 이 창을 닫으세요.
pause >nul
echo.
echo  2단계: 넣는 중...
echo.
node "%~dp0inbody-agent.js" --backfill %*
echo.
echo  끝났습니다. 기록은 inbody-agent.log 에도 남습니다.
pause
