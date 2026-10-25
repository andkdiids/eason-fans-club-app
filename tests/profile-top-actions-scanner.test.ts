import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { parseQrScanPayload, qrUserRecordMatches } from '../src/lib/qr-scan-routing'
import { profileRouteForUid } from '../src/lib/user-identity'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('QR scanner parser recognizes canonical ECFC user and Post routes only', () => {
  assert.deepEqual(parseQrScanPayload('ecfc://user/00008'), { kind: 'user', uid: 8 })
  assert.deepEqual(parseQrScanPayload('https://ecfc.fans/user/8'), { kind: 'user', uid: 8 })
  assert.deepEqual(parseQrScanPayload('ecfc://post/post_123'), { kind: 'post', postId: 'post_123' })
  assert.deepEqual(parseQrScanPayload('https://ecfc.fans/post/post_123'), { kind: 'post', postId: 'post_123' })
  assert.deepEqual(parseQrScanPayload('https://ecfc.fans/posts/post_123'), { kind: 'post', postId: 'post_123' })
  assert.deepEqual(profileRouteForUid(8), { pathname: '/user/[uid]', params: { uid: '00008' } })
  assert.equal(parseQrScanPayload('ecfc://salon/42').kind, 'unsupported-ecfc')
  assert.equal(parseQrScanPayload('https://ecfc.fans/salon/42').kind, 'unsupported-ecfc')
})

test('QR user verification uses the public UID field, never an internal database ID', () => {
  assert.equal(qrUserRecordMatches({ id: 'internal-8', uid: '00008' }, 8), true)
  assert.equal(qrUserRecordMatches({ id: '8', publicUid: 8 }, 8), false)
  assert.equal(qrUserRecordMatches({ id: 'internal-8', uid: 9 }, 8), false)
})

test('web QR payloads are previewed, HTTP is marked insecure, and unsafe schemes are blocked', () => {
  assert.deepEqual(parseQrScanPayload('https://example.com/path'), {
    kind: 'external', url: 'https://example.com/path', hostname: 'example.com', secure: true, ecfcHost: false,
  })
  assert.deepEqual(parseQrScanPayload('http://example.com'), {
    kind: 'external', url: 'http://example.com/', hostname: 'example.com', secure: false, ecfcHost: false,
  })
  for (const value of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/plain,hello', 'intent://scan', 'custom://execute']) {
    assert.deepEqual(parseQrScanPayload(value), { kind: 'blocked' }, value)
  }
  assert.deepEqual(parseQrScanPayload('院友活动二维码'), { kind: 'text', value: '院友活动二维码' })
})

test('scanner confirms external links, guards repeated camera frames, and stops camera off-screen', () => {
  const scanner = read('app/scanner.tsx')
  const root = read('app/_layout.tsx')
  assert.match(scanner, /useCameraPermissions\(\)/)
  assert.match(scanner, /permission\?\.canAskAgain \? void requestPermission\(\) : void Linking\.openSettings\(\)/)
  assert.match(scanner, /barcodeTypes: \['qr'\]/)
  assert.match(scanner, /scanLock\.current/)
  assert.match(scanner, /active=\{cameraActive\}/)
  assert.match(scanner, /focused && appActive && !scanState/)
  assert.match(scanner, /AppState\.addEventListener\('change'/)
  assert.match(scanner, /openBrowserAsync\(scanState\.target\.url\)/)
  assert.doesNotMatch(scanner, /Linking\.openURL\(/)
  assert.match(scanner, /即将打开/)
  assert.match(scanner, /连接可能不安全/)
  assert.match(scanner, /user\.uid\)|qrUserRecordMatches/)
  assert.match(root, /Stack\.Screen name="scanner"/)
  assert.match(root, /Stack\.Screen name="profile-settings"/)
  assert.match(root, /Stack\.Screen name="profile-privacy"/)
})

test('camera capability is Expo SDK 57 camera with QR support and only camera permission added', () => {
  const packageJson = read('package.json')
  const appConfig = read('app.json')
  const plugin = read('plugins/withOptionalCameraFeature.js')

  assert.match(packageJson, /"expo-camera": "~57\.0\.6"/)
  assert.match(appConfig, /"expo-camera"/)
  assert.match(appConfig, /"recordAudioAndroid": false/)
  assert.match(appConfig, /withOptionalCameraFeature/)
  assert.match(appConfig, /"cameraPermission": "私家E院需要相机权限以扫描二维码。"/)
  assert.match(plugin, /android\.hardware\.camera/)
  assert.match(plugin, /'android:required': 'false'/)
})
