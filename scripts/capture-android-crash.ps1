[CmdletBinding()]
param(
  [string] $Serial,
  [string] $PackageName = 'fans.ecfc.app',
  [int] $AppDeathConfirmSeconds = 3,
  [int] $FatalDrainSeconds = 2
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
  if ($deviceRows.Count -ne 1) { throw "Expected exactly one online adb device; found $($deviceRows.Count). Connect one Android phone with USB debugging enabled, or pass -Serial when multiple devices are attached." }
  $selectedSerial = ($deviceRows[0] -split '\s+')[0]
}

$logDirectory = Join-Path $repositoryRoot 'logs'
New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$logPath = Join-Path $logDirectory "prescription-crash-$timestamp.log"
$errorPath = Join-Path $logDirectory "prescription-crash-$timestamp-adb-stderr.log"

& $adbPath -s $selectedSerial logcat -c
if ($LASTEXITCODE -ne 0) { throw 'Could not clear the selected device log buffer.' }

Write-Host "Using Android device $selectedSerial."
Write-Host 'Now open 私家E院 → 每日处方 → 处方架 → tap a prescription until the app crashes.'
Write-Host "Capturing all logcat buffers, including AndroidRuntime, native signals, libc, Skia/RNSkia, React Native, Hermes, OOM, Bitmap, and GPU messages."
Write-Host "The capture stops automatically after a fatal entry or app process death. Log: $logPath"

$arguments = @('-s', $selectedSerial, 'logcat', '-b', 'all', '-v', 'threadtime')
$logcatProcess = Start-Process -FilePath $adbPath -ArgumentList $arguments -RedirectStandardOutput $logPath -RedirectStandardError $errorPath -PassThru -WindowStyle Hidden
$stream = $null
$reader = $null
$reason = 'USER_STOPPED'
$sawAppProcess = $false
$missingProcessPolls = 0
$tailLines = [System.Collections.Generic.Queue[string]]::new()
$fatalPattern = '(?i)FATAL EXCEPTION|Fatal signal|SIGSEGV|SIGABRT|OutOfMemoryError|am_crash|am_proc_died|has died|Fatal\s+signal|libc[^\r\n]*fatal|AndroidRuntime[^\r\n]*FATAL|RNSkia[^\r\n]*fatal|ReactNativeJS[^\r\n]*fatal'

try {
  while (-not $logcatProcess.HasExited) {
    if (Test-Path -LiteralPath $logPath) {
      if (-not $reader) {
        $stream = [System.IO.File]::Open($logPath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
        $reader = [System.IO.StreamReader]::new($stream)
      }
      while ($null -ne ($line = $reader.ReadLine())) {
        $tailLines.Enqueue($line)
        while ($tailLines.Count -gt 24) { [void]$tailLines.Dequeue() }
        if ($line -match $fatalPattern) {
          $reason = 'FATAL_LOG_ENTRY'
          break
        }
      }
    }

    if ($reason -eq 'FATAL_LOG_ENTRY') {
      Start-Sleep -Seconds $FatalDrainSeconds
      break
    }

    $pidOutput = & $adbPath -s $selectedSerial shell pidof $PackageName 2>$null
    $appRunning = $LASTEXITCODE -eq 0 -and [bool]($pidOutput -join '').Trim()
    if ($appRunning) {
      $sawAppProcess = $true
      $missingProcessPolls = 0
    } elseif ($sawAppProcess) {
      $missingProcessPolls += 1
      if ($missingProcessPolls -ge $AppDeathConfirmSeconds) {
        $reason = 'APP_PROCESS_DIED'
        Start-Sleep -Seconds $FatalDrainSeconds
        break
      }
    }
    Start-Sleep -Seconds 1
  }
} finally {
  if ($reader) { $reader.Dispose() }
  if ($stream) { $stream.Dispose() }
  if (-not $logcatProcess.HasExited) {
    Stop-Process -Id $logcatProcess.Id -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $logcatProcess.Id -Timeout 3 -ErrorAction SilentlyContinue
  }
  if (Test-Path -LiteralPath $errorPath) {
    $stderr = Get-Content -LiteralPath $errorPath -Raw -ErrorAction SilentlyContinue
    if ($stderr) { Add-Content -LiteralPath $logPath -Value "`r`n--- ADB STDERR ---`r`n$stderr" }
    Remove-Item -LiteralPath $errorPath -Force -ErrorAction SilentlyContinue
  }
  Add-Content -LiteralPath $logPath -Value "`r`nCAPTURE_END_REASON=$reason`r`nDEVICE_SERIAL=$selectedSerial`r`nPACKAGE_NAME=$PackageName"
  Write-Host "Capture ended: $reason"
  Write-Host "Crash log saved: $logPath"
}

if ($reason -eq 'FATAL_LOG_ENTRY' -or $reason -eq 'APP_PROCESS_DIED') {
  Write-Host 'Recent captured lines:'
  $tailLines | ForEach-Object { Write-Host $_ }
}