@echo off
title 인바디 자동 업로드 - 자동시작 설치
echo.
echo  ========================================================
echo    내셔널짐 인바디 자동 업로드 - 자동시작 설치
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
  copy /y "%~dp0config.sample.json" "%~dp0config.json" >nul
  echo  config.json 을 만들었습니다. CSV 폴더는 config.json 의 watchDir 입니다.
)
if exist "%~dp0config.pt.sample.json" if not exist "%~dp0config.pt.json" (
  copy /y "%~dp0config.pt.sample.json" "%~dp0config.pt.json" >nul
  echo  config.pt.json 을 만들었습니다. PT 앱으로도 보냅니다.
)
if not exist "%~dp0config.json" (
  echo  [오류] config.json 을 만들지 못했습니다.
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
echo  PT 앱 연결 코드는 잠시 뒤 이 폴더의 PT앱_인바디_연결코드.txt 에 생깁니다.
echo.
pause
