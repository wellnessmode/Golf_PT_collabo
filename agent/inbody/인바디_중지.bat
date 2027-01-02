@echo off
title 인바디 자동 업로드 - 중지
REM 이 프로그램만 멈춥니다 (다른 Node 프로그램은 건드리지 않음)
echo.
echo  멈추는 중입니다. 30초쯤 걸릴 수 있습니다. 창을 닫지 말고 기다리세요...
echo.
cscript //nologo "%~dp0start-hidden.vbs" /stop
if errorlevel 1 goto still
echo  [완료] 멈췄습니다.
echo.
echo  다시 켜려면 인바디_설치_자동시작 을 더블클릭하세요. PC 를 다시 켜도 저절로 켜집니다.
echo  PC 를 켤 때 켜지지 않게 하려면 시작프로그램 폴더의 GolfPT-InBody 바로가기를 지우세요.
echo.
pause
exit /b 0

:still
echo  [오류] 아직 멈추지 않았습니다. PC 를 다시 시작한 뒤 이 파일을 한 번 더 누르세요.
echo.
pause
exit /b 1
