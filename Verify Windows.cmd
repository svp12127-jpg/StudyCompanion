@echo off
setlocal
cd /d "%~dp0" || exit /b 1
ver
call node --version || exit /b 1
call npm --version || exit /b 1
call npm ci || exit /b 1
call npm test
set "testResult=%errorlevel%"
call npm run lint
set "lintResult=%errorlevel%"
call npm run build
set "buildResult=%errorlevel%"
echo Exit codes - tests %testResult%, lint %lintResult%, build %buildResult%
if not "%testResult%"=="0" exit /b 1
if not "%lintResult%"=="0" exit /b 1
if not "%buildResult%"=="0" exit /b 1
exit /b 0
