import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

const scriptPath = resolve('scripts/android-build.ps1')
const script = readFileSync(scriptPath, 'utf8')
const removeFixture = (root: string) => {
  const target = realpathSync(root)
  if (dirname(target) !== realpathSync(tmpdir())) throw new Error('Refusing to remove a fixture outside the temporary directory')
  rmSync(target, { recursive: true, force: true })
}

test('release automation uses Windows generic credentials and verifies the official APK', () => {
  assert.match(script, /CredReadW/)
  assert.match(script, /ECFC\.Android\.Release\.Store/)
  assert.match(script, /ECFC\.Android\.Release\.Key/)
  assert.match(script, /--no-daemon --console=plain/)
  assert.match(script, /:app:validateSigningRelease/)
  assert.match(script, /:app:assembleRelease/)
  assert.match(script, /apksigner\.bat/)
  assert.match(script, /12954323F60A594D2AB69DCB93112E8EB0A63344B11C03DAB5FCCA51A3FCD52B/)
  assert.match(script, /assets\/index\.android\.bundle/)
  assert.match(script, /File\]::Copy\([^\n]+\$false\)/)
  assert.match(script, /SIGNING_ENV_CLEARED=YES/)
  assert.doesNotMatch(script, /Read-Host|androiddebugkey|signingConfigs\.debug/)
})

test('debug task does not require release credentials', { skip: process.platform !== 'win32' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'ecfc-debug-check-'))
  try {
    writeFileSync(join(root, 'gradlew.bat'), '@echo off\r\necho DEBUG_WARNING 1>&2\r\necho DEBUG_WRAPPER_RAN\r\nexit /b 0\r\n')
    const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', scriptPath, '-Mode', 'Debug', '-AndroidProjectRoot', root], { encoding: 'utf8', timeout: 90000 })
    assert.equal(run.status, 0, [run.error?.message, run.stdout, run.stderr].filter(Boolean).join('\n'))
    assert.match(run.stdout, /DEBUG_WRAPPER_RAN/)
    assert.match(run.stdout, /DEBUG_WARNING/)
    assert.match(run.stdout, /DEBUG_BUILD=SUCCESS/)
    assert.doesNotMatch(run.stdout, /SIGNING_CHILD_ENV/)
  } finally { removeFixture(root) }
})

test('Windows PowerShell reads non-ASCII app configuration as UTF-8', { skip: process.platform !== 'win32' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'ecfc-config-check-'))
  try {
    const android = join(root, 'android')
    mkdirSync(android)
    writeFileSync(join(root, 'app.json'), JSON.stringify({ expo: { name: '私家E院', version: '1.0.0-beta.18', android: { package: 'fans.ecfc.app', versionCode: 18 } } }), 'utf8')
    const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', scriptPath, '-Mode', 'ConfigCheck', '-AndroidProjectRoot', android], { encoding: 'utf8', timeout: 90000 })
    assert.equal(run.status, 0, [run.error?.message, run.stdout, run.stderr].filter(Boolean).join('\n'))
    assert.match(run.stdout, /APP_PACKAGE=fans\.ecfc\.app/)
    assert.match(run.stdout, /APP_VERSION=1\.0\.0-beta\.18/)
    assert.match(run.stdout, /APP_VERSION_CODE=18/)
  } finally { removeFixture(root) }
})

test('a nonzero native Gradle exit remains a build failure', { skip: process.platform !== 'win32' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'ecfc-debug-failure-'))
  try {
    writeFileSync(join(root, 'gradlew.bat'), '@echo off\r\necho FAKE_BUILD_ERROR 1>&2\r\nexit /b 7\r\n')
    const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', scriptPath, '-Mode', 'Debug', '-AndroidProjectRoot', root], { encoding: 'utf8', timeout: 90000 })
    assert.notEqual(run.status, 0)
    assert.match(run.stdout + run.stderr, /Debug build failed with exit code 7/)
    assert.doesNotMatch(run.stdout, /DEBUG_BUILD=SUCCESS/)
  } finally { removeFixture(root) }
})

test('missing release credentials fail without running Gradle or prompting', { skip: process.platform !== 'win32' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'ecfc-missing-signing-'))
  try {
    const fakeKeystore = join(root, 'fixture.bin')
    writeFileSync(fakeKeystore, 'non-secret fixture')
    writeFileSync(join(root, 'gradlew.bat'), '@echo off\r\necho MUST_NOT_RUN\r\nexit /b 0\r\n')
    const missing = `ECFC.TEST.MISSING.${process.pid}.${Date.now()}`
    const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', scriptPath, '-Mode', 'CredentialCheck', '-AndroidProjectRoot', root, '-KeystorePath', fakeKeystore, '-StoreCredentialTarget', missing, '-KeyCredentialTarget', missing], { encoding: 'utf8', timeout: 90000 })
    assert.notEqual(run.status, 0)
    assert.match(run.stdout + run.stderr, /credential\s+is missing or unavailable/i)
    assert.doesNotMatch(run.stdout + run.stderr, /MUST_NOT_RUN|Read-Host/i)
    assert.match(run.stdout, /SIGNING_ENV_CLEARED=YES/)
  } finally { removeFixture(root) }
})
