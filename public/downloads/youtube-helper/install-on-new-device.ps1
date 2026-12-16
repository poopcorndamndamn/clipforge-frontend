# One-time setup for the Hilitr YouTube import helper on a NEW computer (not the one it was already set up on).
#
#   1. Copy this whole "laptop" folder onto the new computer (a zip, a USB drive, OneDrive -- any way you like).
#   2. Open PowerShell in that folder and run:
#        powershell -ExecutionPolicy Bypass -File install-on-new-device.ps1
#
# What it does, in order:
#   1. Checks for Python, Node.js and ffmpeg on PATH. Installs whichever are missing via winget (Windows' own
#      package manager, already on Windows 10/11) -- printing each command before it runs it. If winget itself
#      isn't available, it stops and tells you exactly what to install by hand instead.
#   2. Installs yt-dlp and its PO-token plugin (yt-dlp-ejs) for this user with pip -- no admin rights needed.
#   3. Adds a silent Startup-folder entry (same mechanism already used on the first laptop: a .vbs that launches
#      run-youtube-helper-forever.ps1, which restarts the helper if it ever exits) so it starts automatically at
#      login from now on.
#   4. Starts it immediately so you can try a YouTube import right away without rebooting first.
#
# This never touches the AWS/server side of things and never asks for any server secret: it only sets up the
# on-device bridge (127.0.0.1:47831), which downloads straight from YouTube to THIS computer and costs nothing on
# AWS or Vercel while idle. It is entirely optional -- see https://clipforge-frontend-woad.vercel.app/local-helper
# for what it does and why, and uninstalling: just delete the "Hilitr YouTube Helper.vbs" shortcut from
# shell:startup and end its python.exe task, there is nothing else to clean up.

$ErrorActionPreference = "Stop"
$Here = $PSScriptRoot

function Test-OnPath([string]$cmd) {
    $null -ne (Get-Command $cmd -ErrorAction SilentlyContinue)
}

function Install-WithWinget([string]$id, [string]$what) {
    if (-not (Test-OnPath "winget")) {
        throw "winget isn't available, so $what can't be installed automatically. Install it yourself, then re-run this script."
    }
    Write-Host "Installing $what (winget install --id $id) ..."
    winget install --id $id --silent --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { throw "winget could not install $what. Install it yourself, then re-run this script." }
}

Write-Host "=== Checking Python, Node.js and ffmpeg ==="
if (-not (Test-OnPath "python")) { Install-WithWinget "Python.Python.3.12" "Python" }
if (-not (Test-OnPath "node")) { Install-WithWinget "OpenJS.NodeJS.LTS" "Node.js (YouTube needs it to extract videos)" }
if (-not (Test-OnPath "ffmpeg")) { Install-WithWinget "Gyan.FFmpeg" "ffmpeg (needed to merge the downloaded video and audio)" }

# A PATH change from winget needs a fresh PATH read in this same session before the newly installed commands work.
$env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")

foreach ($cmd in "python", "node", "ffmpeg") {
    if (-not (Test-OnPath $cmd)) {
        throw "$cmd still isn't on PATH after installing it. Close and reopen PowerShell (so it picks up the new PATH), then re-run this script."
    }
}

Write-Host "=== Installing yt-dlp (and its PO-token plugin) for this user ==="
python -m pip install --user --upgrade "yt-dlp==2026.12.12" "yt-dlp-ejs==0.9.0"
if ($LASTEXITCODE -ne 0) { throw "pip install failed. Check the error above." }

Write-Host "=== Setting up auto-start at login ==="
$StartupDir = [Environment]::GetFolderPath("Startup")
$VbsPath = Join-Path $StartupDir "Hilitr YouTube Helper.vbs"
$RunnerPath = Join-Path $Here "run-youtube-helper-forever.ps1"
if (-not (Test-Path $RunnerPath)) { throw "run-youtube-helper-forever.ps1 is missing from this folder -- copy the whole 'laptop' folder, not just this script." }

@"
' Silently starts the Hilitr YouTube import helper at login, with no visible window, and keeps it running
' (auto-restarts on crash via run-youtube-helper-forever.ps1). So YouTube link imports on
' clipforge-frontend-woad.vercel.app work on this computer without going through the server at all.
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "powershell.exe -ExecutionPolicy Bypass -NoProfile -WindowStyle Hidden -File ""$RunnerPath""", 0, False
"@ | Set-Content -Path $VbsPath -Encoding ASCII

Write-Host "Startup entry written: $VbsPath"

Write-Host "=== Starting the helper now ==="
Start-Process wscript.exe -ArgumentList """$VbsPath""" -WindowStyle Hidden
Start-Sleep -Seconds 3

$listening = Test-NetConnection -ComputerName 127.0.0.1 -Port 47831 -WarningAction SilentlyContinue -InformationLevel Quiet
if ($listening) {
    Write-Host ""
    Write-Host "Done. The helper is running and will auto-start at every login from now on." -ForegroundColor Green
    Write-Host "Try pasting a YouTube link on this computer at clipforge-frontend-woad.vercel.app -- it should now download here instead of going through the server."
} else {
    Write-Host ""
    Write-Host "The Startup entry is set up, but the helper isn't answering on port 47831 yet." -ForegroundColor Yellow
    Write-Host "Log file to check: $(Join-Path $Here 'run-youtube-helper.log')"
    Write-Host "It will also start fresh the next time you log in, even if this check didn't catch it yet."
}
