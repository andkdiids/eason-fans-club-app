import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { buildGlobalSharePayload } from '../src/lib/global-share'
import { parseQrScanPayload } from '../src/lib/qr-scan-routing'
import { profileRouteForUid } from '../src/lib/user-identity'

const root = process.cwd()
const read = (file: string) => readFileSync(path.join(root, file), 'utf8')

test('my QR encodes the canonical public profile URL and scanner resolves it to the app profile', () => {
  const payload = buildGlobalSharePayload({ kind: 'profile', uid: 1, nickname: '院友' }, 'web')
  assert.equal(payload.canonicalUrl, 'https://ecfc.fans/user/00001')
  assert.deepEqual(parseQrScanPayload(payload.canonicalUrl!), { kind: 'user', uid: 1 })
  assert.deepEqual(profileRouteForUid(1), { pathname: '/user/[uid]', params: { uid: '00001' } })
})

test('the profile secondary menu only exposes self QR after profile data is loaded and keeps the existing scanner', () => {
  const source = read('src/components/FullProfileV7View.tsx')
  assert.match(source, /QRCode value=\{profileUrl\}/)
  assert.doesNotMatch(source, /function ProfileMyQrOverlay[\s\S]*?<Avatar[\s\S]*?私家E院 Logo/)
  assert.match(source, /QRCode value=\{profileUrl\}[\s\S]*?logo=\{require\('\.\.\/\.\.\/assets\/images\/icon\.png'\)\}/)
  assert.match(source, /buildGlobalSharePayload\(\{ kind: 'profile', uid/)
  assert.match(source, /if \(!isSelf \|\| !profile\) return[\s\S]*setRootOverlay\(<ProfileMyQrOverlay profile=\{profile\} profileUrl=\{profileQrUrl \?\? undefined\}/)
  assert.match(source, /function ProfileQrActionsOverlay[\s\S]*isSelf \? <Pressable[\s\S]*我的二维码/)
  assert.match(source, /setRootOverlay\(<ProfileQrActionsOverlay isSelf=\{isSelf\}/)
  assert.match(source, /const openScanner = useCallback\(\(\) => \{\s*setRootOverlay\(null\)\s*router\.push\('\/scanner'\)/)
  const scanner = read('app/scanner.tsx')
  assert.match(scanner, /parseQrScanPayload\(data\)/)
  assert.match(scanner, /profileApi\.lookup\(target\.uid\)/)
  assert.match(scanner, /profileRouteForUid\(target\.uid\)/)
})
