import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { UpdateController, type UpdateDependencies } from '../src/features/app-update/controller'
import { downloadUpdateApk, type DownloadIO } from '../src/features/app-update/download-core'
import { cleanupUpdateCacheEntries, UPDATE_APK_CACHE_TTL_MS } from '../src/features/app-update/cleanup-cache-core'
import { ANDROID_DOWNLOAD_URL, compareUpdate, parseUpdateManifest, UPDATE_FALLBACK_NOTE, validateDownloadRedirect, validateDownloadUrl, type UpdateManifest } from '../src/features/app-update/model'
import { createAutoUpdateSessionGuard } from '../src/features/app-update/auto-check-session'

const local = { packageName: 'fans.ecfc.app', versionName: '1.0.0-beta.19', versionCode: 19 }
const apkSha256 = 'ab'.repeat(32)
const update: UpdateManifest = { platform: 'android', versionName: '1.0.0-beta.20', versionCode: 20, minimumVersionCode: 19, forceUpdate: false, downloadUrl: ANDROID_DOWNLOAD_URL, apkSha256, releaseNotes: ['修复问题'] }

test('Beta.21 code31 and code32 both discover code33 with an unchanged version name', () => {
  const next = { ...update, versionName: '1.0.0-beta.21', versionCode: 33 }
  for (const versionCode of [31, 32]) {
    assert.deepEqual(compareUpdate({ ...local, versionName: next.versionName, versionCode }, next), { available: true, mandatory: false })
  }
  assert.deepEqual(compareUpdate({ ...local, versionName: next.versionName, versionCode: 33 }, next), { available: false, mandatory: false })
})

function dependencies(overrides: Partial<UpdateDependencies> = {}): UpdateDependencies {
  return {
    getInstalledVersion: async () => local,
    getManifest: async () => update,
    prepareApk: async (_update, progress) => { progress(50); progress(100); return 'file:///cache/ecfc-updates/ecfc-20.apk' },
    canRequestInstall: async () => true,
    openInstallSettings: async () => undefined,
    openInstaller: async () => undefined,
    ...overrides,
  }
}

test('versionCode detects Beta.21 updates even when versionName stays the same', () => {
  const installed30 = { packageName: 'fans.ecfc.app', versionName: '1.0.0-beta.21', versionCode: 30 }
  const available31 = { ...update, versionName: '1.0.0-beta.21', versionCode: 31 }
  const installed31 = { ...installed30, versionCode: 31 }
  const available32 = { ...update, versionName: '1.0.0-beta.21', versionCode: 32 }

  assert.deepEqual(compareUpdate(installed30, available31), { available: true, mandatory: false })
  assert.deepEqual(compareUpdate(installed31, available32), { available: true, mandatory: false })
  assert.deepEqual(compareUpdate(installed31, available31), { available: false, mandatory: false })
})

test('cold start auto-check is guarded once per JavaScript session and a fresh session may check again', () => {
  const session = createAutoUpdateSessionGuard()
  assert.equal(session(), true)
  assert.equal(session(), false)
  assert.equal(createAutoUpdateSessionGuard()(), true)
})

test('automatic newer-version checks open the shared update state and dismiss only for this session', async () => {
  const controller = new UpdateController(dependencies())
  await controller.check('auto')
  assert.equal(controller.getState().phase, 'available')
  assert.equal(controller.getState().visible, true)
  assert.equal(controller.getState().update?.versionCode, 20)
  controller.dismiss()
  assert.equal(controller.getState().visible, false)

  const upToDate = new UpdateController(dependencies({ getManifest: async () => ({ ...update, versionCode: local.versionCode }) }))
  await upToDate.check('auto')
  assert.equal(upToDate.getState().phase, 'idle')
  assert.equal(upToDate.getState().visible, false)
})

test('update manifest size is validated and displayed by the existing modal', () => {
  const sized = parseUpdateManifest({ ...update, size: 180_000_000 })
  assert.equal(sized.size, 180_000_000)
  assert.throws(() => parseUpdateManifest({ ...update, size: 0 }), /INVALID_UPDATE_MANIFEST/)
  const source = readFileSync(path.join(process.cwd(), 'src/features/app-update/UpdateProvider.tsx'), 'utf8')
  assert.match(source, /update\.size[\s\S]*安装包大小/)
  assert.match(source, /立即更新/)
  assert.match(source, /稍后更新/)
})

test('startup auto-check is non-blocking, independent from cleanup, and not retriggered by foreground or navigation', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/features/app-update/UpdateProvider.tsx'), 'utf8')
  const startupStart = source.indexOf("if (Platform.OS === 'android' && claimAutoUpdateCheckForSession())")
  const appStateStart = source.indexOf("AppState.addEventListener('change'")
  assert.ok(startupStart >= 0 && appStateStart > startupStart)
  const startup = source.slice(startupStart, appStateStart)
  assert.match(startup, /void controller\.check\('auto'\)/)
  assert.match(startup, /void cleanupExpiredAndroidUpdates\(\)/)
  assert.ok(startup.indexOf("controller.check('auto')") < startup.indexOf('cleanupExpiredAndroidUpdates'))
  const appState = source.slice(appStateStart, source.indexOf('return () =>', appStateStart))
  assert.doesNotMatch(appState, /controller\.check\('auto'\)/)
  assert.match(source, /createAutoUpdateSessionGuard/)
  assert.match(source, /\[\]\)/)
})

test('optional updates can be dismissed; forced and minimum-version updates cannot', async () => {
  const optional = new UpdateController(dependencies())
  await optional.check('manual')
  optional.dismiss()
  assert.equal(optional.getState().visible, false)
  for (const manifest of [{ ...update, forceUpdate: true }, { ...update, minimumVersionCode: 20 }]) {
    const forced = new UpdateController(dependencies({ getManifest: async () => manifest }))
    await forced.check('auto')
    forced.dismiss()
    assert.equal(forced.getState().mandatory, true)
    assert.equal(forced.getState().visible, true)
  }
})

test('only the ECFC-owned download endpoint is accepted; redirects must stay HTTPS', () => {
  for (const url of ['http://ecfc.fans/a.apk', 'file:///a.apk', 'javascript:alert(1)', 'intent://x', 'data:text/plain,x', 'https://other.example/a.apk', 'https://user:pass@ecfc.fans/a.apk', 'https://ecfc.fans:443/a.apk', 'https://ecfc.fans:444/a.apk']) {
    assert.throws(() => validateDownloadUrl(url), url)
  }
  assert.equal(validateDownloadUrl(ANDROID_DOWNLOAD_URL), ANDROID_DOWNLOAD_URL)
  assert.throws(() => validateDownloadUrl(`${ANDROID_DOWNLOAD_URL}?path=/etc/passwd`))
  assert.equal(validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://media.ecfc.fans/android/releases/app.apk'), 'https://media.ecfc.fans/android/releases/app.apk')
  assert.throws(() => validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://media.ecfc.fans.evil.example/android/releases/app.apk'))
  assert.equal(validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://media.ecfc.fans/media/android/releases/app.apk'), 'https://media.ecfc.fans/media/android/releases/app.apk')
  assert.throws(() => validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://media.ecfc.fans/android/releases/app.json'))
  assert.throws(() => validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://bucket.cos.ap-shanghai.myqcloud.com/android/releases/app.apk?q-signature=temporary'))
  assert.throws(() => validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'http://bucket.example/app.apk'))
  assert.throws(() => validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://127.0.0.1/app.apk'))
  assert.throws(() => validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://bucket.example:443/app.apk'))
  assert.throws(() => validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://evil.example/app.apk?q-signature=temporary'))
  assert.throws(() => validateDownloadRedirect(update.downloadUrl, update.downloadUrl, 'https://bucket.cos.ap-shanghai.myqcloud.com/android/releases/app.apk'))
})

test('missing release notes use the fallback; malformed metadata is rejected', () => {
  const { releaseNotes: _notes, ...withoutNotes } = update
  assert.deepEqual(parseUpdateManifest(withoutNotes).releaseNotes, [UPDATE_FALLBACK_NOTE])
  const notes = Array.from({ length: 14 }, (_, index) => `${index}-${'更新'.repeat(150)}`)
  assert.deepEqual(parseUpdateManifest({ ...update, releaseNotes: notes }).releaseNotes, notes)
  assert.throws(() => parseUpdateManifest({ ...update, minimumVersionCode: 21 }))
  assert.throws(() => parseUpdateManifest({ ...update, versionCode: '20' }))
  assert.throws(() => parseUpdateManifest({ ...update, releaseNotes: ['x'.repeat(501)] }))
  assert.throws(() => parseUpdateManifest({ ...update, apkSha256: 'abc' }))
  assert.equal(parseUpdateManifest({ ...update, apkSha256: apkSha256.toUpperCase() }).apkSha256, apkSha256)
})

test('manual network failures are visible; automatic failures remain silent', async () => {
  const failure = dependencies({ getManifest: async () => { throw new Error('offline') } })
  const automatic = new UpdateController(failure)
  await automatic.check('auto')
  assert.equal(automatic.getState().visible, false)
  assert.equal(automatic.getState().installed?.versionName, local.versionName)
  const manual = new UpdateController(failure)
  await manual.check('manual')
  assert.equal(manual.getState().message, '暂时无法获取版本信息，请稍后重试。')
  assert.equal(manual.getState().visible, true)
})

test('manual up-to-date result displays the installed version', async () => {
  const controller = new UpdateController(dependencies({ getManifest: async () => ({ ...update, versionCode: 19 }) }))
  await controller.check('manual')
  assert.equal(controller.getState().phase, 'up-to-date')
  assert.equal(controller.getState().installed?.versionName, '1.0.0-beta.19')
})

test('a manual check during the startup check shares the request and reports failures', async () => {
  let requests = 0
  let rejectRequest!: (error: Error) => void
  const pending = new Promise<UpdateManifest>((_resolve, reject) => { rejectRequest = reject })
  const controller = new UpdateController(dependencies({ getManifest: () => { requests += 1; return pending } }))
  const automatic = controller.check('auto')
  await Promise.resolve()
  const manual = controller.check('manual')
  rejectRequest(new Error('offline'))
  await Promise.all([automatic, manual])
  assert.equal(requests, 1)
  assert.equal(controller.getState().visible, true)
  assert.equal(controller.getState().message, '暂时无法获取版本信息，请稍后重试。')
})

test('a failed download can be retried; permission return reuses the downloaded APK', async () => {
  let attempts = 0
  let permitted = false
  let opened = 0
  const phases: string[] = []
  const controller = new UpdateController(dependencies({
    prepareApk: async (_update, progress) => { attempts += 1; if (attempts === 1) throw new Error('offline'); progress(70); return 'file:///cache/ecfc-updates/ecfc-20.apk' },
    canRequestInstall: async () => permitted,
    openInstaller: async () => { opened += 1 },
  }))
  controller.subscribe((state) => { phases.push(`${state.phase}:${state.progress}`) })
  await controller.check('manual')
  await controller.downloadAndInstall()
  assert.equal(controller.getState().phase, 'error')
  await controller.downloadAndInstall()
  assert.equal(controller.getState().phase, 'ready')
  assert.equal(opened, 0)
  assert.equal(attempts, 2)
  await controller.continueInstall()
  assert.equal(controller.getState().phase, 'permission')
  permitted = true
  await controller.refreshPermission()
  assert.equal(controller.getState().phase, 'ready')
  await controller.continueInstall()
  assert.equal(opened, 1)
  assert.equal(attempts, 2)
  assert.ok(phases.includes('downloading:70'))
})

test('backgrounding hides the dialog without cancelling the single download and restores live progress', async () => {
  let resolveDownload!: (uri: string) => void
  let emitProgress!: (progress: number | null) => void
  let calls = 0
  const controller = new UpdateController(dependencies({
    prepareApk: async (_manifest, progress) => {
      calls += 1
      emitProgress = progress
      return new Promise((resolve) => { resolveDownload = resolve })
    },
  }))
  await controller.check('manual')
  const download = controller.downloadAndInstall()
  emitProgress(37)
  controller.hideDownloadDialog()
  assert.equal(controller.getState().visible, false)
  assert.equal(controller.getState().phase, 'downloading')
  controller.showDownloadStatus()
  assert.equal(controller.getState().visible, true)
  assert.equal(controller.getState().progress, 37)
  const duplicate = controller.downloadAndInstall()
  resolveDownload('file:///cache/ecfc-updates/ecfc-20.apk')
  await Promise.all([download, duplicate])
  assert.equal(calls, 1)
  assert.equal(controller.getState().phase, 'ready')
  assert.equal(controller.getState().progress, 100)
})

test('a hidden completed download shows an in-app notice that reopens the verified install state', () => {
  const provider = readFileSync(path.join(process.cwd(), 'src/features/app-update/UpdateProvider.tsx'), 'utf8')
  assert.match(provider, /lastPhase\.current === 'downloading' && next\.phase === 'ready' && !next\.visible/u)
  assert.match(provider, /setCompletionNoticeVisible\(true\)/u)
  assert.match(provider, /completionNoticePending\.current = true/u)
  assert.match(provider, /onView=\{\(\) => \{ setCompletionNoticeVisible\(false\); controller\.showDownloadStatus\(\) \}\}/u)
  assert.match(provider, /<Text style=\{styles\.primaryText\}>查看更新<\/Text>/u)
  assert.doesNotMatch(provider, /Alert\.alert/u)
})

test('cancelling a download aborts it and leaves a retryable update state', async () => {
  const captured: { signal?: AbortSignal } = {}
  const controller = new UpdateController(dependencies({
    prepareApk: async (_manifest, _progress, nextSignal) => {
      captured.signal = nextSignal
      return new Promise((_resolve, reject) => nextSignal?.addEventListener('abort', () => reject(new Error('DOWNLOAD_CANCELLED')), { once: true }))
    },
  }))
  await controller.check('manual')
  const download = controller.downloadAndInstall()
  controller.cancelDownload()
  await download
  assert.equal(captured.signal?.aborted, true)
  assert.equal(controller.getState().phase, 'available')
  assert.equal(controller.getState().progress, null)
  assert.match(controller.getState().message || '', /已取消下载/u)
})

test('APK digest mismatch is visible and the installer is never opened', async () => {
  let opened = 0
  const controller = new UpdateController(dependencies({
    prepareApk: async () => { throw new Error('APK_SHA256_MISMATCH') },
    openInstaller: async () => { opened += 1 },
  }))
  await controller.check('manual')
  await controller.downloadAndInstall()
  assert.equal(controller.getState().phase, 'error')
  assert.equal(controller.getState().message, '更新文件校验失败，请重新下载。')
  assert.equal(opened, 0)
})

test('a permission change while opening the installer preserves the downloaded APK', async () => {
  let allowed = true
  let downloads = 0
  let opens = 0
  const controller = new UpdateController(dependencies({
    prepareApk: async () => { downloads += 1; return 'file:///cache/ecfc-updates/ecfc-20.apk' },
    canRequestInstall: async () => allowed,
    openInstaller: async () => { opens += 1; if (opens === 1) { allowed = false; throw new Error('permission changed') } },
  }))
  await controller.check('manual')
  await controller.downloadAndInstall()
  assert.equal(controller.getState().phase, 'ready')
  await controller.continueInstall()
  assert.equal(controller.getState().phase, 'permission')
  allowed = true
  await controller.continueInstall()
  assert.equal(opens, 2)
  assert.equal(downloads, 1)
})

function downloadIO(failRead = false) {
  const files = new Map<string, Uint8Array[]>()
  let requests = 0
  const io: DownloadIO = {
    fetch: async () => {
      requests += 1
      let part = 0
      return { status: 200, headers: { get: (name) => name === 'content-length' ? '4' : null }, body: new ReadableStream<Uint8Array>({
        pull(stream) { if (part++ === 0) stream.enqueue(new Uint8Array([1, 2])); else if (failRead) stream.error(new Error('offline')); else { stream.enqueue(new Uint8Array([3, 4])); stream.close() } },
      }) }
    },
    exists: async (uri) => files.has(uri),
    remove: async (uri) => { files.delete(uri) },
    open: async (uri) => { files.set(uri, []); return { write: async (chunk) => { files.get(uri)!.push(chunk) }, close: async () => undefined, abort: async () => undefined } },
    move: async (from, to) => { files.set(to, files.get(from)!); files.delete(from) },
    verify: async (uri, code, digest) => { assert.equal(code, 20); assert.equal(digest, apkSha256); if (!files.has(uri)) throw new Error('invalid') },
    availableDiskSpace: () => 1024 * 1024 * 1024,
  }
  return { io, files, requests: () => requests }
}

test('download progress is reported and a verified cached APK is reused', async () => {
  const { io, files, requests } = downloadIO()
  const progress: (number | null)[] = []
  await downloadUpdateApk(update, 'temp.part', 'final.apk', io, (value) => progress.push(value))
  assert.deepEqual(progress, [null, 50, 99, 100])
  assert.equal(files.has('temp.part'), false)
  assert.equal(files.has('final.apk'), true)
  await downloadUpdateApk(update, 'temp.part', 'final.apk', io, () => undefined)
  assert.equal(requests(), 1)
})

test('a cached APK with the wrong digest is discarded and fetched again', async () => {
  const fake = downloadIO()
  fake.files.set('final.apk', [new Uint8Array([0])])
  let verification = 0
  const verify = fake.io.verify
  fake.io.verify = async (...args) => {
    verification += 1
    if (verification === 1) throw new Error('APK_SHA256_MISMATCH')
    await verify(...args)
  }
  await downloadUpdateApk(update, 'temp.part', 'final.apk', fake.io, () => undefined)
  assert.equal(verification, 2)
  assert.equal(fake.requests(), 1)
  assert.equal(fake.files.has('final.apk'), true)
})

test('partial files are removed when downloading or signature verification fails', async () => {
  const failed = downloadIO(true)
  await assert.rejects(downloadUpdateApk(update, 'temp.part', 'final.apk', failed.io, () => undefined))
  assert.equal(failed.files.has('temp.part'), false)
  assert.equal(failed.files.has('final.apk'), false)
  const invalid = downloadIO()
  invalid.io.verify = async (_uri, _versionCode, _sha256) => { throw new Error('APK_SHA256_MISMATCH') }
  await assert.rejects(downloadUpdateApk(update, 'temp.part', 'final.apk', invalid.io, () => undefined))
  assert.equal(invalid.files.has('temp.part'), false)
  assert.equal(invalid.files.has('final.apk'), false)
})

test('known APK size is rejected before writing when available storage is insufficient', async () => {
  const fake = downloadIO()
  fake.io.availableDiskSpace = () => 7
  let opened = false
  const open = fake.io.open
  fake.io.open = async (uri) => { opened = true; return open(uri) }
  await assert.rejects(downloadUpdateApk(update, 'temp.part', 'final.apk', fake.io, () => undefined), /INSUFFICIENT_STORAGE_SPACE/)
  assert.equal(opened, false)
  assert.equal(fake.files.has('temp.part'), false)
  fake.io.availableDiskSpace = () => 0
  await assert.rejects(downloadUpdateApk(update, 'temp.part', 'final.apk', fake.io, () => undefined), /INSUFFICIENT_STORAGE_SPACE/)
})

test('startup cache cleanup removes partial files and expired APKs but preserves recent or unknown files', async () => {
  const now = 10 * UPDATE_APK_CACHE_TTL_MS
  const entries = [
    { uri: 'partial', name: 'ecfc-20.part', lastModified: now },
    { uri: 'expired', name: 'ecfc-19.apk', lastModified: now - UPDATE_APK_CACHE_TTL_MS - 1 },
    { uri: 'recent', name: 'ecfc-20.apk', lastModified: now },
    { uri: 'unrelated', name: 'other.apk', lastModified: now - 20 * UPDATE_APK_CACHE_TTL_MS },
  ]
  const removed: string[] = []
  await cleanupUpdateCacheEntries(entries, async (uri) => { removed.push(uri) }, now)
  assert.deepEqual(removed.sort(), ['expired', 'partial'])
})

test('a download redirect to an untrusted or non-HTTPS URL is not followed', async () => {
  const fake = downloadIO()
  let requests = 0
  fake.io.fetch = async () => { requests += 1; return { status: 302, headers: { get: () => 'http://other.example/file.apk' }, body: null } }
  await assert.rejects(downloadUpdateApk(update, 'temp.part', 'final.apk', fake.io, () => undefined))
  assert.equal(requests, 1)
  assert.equal(fake.files.has('temp.part'), false)
})

test('the Android installer validates package, version, signing certificate and permission', () => {
  const source = readFileSync(path.join(process.cwd(), 'modules/ecfc-app-update/android/src/main/java/expo/modules/ecfcupdate/EcfcAppUpdateModule.kt'), 'utf8')
  for (const required of ['fans.ecfc.app', 'GET_SIGNING_CERTIFICATES', 'APK_SIGNATURE_MISMATCH', 'APK_VERSION_MISMATCH', 'APK_SHA256_MISMATCH', 'MessageDigest.isEqual', '12954323F60A594D2AB69DCB93112E8EB0A63344B11C03DAB5FCCA51A3FCD52B', 'canRequestPackageInstalls', 'ACTION_MANAGE_UNKNOWN_APP_SOURCES', 'FileSystemFileProvider', 'FLAG_GRANT_READ_URI_PERMISSION']) assert.ok(source.includes(required), required)
})

test('Beta.21 code33 discovers code34 with an unchanged version name', () => {
  const next = { ...update, versionName: '1.0.0-beta.21', versionCode: 34 }
  const installed = { ...local, versionName: next.versionName, versionCode: 33 }
  assert.deepEqual(compareUpdate(installed, next), { available: true, mandatory: false })
  assert.deepEqual(compareUpdate({ ...installed, versionCode: 34 }, next), { available: false, mandatory: false })
})
