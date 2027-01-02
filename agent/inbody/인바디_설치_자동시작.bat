@echo off
title 인바디 자동 업로드 - 설치
cd /d "%~dp0"
echo.
echo  ========================================================
echo    내셔널짐 인바디 자동 업로드 - 설치
echo  ========================================================
echo.

if not exist "%~dp0inbody-agent.js" (
  echo  [오류] 압축을 먼저 푼 다음, 푼 폴더에서 다시 실행하세요.
  echo.
  pause
  exit /b 1
)

set "NODEPATH="
for /f "delims=" %%i in ('where node 2^>nul') do if not defined NODEPATH set "NODEPATH=%%i"
if not defined NODEPATH if exist "%ProgramFiles%\nodejs\node.exe" set "NODEPATH=%ProgramFiles%\nodejs\node.exe"
if not defined NODEPATH (
  echo  [오류] Node.js 가 설치되어 있지 않습니다.
  echo         https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  echo.
  pause
  exit /b 1
)
>"%~dp0node-path.txt" echo %NODEPATH%

REM --- 처음 설치할 때만 지점을 묻는다 (config.json 이 있으면 그대로 둠) ---
if exist "%~dp0config.json" goto have
echo  어느 지점 PC 입니까?
echo.
echo    1 = 1호점 피티샵       PT 수업일지 앱으로 보냅니다.
echo    3 = 3호점 피티앤골프   피티앤골프 앱과 PT 수업일지 앱으로 보냅니다.
echo.
choice /c 13 /n /m "  1 또는 3 을 누르세요: "
if errorlevel 3 goto nocfg
if errorlevel 2 goto golf
if errorlevel 1 goto shop
goto nocfg
:shop
copy /y "%~dp0config.pt-shop.sample.json" "%~dp0config.json" >nul
goto have
:golf
copy /y "%~dp0config.sample.json" "%~dp0config.json" >nul
:have
if not exist "%~dp0config.json" goto nocfg
REM --- 골프 앱 설정만 있던 PC 에는 PT 앱 설정을 더한다. 1호점 설정에는 이미 들어 있다 ---
findstr /c:"PT_INBOX" "%~dp0config.json" >nul 2>nul
if errorlevel 1 if not exist "%~dp0config.pt.json" copy /y "%~dp0config.pt.sample.json" "%~dp0config.pt.json" >nul

set "VBS=%~dp0start-hidden.vbs"
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "LNK=%STARTUP%\GolfPT-InBody.lnk"

powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%LNK%'); $s.TargetPath='wscript.exe'; $s.Arguments='\"%VBS%\"'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $s.Description='Golf PT InBody Agent'; $s.Save()"

if not exist "%LNK%" (
  echo  [오류] 시작프로그램 바로가기를 만들지 못했습니다. 이 창을 사진으로 보내 주세요.
  echo.
  pause
  exit /b 1
)

REM --- 켠다. 먼저 돌던 것이 있으면 start-hidden.vbs 가 멈춘 뒤 새것 하나만 켠다 ---
echo.
echo  켜는 중입니다. 1분쯤 걸릴 수 있습니다. 창을 닫지 말고 기다리세요...
del "%~dp0agent.on" >nul 2>nul
start "" wscript.exe "%VBS%"
set N=0
:wait
ping -n 3 127.0.0.1 >nul
if exist "%~dp0agent.on" goto on
set /a N+=1
if %N% LSS 50 goto wait
echo.
echo  [오류] 켜지지 않았습니다. PC 를 다시 시작하면 저절로 켜집니다.
echo         다시 시작해도 안 되면 이 창을 사진으로 보내 주세요.
echo.
"%NODEPATH%" "%~dp0inbody-agent.js" --check
echo.
pause
exit /b 1

:on
echo.
echo  [완료] 켜졌습니다. PC 를 켤 때마다 저절로 켜집니다.
echo.
"%NODEPATH%" "%~dp0inbody-agent.js" --check
echo.
"%NODEPATH%" "%~dp0inbody-agent.js" --code
if errorlevel 1 goto done
echo  PT 앱 연결 코드를 메모장으로 엽니다.
echo  NGIB1. 로 시작하는 한 줄을 복사해 PT 앱의 설정, 인바디 자동 받기에 붙여 넣고 연결을 누르세요.
echo  지점마다 한 번만 하면 됩니다. 이미 연결했으면 메모장을 닫으세요.
for %%f in ("%~dp0PT*.txt") do start "" notepad.exe "%%f"
echo.
:done
pause
exit /b 0

:nocfg
echo.
echo  [오류] 설정 파일 config.json 을 만들지 못했습니다. 이 창을 사진으로 보내 주세요.
echo.
pause
exit /b 1
