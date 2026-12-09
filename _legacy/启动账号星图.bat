@echo off
title Account Atlas - Production Server
cd /d "%~dp0vue-app"

if not exist "dist\index.html" (
  echo [Prod] 没有构建产物，先构建一次...
  call npm run build
)

where node >nul 2>nul
if %errorlevel%==0 (
  node serve.mjs
) else (
  "C:\Users\Administrator\.workbuddy\binaries\node\versions\22.23.4-6\node.exe" serve.mjs
)

echo.
echo Server stopped. Press any key to close.
pause >nul
