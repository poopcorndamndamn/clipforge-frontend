# Keeps the Hilitr YouTube on-device bridge listening at all times, so a YouTube link pasted in THIS computer's
# browser always has somewhere to download to -- without polling any server job queue for OTHER people's imports.
# That queue-polling mode is a separate, owner-only thing this script deliberately never turns on.
#
# While idle this makes zero network calls and uses negligible CPU/memory: it is only a listener on
# 127.0.0.1:47831, woken when the browser asks it to download something. Nothing here runs on, or costs, AWS or
# Vercel -- the download itself goes straight from YouTube to this computer; only the finished video's title/size/
# duration (never the video) is later sent to the server, same as any other upload's metadata.
#
# Restarts the bridge if it ever exits (crash, YouTube hiccup, update). Started silently at login by the
# Startup-folder entry ("Hilitr YouTube Helper.vbs") that install-on-new-device.ps1 writes. Logs to
# run-youtube-helper.log beside this script; delete that file any time, it is just rotated in-place.
# To stop for good: End Task its python.exe in Task Manager, and remove the .vbs from shell:startup.
#
# Uses Start-Process (raw OS-level output redirection) rather than piping youtube_helper.py's streams through
# PowerShell directly: it logs routine lines to stderr, and PowerShell wraps a piped-through native-process stderr
# line as a NativeCommandError -- fatal under $ErrorActionPreference = "Stop".

$ErrorActionPreference = "Continue"
Remove-Item Env:\CLIPFORGE_HELPER_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:\CLIPFORGE_HELPER_URL -ErrorAction SilentlyContinue

$LogFile = Join-Path $PSScriptRoot "run-youtube-helper.log"
$WorkDir = Join-Path $env:LOCALAPPDATA "Hilitr\youtube-helper"
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null

while ($true) {
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') starting on-device bridge (local only; no server job queue is used)" | Add-Content -Path $LogFile
    $p = Start-Process -FilePath "python" `
        -ArgumentList @((Join-Path $PSScriptRoot "youtube_helper.py"), "--work", $WorkDir) `
        -WindowStyle Hidden -PassThru -Wait `
        -RedirectStandardOutput "$LogFile.out" -RedirectStandardError "$LogFile.err"
    Get-Content "$LogFile.out", "$LogFile.err" -ErrorAction SilentlyContinue | Add-Content -Path $LogFile
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') bridge exited (code $($p.ExitCode)), restarting in 5s" | Add-Content -Path $LogFile
    Start-Sleep -Seconds 5
}
