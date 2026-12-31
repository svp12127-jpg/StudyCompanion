@echo off
setlocal
cd /d "%~dp0"
if not exist node_modules\vite\package.json (
 call npm ci
 if errorlevel 1 goto fail
)
if not exist dist\index.html (
 call npm run build
 if errorlevel 1 goto fail
)
node server\setup.mjs --if-missing
node server\desktop.mjs
:fail
pause
