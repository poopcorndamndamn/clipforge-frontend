# Shared by the installer and the uninstaller of the Hilitr YouTube helper. It only defines names and functions.

$HelperPort = 47831
$HelperOrigin = "https://clipforge-frontend-woad.vercel.app"
$StartupFileName = "Hilitr YouTube Helper.vbs"
$RunnerFileName = "run-youtube-helper-forever.ps1"

# The one folder the helper is installed into (and the only folder the uninstaller ever deletes).
function Get-InstallDir {
    if (-not $env:LOCALAPPDATA) { throw "Windows did not report a local app data folder (LOCALAPPDATA), so nothing was changed." }
    Join-Path $env:LOCALAPPDATA "Hilitr\youtube-helper"
}

function Get-StartupEntryPath {
    Join-Path ([Environment]::GetFolderPath("Startup")) $StartupFileName
}

function Test-ContainsText([string]$text, [string]$part) {
    $text.IndexOf($part, [StringComparison]::OrdinalIgnoreCase) -ge 0
}

# The runner the current Startup entry points at. Older installs ran it from the unzipped download folder.
function Get-PreviousRunnerPath {
    $vbs = Get-StartupEntryPath
    if (-not (Test-Path -LiteralPath $vbs)) { return $null }
    $text = Get-Content -LiteralPath $vbs -Raw
    if ($text -match '-File ""([^"]+run-youtube-helper-forever\.ps1)""') { return $Matches[1] }
    return $null
}

# Processes that are provably this helper, runners first so that they cannot restart what is stopped after them.
#   worker: Python running youtube_helper.py with our folder on its command line (every version passes it as --work)
#   runner: PowerShell running our runner script that is in our folder, is named by the Startup entry, or started a worker
#   child:  ffmpeg or node started by a worker
function Find-HelperProcesses([string]$installDir, [string]$previousRunner) {
    $all = @(Get-CimInstance -ClassName Win32_Process)
    $workers = @($all | Where-Object {
        $_.Name -match '^python[\d.]*w?\.exe$' -and $_.CommandLine -and
        (Test-ContainsText $_.CommandLine "youtube_helper.py") -and (Test-ContainsText $_.CommandLine $installDir)
    })
    $workerIds = @($workers | ForEach-Object { $_.ProcessId })
    $parentIds = @($workers | ForEach-Object { $_.ParentProcessId })
    $runners = @($all | Where-Object {
        $_.Name -match '^(powershell|pwsh)\.exe$' -and $_.ProcessId -ne $PID -and $_.CommandLine -and
        (Test-ContainsText $_.CommandLine $RunnerFileName) -and (
            ($parentIds -contains $_.ProcessId) -or
            (Test-ContainsText $_.CommandLine $installDir) -or
            ($previousRunner -and (Test-ContainsText $_.CommandLine $previousRunner)))
    })
    $children = @($all | Where-Object {
        $_.Name -match '^(ffmpeg|ffprobe|node)\.exe$' -and ($workerIds -contains $_.ParentProcessId)
    })
    $runners + $workers + $children
}

function Stop-HilitrHelper([string]$previousRunner) {
    $installDir = Get-InstallDir
    for ($attempt = 1; $attempt -le 5; $attempt++) {
        $found = @(Find-HelperProcesses $installDir $previousRunner)
        if ($found.Count -eq 0) { return }
        foreach ($process in $found) {
            # A process can end by itself between the search and this line; the next search is what confirms the result.
            Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
        }
        Start-Sleep -Seconds 1
    }
    throw "The helper that is already running would not stop. Restart your computer, then run this again."
}

function Test-PortInUse {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $client.Connect("127.0.0.1", $HelperPort)
        return $true
    } catch {
        Write-Verbose "Nothing is listening on port ${HelperPort}: $($_.Exception.Message)"
        return $false
    } finally {
        $client.Close()
    }
}

function Test-HelperAnswers {
    try {
        $reply = Invoke-RestMethod -Uri "http://127.0.0.1:$HelperPort/hello" -Headers @{ Origin = $HelperOrigin } -TimeoutSec 5
        return ($reply.app -eq "clipforge-helper")
    } catch {
        Write-Verbose "The helper is not answering yet: $($_.Exception.Message)"
        return $false
    }
}
