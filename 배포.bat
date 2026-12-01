@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo ===== 음료 R^&D 배포 =====
echo.

echo [1/4] GitHub에서 최신 파일 받는 중 (git pull)
where git > nul 2>&1
if errorlevel 1 (
  echo   Git이 설치되어 있지 않습니다. git-scm.com 에서 설치 후 다시 실행하세요.
  goto :fail
)
rem 다른 브랜치에 있어도 항상 main을 받음
git checkout -q main
if errorlevel 1 (
  echo   main 브랜치로 바꾸지 못했습니다. 이 폴더에서 고친 파일이 있으면 Claude에게 화면을 캡처해 보내 주세요.
  goto :fail
)
git pull --ff-only origin main
if errorlevel 1 (
  echo   최신 파일 받기 실패. 이 폴더에서 직접 고친 파일이 있거나 인터넷 연결 문제입니다.
  echo   배포를 멈춥니다. 화면을 캡처해 Claude에게 보여 주세요.
  goto :fail
)
for /f "delims=" %%v in ('findstr /c:"VERSION: '" Config.js') do echo   서버 %%v
echo.

echo [2/4] 폴더 코드를 편집기에 올리는 중 (clasp push)
call clasp push -f
if errorlevel 1 goto :fail
echo.

echo [3/4] 같은 주소로 새 버전 배포 (clasp deploy)
set "DID="
for /f "tokens=2" %%a in ('call clasp deployments ^| findstr "AKfy" ^| findstr /v "@HEAD"') do set "DID=%%a"
if not defined DID (
  echo   기존 배포가 없습니다. 웹 화면이 생긴 뒤 편집기에서 [배포] - 새 배포 - 웹 앱을 한 번만 하세요. 코드는 [2/4]에서 이미 올라갔습니다.
  goto :fail
)
set "DESC="
set /p DESC=배포 설명 (영문/숫자, 그냥 엔터 = 날짜): 
if not defined DESC set "DESC=update %date%"
call clasp deploy -i %DID% -d "%DESC%"
if errorlevel 1 goto :fail
echo.

echo [4/4] 현재 배포 목록
call clasp deployments
echo.
echo 완료. 사이트에서 Ctrl+Shift+R 후 상단 버전을 확인하세요.
pause
exit /b 0

:fail
echo.
echo 배포하지 못했습니다.
pause
exit /b 1
