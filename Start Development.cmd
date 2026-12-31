@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Please install Node.js 24 first.
 pause
 exit /b 1
)
if not exist node_modules\vite\package.json (
 call npm ci
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
node server\setup.mjs --if-missing
call npm run dev
pause
