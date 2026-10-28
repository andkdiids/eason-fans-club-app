[CmdletBinding()]
param(
    [ValidateSet('Debug', 'Release', 'CredentialCheck', 'ConfigCheck')]
    [string]$Mode = 'Debug',
    [string]$AndroidProjectRoot = (Join-Path (Split-Path $PSScriptRoot -Parent) 'android'),
    [string]$KeystorePath = $env:ECFC_ANDROID_KEYSTORE_FILE,
    [string]$KeyAlias = 'ecfc-beta-release',
    [string]$StoreCredentialTarget = 'ECFC.Android.Release.Store',
    [string]$KeyCredentialTarget = 'ECFC.Android.Release.Key',
    [string]$OutputDirectory,
    [string]$BuildLabel = 'local'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
function Read-AndroidAppConfig([string]$AndroidRoot) {
    # Windows PowerShell 5 defaults to the legacy ANSI code page, not UTF-8.
    Get-Content -LiteralPath (Join-Path (Split-Path $AndroidRoot -Parent) 'app.json') -Raw -Encoding UTF8 | ConvertFrom-Json
}
if ($Mode -eq 'ConfigCheck') {
    $config = Read-AndroidAppConfig $AndroidProjectRoot
    Write-Output "APP_PACKAGE=$($config.expo.android.package)"
    Write-Output "APP_VERSION=$($config.expo.version)"
    Write-Output "APP_VERSION_CODE=$($config.expo.android.versionCode)"
    return
}
$gradle = Join-Path $AndroidProjectRoot 'gradlew.bat'
if (-not (Test-Path -LiteralPath $gradle -PathType Leaf)) { throw 'Android Gradle wrapper is missing. Prepare the native build directory first.' }

if ($Mode -eq 'Debug') {
    # PowerShell 5 treats native stderr as an error record even when the tool succeeds.
    $previousPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & $gradle -p $AndroidProjectRoot --no-daemon --console=plain ':app:assembleDebug' 2>&1 | ForEach-Object { Write-Output $_.ToString() }
        $gradleExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $previousPreference }
    if ($gradleExit -ne 0) { throw "Debug build failed with exit code $gradleExit." }
    Write-Output 'DEBUG_BUILD=SUCCESS'
    return
}

if ([string]::IsNullOrWhiteSpace($KeystorePath) -or -not (Test-Path -LiteralPath $KeystorePath -PathType Leaf)) {
    throw 'Release keystore is missing. Set ECFC_ANDROID_KEYSTORE_FILE or specify -KeystorePath.'
}
if ([string]::IsNullOrWhiteSpace($KeyAlias)) { throw 'Release key alias is missing.' }
if ($Mode -eq 'Release' -and [string]::IsNullOrWhiteSpace($OutputDirectory)) { throw 'Release requires an explicit output directory.' }
if ($BuildLabel -notmatch '^[A-Za-z0-9._-]+$') { throw 'Build label contains unsupported characters.' }

# Windows generic credentials stay in the current user account. No secret is an argument or a file.
if (-not ('EcfcReleaseCredential' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class EcfcReleaseCredential {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Credential {
        public UInt32 Flags;
        public UInt32 Type;
        public IntPtr TargetName;
        public IntPtr Comment;
        public Int64 LastWritten;
        public UInt32 CredentialBlobSize;
        public IntPtr CredentialBlob;
        public UInt32 Persist;
        public UInt32 AttributeCount;
        public IntPtr Attributes;
        public IntPtr TargetAlias;
        public IntPtr UserName;
    }
    [DllImport("Advapi32.dll", EntryPoint = "CredReadW", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredRead(string target, UInt32 type, UInt32 flags, out IntPtr credential);
    [DllImport("Advapi32.dll", SetLastError = true)]
    private static extern void CredFree(IntPtr buffer);

    public static string Read(string target, string expectedUser) {
        IntPtr pointer;
        if (!CredRead(target, 1, 0, out pointer))
            throw new InvalidOperationException("Required Windows generic credential is missing or unavailable.");
        try {
            Credential item = (Credential)Marshal.PtrToStructure(pointer, typeof(Credential));
            string user = Marshal.PtrToStringUni(item.UserName);
            if (!String.Equals(user, expectedUser, StringComparison.Ordinal))
                throw new InvalidOperationException("Windows credential username does not match the configured key alias.");
            if (item.CredentialBlob == IntPtr.Zero || item.CredentialBlobSize == 0 || item.CredentialBlobSize % 2 != 0)
                throw new InvalidOperationException("Windows credential is empty or not a Unicode password.");
            return Marshal.PtrToStringUni(item.CredentialBlob, (int)item.CredentialBlobSize / 2).TrimEnd('\0');
        } finally { CredFree(pointer); }
    }
}
'@
}

$storeSecret = $null
$keySecret = $null
$signingNames = @('ECFC_ANDROID_KEYSTORE_FILE', 'ECFC_ANDROID_KEYSTORE_PASSWORD', 'ECFC_ANDROID_KEY_ALIAS', 'ECFC_ANDROID_KEY_PASSWORD')
try {
    $storeSecret = [EcfcReleaseCredential]::Read($StoreCredentialTarget, $KeyAlias)
    $keySecret = [EcfcReleaseCredential]::Read($KeyCredentialTarget, $KeyAlias)
    if ([string]::IsNullOrEmpty($storeSecret) -or [string]::IsNullOrEmpty($keySecret)) { throw 'A release credential is empty.' }
    $env:ECFC_ANDROID_KEYSTORE_FILE = (Resolve-Path -LiteralPath $KeystorePath).Path
    $env:ECFC_ANDROID_KEYSTORE_PASSWORD = $storeSecret
    $env:ECFC_ANDROID_KEY_ALIAS = $KeyAlias
    $env:ECFC_ANDROID_KEY_PASSWORD = $keySecret
    $env:NODE_ENV = 'production'

    # Confirm that a non-interactive child process inherits the four environment entries, without printing them.
    & powershell.exe -NoProfile -NonInteractive -Command 'if ([string]::IsNullOrEmpty($env:ECFC_ANDROID_KEYSTORE_PASSWORD) -or [string]::IsNullOrEmpty($env:ECFC_ANDROID_KEY_PASSWORD) -or [string]::IsNullOrEmpty($env:ECFC_ANDROID_KEYSTORE_FILE) -or [string]::IsNullOrEmpty($env:ECFC_ANDROID_KEY_ALIAS)) { exit 1 }'
    if ($LASTEXITCODE -ne 0) { throw 'Signing environment was not available to the child process.' }
    Write-Output 'SIGNING_CHILD_ENV=AVAILABLE'

    $task = if ($Mode -eq 'CredentialCheck') { ':app:validateSigningRelease' } else { ':app:assembleRelease' }
    # Redact both full secret values defensively if a tool unexpectedly prints one.
    $previousPreference = $ErrorActionPreference
    try {
        # A native warning on stderr is not itself a build failure; the exit code is authoritative.
        $ErrorActionPreference = 'Continue'
        & $gradle -p $AndroidProjectRoot --no-daemon --console=plain $task 2>&1 | ForEach-Object {
            $line = $_.ToString()
            foreach ($secret in @($storeSecret, $keySecret)) { if ($secret.Length -gt 0) { $line = $line.Replace($secret, '[REDACTED]') } }
            Write-Output $line
        }
        $gradleExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $previousPreference }
    Write-Output "GRADLE_EXIT=$gradleExit"
    if ($gradleExit -ne 0) { throw 'Android Release Gradle task failed.' }
    # Verification tools do not need access to the signing passwords.
    foreach ($name in $signingNames) { Remove-Item -LiteralPath ('Env:' + $name) -ErrorAction SilentlyContinue }
    $storeSecret = $null
    $keySecret = $null
    if ($Mode -eq 'CredentialCheck') { Write-Output 'RELEASE_CREDENTIAL_CHECK=SUCCESS'; return }

    $sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }
    if ([string]::IsNullOrWhiteSpace($sdk)) { throw 'Android SDK path is missing.' }
    $toolsDirectory = Join-Path $sdk 'build-tools'
    $buildTools = Get-ChildItem -LiteralPath $toolsDirectory -Directory | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'apksigner.bat') } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
    if (-not $buildTools) { throw 'Android apksigner is missing.' }
    $apk = Join-Path $AndroidProjectRoot 'app\build\outputs\apk\release\app-release.apk'
    if (-not (Test-Path -LiteralPath $apk -PathType Leaf)) { throw 'Release APK was not produced.' }
    $signature = & (Join-Path $buildTools.FullName 'apksigner.bat') verify --verbose --print-certs $apk 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
    $digests = @($signature | Where-Object { $_ -match 'certificate SHA-256 digest:\s*([0-9a-fA-F:]+)' } | ForEach-Object { ($Matches[1] -replace ':', '').ToUpperInvariant() })
    $expectedDigest = '12954323F60A594D2AB69DCB93112E8EB0A63344B11C03DAB5FCCA51A3FCD52B'
    if ($digests.Count -ne 1 -or $digests[0] -ne $expectedDigest) { throw 'APK signer does not match the expected official ECFC certificate.' }

    $app = Read-AndroidAppConfig $AndroidProjectRoot
    $badging = & (Join-Path $buildTools.FullName 'aapt.exe') dump badging $apk 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Could not inspect APK package metadata.' }
    $packageLine = @($badging | Where-Object { $_ -match '^package: ' }) | Select-Object -First 1
    $name = [regex]::Match($packageLine, "name='([^']+)'").Groups[1].Value
    $versionName = [regex]::Match($packageLine, "versionName='([^']+)'").Groups[1].Value
    $versionCode = [regex]::Match($packageLine, "versionCode='([^']+)'").Groups[1].Value
    if ($name -ne 'fans.ecfc.app' -or $name -ne $app.expo.android.package -or $versionName -ne $app.expo.version -or $versionCode -ne [string]$app.expo.android.versionCode) {
        throw 'APK package or version does not match app.json.'
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($apk)
    try {
        if (-not $zip.GetEntry('assets/index.android.bundle')) { throw 'APK does not contain the embedded JS bundle.' }
        $abis = @($zip.Entries | Where-Object { $_.FullName -match '^lib/([^/]+)/[^/]+$' } | ForEach-Object { $_.FullName.Split('/')[1] } | Sort-Object -Unique)
        if ($abis.Count -eq 0) { throw 'APK has no native ABI libraries.' }
    } finally { $zip.Dispose() }

    if (-not (Test-Path -LiteralPath $OutputDirectory -PathType Container)) { New-Item -ItemType Directory -Path $OutputDirectory | Out-Null }
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $destination = Join-Path $OutputDirectory "ECFC-$versionName-release-$BuildLabel-$stamp.apk"
    [System.IO.File]::Copy((Resolve-Path -LiteralPath $apk).Path, $destination, $false)
    $hash = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash
    Write-Output "APK_PATH=$destination"
    Write-Output "APK_PACKAGE=$name"
    Write-Output "APK_VERSION=$versionName"
    Write-Output "APK_VERSION_CODE=$versionCode"
    Write-Output "APK_BYTES=$((Get-Item -LiteralPath $destination).Length)"
    Write-Output "APK_SHA256=$hash"
    Write-Output "CERT_SHA256=$expectedDigest"
    Write-Output "APK_ABIS=$($abis -join ',')"
    Write-Output 'APK_SIGNATURE=VERIFIED'
    Write-Output 'APK_JS_BUNDLE=PRESENT'
} finally {
    foreach ($name in $signingNames) { Remove-Item -LiteralPath ('Env:' + $name) -ErrorAction SilentlyContinue }
    Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
    $storeSecret = $null
    $keySecret = $null
    Write-Output 'SIGNING_ENV_CLEARED=YES'
}
