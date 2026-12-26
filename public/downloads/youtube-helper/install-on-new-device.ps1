# Installs (or updates) the Hilitr YouTube import helper on this computer, for the current Windows user.
#
#   1. Extract the whole ZIP (not just one file).
#   2. Double-click "Install Hilitr YouTube Helper.cmd" (or, from PowerShell:
#      powershell -ExecutionPolicy Bypass -File install-on-new-device.ps1).
#
# What it does, in order:
#   1. Looks for Python 3.11 or newer, Node.js 22 or newer and ffmpeg, and actually runs each one to be sure it works
#      (a clean Windows PC has a "python" on PATH that only opens the Microsoft Store). What is missing is installed with
#      winget, Windows' own package manager.
#   2. Stops an older copy of this helper, if one is running.
#   3. Installs yt-dlp and yt-dlp-ejs for this user with pip -- no admin rights needed.
#   4. Copies the helper to %LOCALAPPDATA%\Hilitr\youtube-helper, so the downloaded folder can be deleted afterwards.
#   5. Adds a silent Startup-folder entry, starts the helper and checks that it answers on 127.0.0.1:47831.
#
# It never asks for a password or a server secret. To remove it, run "Uninstall Hilitr YouTube Helper.cmd".

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$Here = $PSScriptRoot

$RuntimeFiles = @(
    "youtube_helper.py",
    "local_bridge.py",
    "run-youtube-helper-forever.ps1",
    "helper-common.ps1",
    "uninstall-helper.ps1",
    "Uninstall Hilitr YouTube Helper.cmd",
    "README.txt"
)

# The pinned yt-dlp needs Python 3.11 or newer and, for YouTube's scripts, Node.js 22 or newer.
$MinPythonMinor = 11
$MinNodeMajor = 22
$Packages = @("yt-dlp==2026.12.12", "yt-dlp-ejs==0.9.0")

# Run by each Python candidate. It may not contain double quotes (Windows PowerShell drops them from arguments).
$PythonProbe = "import sys, os, json, sysconfig, pip; print(json.dumps({'major': sys.version_info[0], 'minor': sys.version_info[1], 'exe': sys.executable, 'venv': sys.prefix != sys.base_prefix, 'managed': os.path.exists(os.path.join(sysconfig.get_path('stdlib'), 'EXTERNALLY-MANAGED'))}))"

# Runs a program and returns what it printed, or $null when it cannot be run or reports a failure.
function Get-ToolOutput([string]$path, [string[]]$toolArgs) {
    $ErrorActionPreference = "Continue"
    try {
        $output = & $path @toolArgs 2>$null
        if ($LASTEXITCODE -ne 0) { return $null }
        return (@($output) -join "`n")
    } catch {
        Write-Verbose "Could not run ${path}: $($_.Exception.Message)"
        return $null
    }
}

# The full paths of the programs that exist for these names on PATH and at these places (wildcards allowed).
function Get-Candidates([string[]]$commandNames, [string[]]$places) {
    $found = @()
    foreach ($place in $places) {
        $found += @(Get-Item -Path $place -ErrorAction SilentlyContinue | Sort-Object -Property FullName -Descending | ForEach-Object { $_.FullName })
    }
    foreach ($name in $commandNames) {
        $found += @(Get-Command -Name $name -CommandType Application -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
    }
    @($found | Select-Object -Unique)
}

# Returns the real python.exe behind a candidate when it runs, is new enough, has pip and accepts "pip install --user".
function Test-Python([string]$path, [string[]]$leadingArgs) {
    $output = Get-ToolOutput $path (@($leadingArgs) + @("-c", $PythonProbe))
    if (-not $output) { return $null }
    try {
        $info = @($output -split "`n")[-1] | ConvertFrom-Json
    } catch {
        Write-Verbose "Unexpected answer from ${path}: $($_.Exception.Message)"
        return $null
    }
    if ($info.major -ne 3 -or $info.minor -lt $MinPythonMinor -or $info.venv -or $info.managed) { return $null }
    if (-not $info.exe -or -not (Test-Path -LiteralPath $info.exe)) { return $null }
    return [string]$info.exe
}

function Find-Python {
    foreach ($launcher in (Get-Candidates @("py.exe") @("$env:LOCALAPPDATA\Programs\Python\Launcher\py.exe"))) {
        $exe = Test-Python $launcher @("-3")
        if ($exe) { return $exe }
    }
    $places = @(
        "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe",
        "$env:ProgramFiles\Python3*\python.exe"
    )
    foreach ($candidate in (Get-Candidates @("python.exe", "python3.exe") $places)) {
        $exe = Test-Python $candidate @()
        if ($exe) { return $exe }
    }
    return $null
}

function Find-Node {
    $places = @(
        "$env:ProgramFiles\nodejs\node.exe",
        "$env:LOCALAPPDATA\Programs\nodejs\node.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Links\node.exe"
    )
    foreach ($candidate in (Get-Candidates @("node.exe") $places)) {
        $output = Get-ToolOutput $candidate @("--version")
        if ($output -match '^v(\d+)\.' -and [int]$Matches[1] -ge $MinNodeMajor) { return $candidate }
    }
    return $null
}

function Find-Ffmpeg {
    $places = @(
        "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ffmpeg.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\Gyan.FFmpeg*\*\bin\ffmpeg.exe",
        "$env:ProgramFiles\WinGet\Links\ffmpeg.exe",
        "$env:ProgramFiles\ffmpeg\bin\ffmpeg.exe"
    )
    foreach ($candidate in (Get-Candidates @("ffmpeg.exe") $places)) {
        $output = Get-ToolOutput $candidate @("-version")
        if ($output -match '^ffmpeg version') { return $candidate }
    }
    return $null
}

function Find-Winget {
    foreach ($candidate in (Get-Candidates @("winget.exe") @("$env:LOCALAPPDATA\Microsoft\WindowsApps\winget.exe"))) {
        if (Get-ToolOutput $candidate @("--version")) { return $candidate }
    }
    return $null
}

# Adds what installers have just written to the machine and user PATH to this window, keeping what it already had.
function Update-SessionPath {
    $parts = @($env:Path, [Environment]::GetEnvironmentVariable("Path", "Machine"), [Environment]::GetEnvironmentVariable("Path", "User"))
    $env:Path = (@(($parts -join ";") -split ";" | Where-Object { $_ } | Select-Object -Unique)) -join ";"
}

# Returns the full path of a required program, installing it with winget first when no working one exists.
function Get-Requirement([string]$what, [string]$finder, [string]$wingetId, [string]$manualUrl) {
    $path = & $finder
    if ($path) {
        Write-Host "  $what found: $path"
        return $path
    }
    $winget = Find-Winget
    if (-not $winget) {
        throw "$what is needed and winget (Windows' package installer) is not available. Install $what from $manualUrl, then run this installer again."
    }
    Write-Host "  No working $what found. Installing it now - this can take a few minutes."
    Write-Host "  If Windows asks for permission, click Yes."
    $ErrorActionPreference = "Continue"
    & $winget install --id $wingetId --exact --source winget --silent --accept-package-agreements --accept-source-agreements | Out-Host
    $code = $LASTEXITCODE
    $ErrorActionPreference = "Stop"
    Update-SessionPath
    # winget also returns a non-zero code for "already installed", so what counts is whether the program now works.
    $path = & $finder
    if (-not $path) {
        throw "$what could not be installed automatically (winget code $code). Install it from $manualUrl, restart your computer, then run this installer again."
    }
    Write-Host "  $what installed: $path"
    return $path
}

function Install-HelperPackages([string]$python) {
    $ErrorActionPreference = "Continue"
    & $python -m pip install --user --upgrade --disable-pip-version-check --no-warn-script-location $Packages | Out-Host
    $code = $LASTEXITCODE
    if ($code -ne 0) {
        throw "The video download tool (yt-dlp) could not be installed (pip code $code). Check your internet connection and run this installer again."
    }
}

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

function Invoke-Install {
    Write-Host ""
    Write-Host "Hilitr YouTube Helper - installer"
    Write-Host "This usually takes a few minutes, longer if Python, Node.js or ffmpeg have to be downloaded."
    Write-Host "Please leave this window open."
    $installDir = Get-InstallDir

    Write-Host ""
    Write-Host "Step 1 of 5: Checking Python, Node.js and ffmpeg"
    $python = Get-Requirement "Python" "Find-Python" "Python.Python.3.12" "https://www.python.org/downloads/windows/"
    $node = Get-Requirement "Node.js" "Find-Node" "OpenJS.NodeJS.LTS" "https://nodejs.org/"
    $ffmpeg = Get-Requirement "ffmpeg" "Find-Ffmpeg" "Gyan.FFmpeg" "https://ffmpeg.org/download.html"

    Write-Host ""
    Write-Host "Step 2 of 5: Stopping an older copy of the helper, if one is running"
    Stop-HilitrHelper (Get-PreviousRunnerPath)
    if (Test-PortInUse) {
        throw "Another program is already using port $HelperPort on this computer. Restart your computer, then run this installer again."
    }

    Write-Host ""
    Write-Host "Step 3 of 5: Installing the video download tool (this can take a few minutes)"
    Install-HelperPackages $python

    Write-Host ""
    Write-Host "Step 4 of 5: Copying the helper and setting it to start when you log in"
    Copy-RuntimeFiles $installDir
    [ordered]@{ python = $python; node = $node; ffmpeg = $ffmpeg } | ConvertTo-Json |
        Set-Content -LiteralPath (Join-Path $installDir "helper-paths.json") -Encoding UTF8
    $vbsPath = Write-StartupEntry (Join-Path $installDir $RunnerFileName)

    Write-Host ""
    Write-Host "Step 5 of 5: Starting the helper and checking that it answers (can take a minute or two)"
    Start-Process -FilePath "wscript.exe" -ArgumentList """$vbsPath""" -WorkingDirectory $installDir
    if (-not (Wait-ForHelper)) {
        $log = Join-Path $installDir "run-youtube-helper.log"
        throw "Everything was copied, but the helper is not answering on port $HelperPort yet. Restart your computer and try a YouTube link. If it still does not work, run this installer again and send us the files that start with: $log"
    }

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

try {
    Invoke-Install
    exit 0
} catch {
    Write-Host ""
    Write-Host "NOT INSTALLED." -ForegroundColor Red
    Write-Host $_.Exception.Message
    exit 1
}
