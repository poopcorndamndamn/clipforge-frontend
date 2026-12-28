@echo off
setlocal
title Hilitr YouTube Helper - Install
rem Double-clicking inside a ZIP copies only this one file to a temporary folder, so the others are checked first.
if not exist "%~dp0install-on-new-device.ps1" goto notextracted
if not exist "%~dp0helper-common.ps1" goto notextracted
if not exist "%~dp0helper-runtime.ps1" goto notextracted
if not exist "%~dp0youtube_helper.py" goto notextracted
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-on-new-device.ps1"
set "RESULT=%errorlevel%"
echo.
echo Press any key to close this window.
pause >nul
exit /b %RESULT%

:notextracted
echo.
echo   Extract all first.
echo.
echo   This installer is still inside the ZIP, or some files are missing.
echo   1. Close this window.
echo   2. Right-click the downloaded hilitr-youtube-helper.zip and choose "Extract All".
echo   3. Open the new folder and run "Install Hilitr YouTube Helper.cmd" again.
echo.
echo Press any key to close this window.
pause >nul
exit /b 1
