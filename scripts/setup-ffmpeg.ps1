$ErrorActionPreference = "Stop"

$workspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$targetRoot = Join-Path $workspaceRoot ".tools\ffmpeg"
$targetBin = Join-Path $targetRoot "bin"
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("content-growth-ffmpeg-" + [guid]::NewGuid().ToString("N"))
$archivePath = Join-Path $tempRoot "ffmpeg-release-essentials.zip"
$checksumPath = Join-Path $tempRoot "ffmpeg-release-essentials.zip.sha256"
$archiveUrl = "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip"
$checksumUrl = "$archiveUrl.sha256"

try {
  New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null
  Write-Host "Downloading the FFmpeg essentials build..."
  Invoke-WebRequest -Uri $archiveUrl -OutFile $archivePath
  Invoke-WebRequest -Uri $checksumUrl -OutFile $checksumPath

  $expectedHash = ((Get-Content -LiteralPath $checksumPath -Raw).Trim() -split "\s+")[0].ToUpperInvariant()
  $actualHash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToUpperInvariant()
  if ($actualHash -ne $expectedHash) {
    throw "FFmpeg archive checksum verification failed."
  }

  $extractRoot = Join-Path $tempRoot "expanded"
  Expand-Archive -LiteralPath $archivePath -DestinationPath $extractRoot -Force
  $ffmpeg = Get-ChildItem -LiteralPath $extractRoot -Recurse -Filter "ffmpeg.exe" | Select-Object -First 1
  $ffprobe = Get-ChildItem -LiteralPath $extractRoot -Recurse -Filter "ffprobe.exe" | Select-Object -First 1
  if (-not $ffmpeg -or -not $ffprobe) {
    throw "The downloaded archive does not contain ffmpeg.exe and ffprobe.exe."
  }

  New-Item -ItemType Directory -Path $targetBin -Force | Out-Null
  Copy-Item -LiteralPath $ffmpeg.FullName -Destination (Join-Path $targetBin "ffmpeg.exe") -Force
  Copy-Item -LiteralPath $ffprobe.FullName -Destination (Join-Path $targetBin "ffprobe.exe") -Force
  Write-Host "FFmpeg installed at $targetBin"
} finally {
  $resolvedTempRoot = [System.IO.Path]::GetFullPath($tempRoot)
  $systemTempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
  if ($resolvedTempRoot.StartsWith($systemTempRoot, [System.StringComparison]::OrdinalIgnoreCase) -and
      (Test-Path -LiteralPath $resolvedTempRoot)) {
    Remove-Item -LiteralPath $resolvedTempRoot -Recurse -Force
  }
}
