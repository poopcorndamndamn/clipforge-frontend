@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-on-new-device.ps1"
echo.
echo Press any key to close this window.
pause >nul
