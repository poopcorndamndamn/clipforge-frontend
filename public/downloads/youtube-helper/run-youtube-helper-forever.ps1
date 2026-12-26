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
# run-youtube-helper.log beside this script; it is emptied when it passes 1 MB.
# To stop and remove it: run "Uninstall Hilitr YouTube Helper.cmd".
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

function Write-Log([string]$message) {
    $current = Get-Item -LiteralPath $LogFile -ErrorAction SilentlyContinue
    if ($current -and $current.Length -gt 1MB) { Remove-Item -LiteralPath $LogFile -Force }
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $message" | Add-Content -LiteralPath $LogFile
}

# The installer records the programs it verified, so a different or broken "python" on PATH is never picked up.
try {
    $paths = Get-Content -LiteralPath (Join-Path $PSScriptRoot "helper-paths.json") -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json
} catch {
    Write-Log "cannot read helper-paths.json ($($_.Exception.Message)). Run the installer again."
    exit 1
}
if (-not $paths.python -or -not (Test-Path -LiteralPath $paths.python)) {
    Write-Log "Python is no longer at '$($paths.python)'. Run the installer again."
    exit 1
}
# Node goes in last so that it ends up first: an older node.exe beside ffmpeg must not win.
foreach ($tool in $paths.ffmpeg, $paths.node) {
    if ($tool) { $env:Path = (Split-Path -Parent $tool) + ";" + $env:Path }
}

# Start-Process joins arguments with spaces without quoting them, so paths are quoted here.
$HelperScript = Join-Path $PSScriptRoot "youtube_helper.py"
$HelperArgs = @("""$HelperScript""", "--work", """$WorkDir""")

while ($true) {
    Write-Log "starting on-device bridge (local only; no server job queue is used)"
    $p = Start-Process -FilePath $paths.python -ArgumentList $HelperArgs -WorkingDirectory $PSScriptRoot `
        -WindowStyle Hidden -PassThru -Wait `
        -RedirectStandardOutput "$LogFile.out" -RedirectStandardError "$LogFile.err"
    Get-Content -LiteralPath "$LogFile.out", "$LogFile.err" -ErrorAction SilentlyContinue | Add-Content -LiteralPath $LogFile
    Write-Log "bridge exited (code $($p.ExitCode)), restarting in 5s"
    Start-Sleep -Seconds 5
}
