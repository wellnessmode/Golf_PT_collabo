@echo off
title 인바디 자동 업로드 - 자동시작 설치
echo.
echo  ========================================================
echo    피티앤골프 인바디 자동 업로드 - 자동시작 설치
echo  ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo  [오류] Node.js 가 설치되어 있지 않습니다.
  echo         https://nodejs.org 에서 LTS 버전 설치 후 다시 실행하세요.
  echo.
  pause
  exit /b
)

if not exist "%~dp0config.json" (
  echo  [주의] config.json 이 없습니다.
  echo         config.sample.json 을 config.json 으로 복사하고 내용을 채워주세요.
  echo.
  pause
  exit /b
)

set "NODEPATH="
for /f "delims=" %%i in ('where node 2^>nul') do if not defined NODEPATH set "NODEPATH=%%i"
if defined NODEPATH (>"%~dp0node-path.txt" echo %NODEPATH%)

set "VBS=%~dp0start-hidden.vbs"
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "LNK=%STARTUP%\GolfPT-InBody.lnk"

powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%LNK%'); $s.TargetPath='wscript.exe'; $s.Arguments='\"%VBS%\"'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $s.Description='Golf PT InBody Agent'; $s.Save()"

if exist "%LNK%" (
  echo  [완료] PC 를 켤 때마다 자동으로 실행됩니다.
) else (
  echo  [오류] 시작프로그램 바로가기를 만들지 못했습니다.
  pause
  exit /b
)

echo  지금 바로 실행합니다...
start "" wscript.exe "%VBS%"
echo.
echo  기록은 이 폴더의 inbody-agent.log 에서 볼 수 있습니다.
echo.
pause
