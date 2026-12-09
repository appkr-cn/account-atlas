@echo off
title Account Atlas - Dev Server
cd /d "%~dp0vue-app"
echo [Dev] 开发模式启动中，改代码自动热更新，不需要构建。
echo [Dev] 地址 http://127.0.0.1:8765/
echo.
where npm >nul 2>nul
if %errorlevel%==0 (
  call npm run dev
) else (
  call "C:\Users\Administrator\WorkBuddy\binaries\node\versions\22.23.4-6\node.exe" "C:\Users\Administrator\WorkBuddy\binaries\node\versions\22.23.4-6\node_modules\npm\bin\npm-cli.js" run dev
)
echo.
echo Dev server stopped. Press any key to close.
pause >nul
