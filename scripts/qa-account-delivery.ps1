$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$qaOutput = Join-Path $repoRoot "output\account-delivery-qa"
$port = 3000
$baseUrl = "http://127.0.0.1:$port"

New-Item -ItemType Directory -Force -Path $qaOutput | Out-Null

$env:PORT = [string]$port
$env:APP_BASE_URL = $baseUrl
$env:ACCOUNT_ACCESS_MODE = "licensed"
$env:ALLOW_PUBLIC_REGISTRATION = "0"
$env:AUTH_SECRET = "account-delivery-qa-secret"

$corepack = (Get-Command corepack.cmd).Source
$process = Start-Process `
  -FilePath $corepack `
  -ArgumentList @("pnpm", "--filter", "@content-growth/web", "start") `
  -WorkingDirectory $repoRoot `
  -RedirectStandardOutput (Join-Path $qaOutput "server.out.log") `
  -RedirectStandardError (Join-Path $qaOutput "server.err.log") `
  -WindowStyle Hidden `
  -PassThru

try {
  $ready = $false
  for ($attempt = 0; $attempt -lt 60; $attempt += 1) {
    Start-Sleep -Milliseconds 250
    if ($process.HasExited) {
      throw "QA server exited before becoming ready."
    }
    if (-not (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) {
      continue
    }
    try {
      $health = Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/api/health" -TimeoutSec 2
      if ($health.StatusCode -eq 200) {
        $ready = $true
        break
      }
    } catch {
      # Server is still starting.
    }
  }
  if (-not $ready) {
    throw "QA server did not start."
  }

  $dashboard = & curl.exe -s -o NUL -w "%{http_code} %{redirect_url}" "$baseUrl/dashboard"
  $products = & curl.exe -s -o NUL -w "%{http_code}" "$baseUrl/api/products"
  $register = & curl.exe -s -o NUL -w "%{http_code}" -H "Content-Type: application/json" -d "{}" "$baseUrl/api/auth/register"
  $systemConfig = & curl.exe -s -o NUL -w "%{http_code}" "$baseUrl/api/system/config"

  Write-Output "dashboard=$dashboard"
  Write-Output "products=$products"
  Write-Output "register=$register"
  Write-Output "system-config=$systemConfig"

  if ($dashboard -notmatch "^307 .*/login") {
    throw "Dashboard login guard failed."
  }
  if ($products -ne "401") {
    throw "API login guard failed."
  }
  if ($register -ne "403") {
    throw "Closed registration guard failed."
  }
  if ($systemConfig -ne "200") {
    throw "Public system config failed."
  }
} finally {
  if ($process -and -not $process.HasExited) {
    Stop-Process -Id $process.Id -Force
  }
  $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($connection in $listener) {
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($connection.OwningProcess)"
    if ($owner.CommandLine -like "*$repoRoot*" -and $owner.CommandLine -like "*next*start*") {
      Stop-Process -Id $connection.OwningProcess -Force
    }
  }
}
