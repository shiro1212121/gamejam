@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-game.ps1" -Editor
if errorlevel 1 (
  echo.
  echo Startup failed. Press any key to close...
  pause >nul
)
