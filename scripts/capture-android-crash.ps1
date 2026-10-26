[CmdletBinding()]
param(
  [string] $Serial
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = Split-Path -Parent $PSScriptRoot

$adbCommand = Get-Command adb -ErrorAction SilentlyContinue
if ($adbCommand) {
  $adbPath = $adbCommand.Source
} else {
  $sdkRoot = if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { $env:ANDROID_HOME }
  if (-not $sdkRoot) { throw 'adb was not found. Set ANDROID_SDK_ROOT or add platform-tools to PATH.' }
  $adbPath = Join-Path $sdkRoot 'platform-tools\adb.exe'
  if (-not (Test-Path -LiteralPath $adbPath)) { throw 'adb.exe was not found under the configured Android SDK.' }
}

$deviceRows = @(& $adbPath devices -l | Select-Object -Skip 1 | Where-Object { $_ -match '^\S+\s+device(?:\s|$)' })
if ($Serial) {
  $matches = @($deviceRows | Where-Object { ($_ -split '\s+')[0] -eq $Serial })
  if ($matches.Count -ne 1) { throw "The requested adb serial is not an online device: $Serial" }
  $selectedSerial = $Serial
} else {
  if ($deviceRows.Count -ne 1) { throw "Expected exactly one online adb device; found $($deviceRows.Count). Pass -Serial when multiple devices are attached." }
  $selectedSerial = ($deviceRows[0] -split '\s+')[0]
}

$logDirectory = Join-Path $repositoryRoot 'logs'
New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$logPath = Join-Path $logDirectory "android-crash-$timestamp.log"

& $adbPath -s $selectedSerial logcat -c
if ($LASTEXITCODE -ne 0) { throw 'Could not clear the selected device log buffer.' }

Write-Host "Capturing unfiltered adb logcat from $selectedSerial."
Write-Host "Reproduce the crash, then press Ctrl+C. Full log: $logPath"
try {
  & $adbPath -s $selectedSerial logcat -b all -v threadtime 2>&1 | Tee-Object -FilePath $logPath
} finally {
  Write-Host "Capture ended. Log saved to: $logPath"
}