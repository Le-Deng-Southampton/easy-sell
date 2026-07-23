param(
  [ValidateSet("commercial", "free")]
  [string]$Edition = "",
  [ValidateSet("", "deepseek", "openai", "mock")]
  [string]$AiProvider = ""
)

$ErrorActionPreference = "Stop"

$workspaceRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $workspaceRoot ".env.local"

if (-not (Test-Path -LiteralPath $envPath)) {
  throw "Missing .env.local. Configure the local server environment before starting the app."
}

foreach ($line in Get-Content -LiteralPath $envPath -Encoding utf8) {
  $match = [regex]::Match($line, "^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$")
  if (-not $match.Success) {
    continue
  }

  $name = $match.Groups[1].Value
  $value = $match.Groups[2].Value.Trim()
  if ($value.Length -ge 2) {
    $first = $value[0]
    $last = $value[$value.Length - 1]
    if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
      $value = $value.Substring(1, $value.Length - 2)
    }
  }
  Set-Item -Path "Env:$name" -Value $value
}

if ($Edition) {
  $env:APP_EDITION = $Edition
}
if ($AiProvider) {
  $env:AI_PROVIDER = $AiProvider
}

Set-Location -LiteralPath $workspaceRoot
if ($env:APP_EDITION -eq "free") {
  Write-Host "Starting Content Growth Free Edition at http://localhost:3000"
} else {
  Write-Host "Starting Content Growth MVP at http://localhost:3000"
}
corepack pnpm --filter @content-growth/web dev
