@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24, then start again.
 pause
 exit /b 1
)
if not exist "dist\index.html" (
 echo Extract the entire ZIP first using Extract All.
 pause
 exit /b 1
)
node server\ready.mjs
pause
