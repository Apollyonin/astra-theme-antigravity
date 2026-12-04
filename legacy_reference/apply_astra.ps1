param(
  [ValidateSet("check", "dry-run", "apply", "ensure", "restore")]
  [string]$Action = "check",
  [switch]$StripLegacy,
  [switch]$RestartAntigravity,
  [string]$InstallDir = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Patcher = Join-Path $ScriptDir "engine\patch_asar_astra.py"

$PyArgs = @($Patcher, "--$Action")
if ($StripLegacy) { $PyArgs += "--strip-legacy" }
if ($InstallDir) { $PyArgs += @("--install-dir", $InstallDir) }

$ExePath = Join-Path $env:LOCALAPPDATA "Programs\antigravity\Antigravity.exe"
if ($InstallDir) {
  $ExePath = Join-Path $InstallDir "Antigravity.exe"
}

if ($RestartAntigravity -and ($Action -in @("apply", "ensure", "restore"))) {
  Write-Host "[ASTRA] Closing Antigravity UI processes..." -ForegroundColor Cyan
  Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -notlike "*--import=*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 900
}

& python @PyArgs
$Code = $LASTEXITCODE
if ($Code -ne 0) { exit $Code }

if ($RestartAntigravity -and ($Action -in @("apply", "ensure", "restore")) -and (Test-Path $ExePath)) {
  Write-Host "[ASTRA] Launching Antigravity..." -ForegroundColor Green
  Start-Process -FilePath $ExePath
}
