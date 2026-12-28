# Installs (or updates) the Hilitr YouTube import helper on this computer, for the current Windows user.
#
#   1. Extract the whole ZIP (not just one file).
#   2. Double-click "Install Hilitr YouTube Helper.cmd" (or, from PowerShell:
#      powershell -ExecutionPolicy Bypass -File install-on-new-device.ps1).
#
# What it does, in order:
#   1. Downloads private copies of Python, Node.js, yt-dlp and ffmpeg (about 85 MB) and checks each file.
#   2. Stops an older copy of this helper, if one is running.
#   3. Unpacks everything into %LOCALAPPDATA%\Hilitr\youtube-helper and starts each program once to check it.
#   4. Adds a silent Startup-folder entry.
#   5. Starts the helper and checks that it answers on 127.0.0.1:47831.
#
# Nothing is installed into Windows, so it needs no administrator rights and no winget.
# It never asks for a password or a server secret. To remove it, run "Uninstall Hilitr YouTube Helper.cmd".

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$Here = $PSScriptRoot

$RuntimeFiles = @(
    "youtube_helper.py",
    "local_bridge.py",
    "run-youtube-helper-forever.ps1",
    "helper-common.ps1",
    "helper-runtime.ps1",
    "uninstall-helper.ps1",
    "Uninstall Hilitr YouTube Helper.cmd",
    "README.txt"
)

function Copy-RuntimeFiles([string]$installDir) {
    New-Item -ItemType Directory -Force -Path $installDir | Out-Null
    foreach ($name in $RuntimeFiles) {
        $source = Join-Path $Here $name
        $target = Join-Path $installDir $name
        if ($source -ne $target) { Copy-Item -LiteralPath $source -Destination $target -Force }
    }
}

# Unicode on purpose: the folder is under the user's profile, whose name may contain non-English letters.
function Write-StartupEntry([string]$runnerPath) {
    $vbsPath = Get-StartupEntryPath
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $vbsPath) | Out-Null
    @"
' Silently starts the Hilitr YouTube import helper at login, with no visible window, and keeps it running.
' To remove it, run "Uninstall Hilitr YouTube Helper.cmd".
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "powershell.exe -ExecutionPolicy Bypass -NoProfile -WindowStyle Hidden -File ""$runnerPath""", 0, False
"@ | Set-Content -LiteralPath $vbsPath -Encoding Unicode
    return $vbsPath
}

function Wait-ForHelper {
    for ($attempt = 1; $attempt -le 20; $attempt++) {
        if (Test-HelperAnswers) { return $true }
        Start-Sleep -Seconds 2
    }
    return $false
}

# The end of the helper's own log, shown on screen so that one screenshot says what went wrong.
function Show-HelperLog([string]$installDir) {
    foreach ($name in "run-youtube-helper.log", "run-youtube-helper.log.err") {
        $path = Join-Path $installDir $name
        if (Test-Path -LiteralPath $path) {
            Write-Host ""
            Write-Host "--- $name"
            Get-Content -LiteralPath $path -Tail 8 | Out-Host
        }
    }
}

function Invoke-Install {
    Write-Host ""
    Write-Host "Hilitr YouTube Helper - installer"
    Write-Host "This downloads about 85 MB and usually takes a few minutes. Please leave this window open."
    if ($env:PROCESSOR_ARCHITECTURE -eq "x86" -and -not $env:PROCESSOR_ARCHITEW6432) {
        throw "This computer runs 32-bit Windows, which the helper does not support."
    }
    $installDir = Get-InstallDir
    $downloadDir = Join-Path $installDir "downloads"

    Write-Host ""
    Write-Host "Step 1 of 5: Downloading what the helper needs"
    $files = Get-HelperDownloads $downloadDir

    Write-Host ""
    Write-Host "Step 2 of 5: Stopping an older copy of the helper, if one is running"
    Stop-HilitrHelper (Get-PreviousRunnerPath)
    if (Test-PortInUse) {
        throw "Another program is already using port $HelperPort on this computer. Restart your computer, then run this installer again."
    }

    Write-Host ""
    Write-Host "Step 3 of 5: Unpacking and checking"
    Copy-RuntimeFiles $installDir
    $paths = New-HelperRuntime $files $installDir
    Test-HelperRuntime $paths

    Write-Host ""
    Write-Host "Step 4 of 5: Setting the helper to start when you log in"
    $paths | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $installDir "helper-paths.json") -Encoding UTF8
    $vbsPath = Write-StartupEntry (Join-Path $installDir $RunnerFileName)

    Write-Host ""
    Write-Host "Step 5 of 5: Starting the helper and checking that it answers (can take a minute or two)"
    Start-Process -FilePath "wscript.exe" -ArgumentList """$vbsPath""" -WorkingDirectory $installDir
    if (-not (Wait-ForHelper)) {
        Show-HelperLog $installDir
        throw "Everything was copied, but the helper is not answering on port $HelperPort yet. Restart your computer and try a YouTube link. If it still does not work, send us a picture of this window."
    }
    Remove-Item -LiteralPath $downloadDir -Recurse -Force

    Write-Host ""
    Write-Host "Done. The helper is running and will start by itself each time you log in." -ForegroundColor Green
    Write-Host "Installed in: $installDir"
    Write-Host "You can now delete the downloaded ZIP and the extracted folder."
    Write-Host "To remove the helper later, run ""Uninstall Hilitr YouTube Helper.cmd"" from the folder above."
}

$missing = @(($RuntimeFiles) | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Here $_)) })
if ($missing.Count -gt 0) {
    Write-Host ""
    Write-Host "NOT INSTALLED. Extract all first." -ForegroundColor Red
    Write-Host "Some files are missing next to the installer: $($missing -join ', ')"
    Write-Host "Right-click the downloaded ZIP, choose ""Extract All"", then run the installer from the new folder."
    exit 1
}

. (Join-Path $Here "helper-common.ps1")
. (Join-Path $Here "helper-runtime.ps1")

try {
    Invoke-Install
    exit 0
} catch {
    Write-Host ""
    Write-Host "NOT INSTALLED." -ForegroundColor Red
    Write-Host $_.Exception.Message
    exit 1
}
