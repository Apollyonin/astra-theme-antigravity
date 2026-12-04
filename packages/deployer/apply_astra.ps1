param(
  [ValidateSet("check", "sync-assets", "dry-run", "apply", "ensure", "restore")]
  [string]$Action = "check",
  [switch]$Build,
  [switch]$KeepLegacy,
  [switch]$RestartAntigravity,
  [string]$InstallDir = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Resolve-Path (Join-Path $ScriptDir "..\..")
$Patcher = Join-Path $ScriptDir "patch_asar.py"

$HasBuiltOverlay = Test-Path (Join-Path $RepoRoot "packages\host-overlay\dist\overlay.js")
$HasRootPkg = Test-Path (Join-Path $RepoRoot "package.json")
if ($Build -or (-not $HasBuiltOverlay -and $HasRootPkg)) {
  Push-Location $RepoRoot
  try {
    Write-Host "[AD ASTRA] Building design-tokens and host-overlay..." -ForegroundColor Cyan
    & npm run build:tokens
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & npm run build:overlay
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } finally {
    Pop-Location
  }
}

$PyArgs = @($Patcher, "--$Action")
if ($KeepLegacy) { $PyArgs += "--keep-legacy" }
if ($InstallDir) { $PyArgs += @("--install-dir", $InstallDir) }

$ExePath = Join-Path $env:LOCALAPPDATA "Programs\antigravity\Antigravity.exe"
if ($InstallDir) {
  $ExePath = Join-Path $InstallDir "Antigravity.exe"
}

if ($RestartAntigravity -and ($Action -in @("apply", "ensure", "restore"))) {
  Write-Host "[AD ASTRA] Closing Antigravity UI processes..." -ForegroundColor Cyan
  Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -notlike "*--import=*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 900
}

& python @PyArgs
$Code = $LASTEXITCODE
if ($Code -ne 0) { exit $Code }

if ($RestartAntigravity -and ($Action -in @("apply", "ensure", "restore")) -and (Test-Path $ExePath)) {
  Write-Host "[AD ASTRA] Launching Antigravity..." -ForegroundColor Green
  Start-Process -FilePath $ExePath
}
