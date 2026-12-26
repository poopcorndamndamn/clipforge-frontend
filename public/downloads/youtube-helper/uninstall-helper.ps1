# Removes the Hilitr YouTube helper for the current Windows user: the Startup entry, the running helper and its folder.
# Python, Node.js, ffmpeg and yt-dlp stay installed, because other programs may use them.

$ErrorActionPreference = "Stop"
$Here = $PSScriptRoot

# Deletes the install folder, and only that folder. Downloads kept by the helper are inside it and go too.
function Remove-InstallDir([string]$installDir) {
    if (-not (Test-Path -LiteralPath $installDir)) {
        Write-Host "  There is no helper folder to delete."
        return
    }
    $folder = Get-Item -LiteralPath $installDir -Force
    if ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "$installDir is a link to another folder, so it was left alone. Check it and delete it yourself."
    }
    for ($attempt = 1; $attempt -le 5; $attempt++) {
        try {
            Remove-Item -LiteralPath $installDir -Recurse -Force
        } catch {
            Write-Verbose "Delete attempt $attempt failed: $($_.Exception.Message)"
        }
        if (-not (Test-Path -LiteralPath $installDir)) { break }
        Start-Sleep -Seconds 1
    }
    if (Test-Path -LiteralPath $installDir) {
        throw "Some files in $installDir are still in use. Restart your computer, then delete that folder."
    }
    Write-Host "  Deleted $installDir"
    $parent = Split-Path -Parent $installDir
    if (-not (Get-ChildItem -LiteralPath $parent -Force)) { Remove-Item -LiteralPath $parent -Force }
}

function Invoke-Uninstall {
    Write-Host ""
    Write-Host "Hilitr YouTube Helper - uninstaller"
    $installDir = Get-InstallDir
    $previousRunner = Get-PreviousRunnerPath

    Write-Host ""
    Write-Host "Step 1 of 3: Removing the start-at-login entry"
    $vbsPath = Get-StartupEntryPath
    if (Test-Path -LiteralPath $vbsPath) {
        Remove-Item -LiteralPath $vbsPath -Force
        Write-Host "  Removed $vbsPath"
    } else {
        Write-Host "  There was no start-at-login entry."
    }

    Write-Host ""
    Write-Host "Step 2 of 3: Stopping the helper"
    Stop-HilitrHelper $previousRunner

    Write-Host ""
    Write-Host "Step 3 of 3: Deleting the helper folder"
    Remove-InstallDir $installDir

    Write-Host ""
    Write-Host "Done. The Hilitr YouTube Helper is removed." -ForegroundColor Green
    Write-Host "Python, Node.js, ffmpeg and yt-dlp are still installed, because other programs may use them."
    Write-Host "Remove them from Windows Settings if you do not want them."
}

if (-not (Test-Path -LiteralPath (Join-Path $Here "helper-common.ps1"))) {
    Write-Host ""
    Write-Host "NOT REMOVED. Extract all first." -ForegroundColor Red
    Write-Host "Right-click the downloaded ZIP, choose ""Extract All"", then run the uninstaller from the new folder."
    exit 1
}

. (Join-Path $Here "helper-common.ps1")

try {
    Invoke-Uninstall
    exit 0
} catch {
    Write-Host ""
    Write-Host "NOT FULLY REMOVED." -ForegroundColor Red
    Write-Host $_.Exception.Message
    exit 1
}
