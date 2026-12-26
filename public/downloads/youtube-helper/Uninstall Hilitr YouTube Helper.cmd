@echo off
setlocal
title Hilitr YouTube Helper - Uninstall
set "HERE=%~dp0"
if not exist "%HERE%uninstall-helper.ps1" goto notextracted
if not exist "%HERE%helper-common.ps1" goto notextracted
rem Leave the helper folder, so that it can be deleted. This file may itself be inside it: "(goto)" ends the
rem batch file first and the rest of that line, already read, still runs, so nothing looks for the deleted file.
rem It also returns to the starting directory, which is why the "cd" has to come after it.
(goto) 2>nul & cd /d "%SystemRoot%" & powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HERE%uninstall-helper.ps1" & echo. & echo Press any key to close this window. & pause >nul

:notextracted
echo.
echo   Extract all first.
echo.
echo   Right-click the downloaded hilitr-youtube-helper.zip, choose "Extract All",
echo   then run "Uninstall Hilitr YouTube Helper.cmd" from the new folder.
echo.
echo Press any key to close this window.
pause >nul
exit /b 1
