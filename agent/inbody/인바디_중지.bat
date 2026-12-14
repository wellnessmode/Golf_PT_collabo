@echo off
title 인바디 자동 업로드 - 중지
REM 이 프로그램만 멈춥니다 (다른 Node 프로그램은 건드리지 않음)
type nul > "%~dp0agent.stop"
echo.
echo  중지 요청을 남겼습니다. 30초 안에 멈춥니다.
echo  다시 켜려면 start-hidden.vbs 를 더블클릭하세요.
echo  PC 켤 때 자동 실행도 끄려면 시작프로그램 폴더의 GolfPT-InBody 바로가기를 지우세요.
echo.
pause
