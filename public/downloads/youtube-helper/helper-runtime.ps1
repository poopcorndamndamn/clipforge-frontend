# Fetches everything the Hilitr YouTube helper runs on into the helper's own folder. Nothing is installed into Windows:
# no administrator rights, no package manager, no PATH changes, and uninstalling is deleting one folder.
# This file only defines names and functions.

# Fixed versions from their publishers, each checked against the publisher's SHA-256 before it is used.
# The .whl files are ordinary zip files that hold Python packages.
$HelperDownloads = @(
    @{
        Name   = "Python"
        Kind   = "python"
        File   = "python-3.12.10-embeddable-amd64.zip"
        Url    = "https://www.python.org/ftp/python/3.12.10/python-3.12.10-embeddable-amd64.zip"
        Sha256 = "156c7eea90d58cd7e91a23f28a0056616b13e9f4cf4901b7b99b837b7848c6da"
    },
    @{
        Name   = "Node.js"
        Kind   = "node"
        File   = "node-v24.24.0-win-x64.zip"
        Url    = "https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip"
        Sha256 = "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc"
    },
    @{
        Name   = "yt-dlp"
        Kind   = "package"
        File   = "yt_dlp-2026.12.12-py3-none-any.whl"
        Url    = "https://files.pythonhosted.org/packages/c8/b0/648ddb4e9c0a03af66f85e363f8034def1ca281c48e73118238e00676299/yt_dlp-2026.12.12-py3-none-any.whl"
        Sha256 = "76b13e5485f34841bf10807be1103bb9d8e0551c0aef9aedbfd0e8eb69d9d974"
    },
    @{
        Name   = "yt-dlp scripts"
        Kind   = "package"
        File   = "yt_dlp_ejs-0.9.0-py3-none-any.whl"
        Url    = "https://files.pythonhosted.org/packages/96/5b/283da7401a1450e3da44781dc95c6877ffb66769094e4cccf2a3f5443a66/yt_dlp_ejs-0.9.0-py3-none-any.whl"
        Sha256 = "26645e3c6ef8cf9fe1ecd99fbbc56c4e2571ee00d0e405bf042b8ceeed55659b"
    },
    @{
        Name   = "ffmpeg"
        Kind   = "package"
        File   = "imageio_ffmpeg-0.6.0-py3-none-win_amd64.whl"
        Url    = "https://files.pythonhosted.org/packages/2c/c6/fa760e12a2483469e2bf5058c5faff664acf66cadb4df2ad6205b016a73d/imageio_ffmpeg-0.6.0-py3-none-win_amd64.whl"
        Sha256 = "02fa47c83703c37df6bfe4896aab339013f62bf02c5ebf2dce6da56af04ffc0a"
    }
)

function Test-FileHashMatches([string]$path, [string]$sha256) {
    if (-not (Test-Path -LiteralPath $path)) { return $false }
    return (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ieq $sha256
}

# Downloads one file into $folder and returns its path. A file that is already there and correct is not fetched again,
# so running the installer a second time after a lost connection continues where it stopped.
function Get-VerifiedFile([hashtable]$item, [string]$folder) {
    $target = Join-Path $folder $item.File
    if (Test-FileHashMatches $target $item.Sha256) {
        Write-Host "  $($item.Name): already downloaded"
        return $target
    }
    Write-Host "  $($item.Name): downloading"
    $partial = "$target.part"
    $failure = $null
    $curl = Join-Path $env:SystemRoot "System32\curl.exe"
    if (Test-Path -LiteralPath $curl) {
        $ErrorActionPreference = "Continue"
        & $curl --location --fail --retry 3 --retry-delay 2 --connect-timeout 30 --progress-bar --output $partial $item.Url
        if ($LASTEXITCODE -ne 0) { $failure = "curl code $LASTEXITCODE" }
        $ErrorActionPreference = "Stop"
    } else {
        $failure = "curl is not available"
    }
    # Windows' own web client is the second try: it uses the system proxy and certificate settings differently.
    if ($failure) {
        try {
            [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
            Invoke-WebRequest -Uri $item.Url -OutFile $partial -UseBasicParsing
        } catch {
            throw "$($item.Name) could not be downloaded from $(([Uri]$item.Url).Host) ($failure; $($_.Exception.Message)). Check your internet connection, or try another network, then run this installer again."
        }
    }
    if (-not (Test-FileHashMatches $partial $item.Sha256)) {
        Remove-Item -LiteralPath $partial -Force -ErrorAction SilentlyContinue
        throw "The downloaded $($item.Name) file is not the expected one, so it was deleted. Your network may be changing downloads. Try another network and run this installer again."
    }
    Move-Item -LiteralPath $partial -Destination $target -Force
    return $target
}

function Get-HelperDownloads([string]$folder) {
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $files = @()
    foreach ($item in $HelperDownloads) {
        $files += @{ Kind = $item.Kind; Name = $item.Name; Path = (Get-VerifiedFile $item $folder) }
    }
    return $files
}

# Takes the single node.exe out of the Node.js archive; npm and the rest are not needed.
function Expand-NodeExe([string]$zipPath, [string]$target) {
    $archive = [IO.Compression.ZipFile]::OpenRead($zipPath)
    try {
        $entry = $archive.Entries | Where-Object { $_.FullName -match '^[^/]+/node\.exe$' } | Select-Object -First 1
        if (-not $entry) { throw "The Node.js download does not contain node.exe." }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
    } finally {
        $archive.Dispose()
    }
}

# Builds <installDir>\runtime from the downloaded files and returns the paths the runner needs.
function New-HelperRuntime([object[]]$files, [string]$installDir) {
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $runtime = Join-Path $installDir "runtime"
    if (Test-Path -LiteralPath $runtime) { Remove-Item -LiteralPath $runtime -Recurse -Force }
    $pythonDir = Join-Path $runtime "python"
    $nodeDir = Join-Path $runtime "node"
    $siteDir = Join-Path $runtime "site"
    New-Item -ItemType Directory -Force -Path $pythonDir, $nodeDir, $siteDir | Out-Null

    foreach ($file in $files) {
        switch ($file.Kind) {
            "python" { [IO.Compression.ZipFile]::ExtractToDirectory($file.Path, $pythonDir) }
            "node" { Expand-NodeExe $file.Path (Join-Path $nodeDir "node.exe") }
            "package" { [IO.Compression.ZipFile]::ExtractToDirectory($file.Path, $siteDir) }
        }
    }

    # This file is the whole import path of the private Python: its own library, the packages, and the helper's folder.
    # The entries are relative to it, so a user name with non-English letters is never written into it.
    @("python312.zip", ".", "..\site", "..\..") |
        Set-Content -LiteralPath (Join-Path $pythonDir "python312._pth") -Encoding Ascii

    return [ordered]@{
        python = (Join-Path $pythonDir "python.exe")
        node   = (Join-Path $nodeDir "node.exe")
        ffmpeg = $null
    }
}

# Starts each program once, so that a blocked or broken file is reported here instead of failing silently later.
function Test-HelperRuntime([System.Collections.IDictionary]$paths) {
    $ErrorActionPreference = "Continue"
    # No double quotes inside: Windows PowerShell drops them from arguments.
    $probe = "import subprocess, local_bridge, youtube_helper, yt_dlp, yt_dlp_ejs, imageio_ffmpeg; subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-version'], check=True, capture_output=True)"
    $output = & $paths.python -c $probe 2>&1
    if ($LASTEXITCODE -ne 0) {
        $detail = (@($output) | ForEach-Object { "$_" } | Select-Object -Last 6) -join "`n"
        throw "The helper's files would not start. An antivirus program may have blocked them.`n$detail"
    }
    $output = & $paths.node --version 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "The helper's copy of Node.js would not start. An antivirus program may have blocked it.`n$output"
    }
}
