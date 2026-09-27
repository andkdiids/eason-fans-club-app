import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { parseQrScanPayload } from '../src/lib/qr-scan-routing'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('Theme has one fixed-size feathered circle in the destination surface with no screenshot or stacked rings', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  const colors = read('src/theme/colors.ts')
  assert.match(provider, /color: next === 'dark' \? darkColors\.background : lightColors\.background/)
  assert.match(colors, /background: '#FAFAF8'/)
  assert.match(colors, /background: '#121212'/)
  assert.doesNotMatch(provider, /darkColors\.accent : lightColors\.accent/)
  assert.match(layer, /REVEAL_FEATHER_DP = 26/)
  assert.match(layer, /REVEAL_DURATION_MS = 520/)
  assert.match(layer, /TEXTURE_RADIUS_DP = 256/)
  assert.equal((layer.match(/<Circle /g) || []).length, 1)
  assert.equal((layer.match(/<RadialGradient /g) || []).length, 1)
  assert.match(layer, /featherStart = Math\.max\(0, 1 - REVEAL_FEATHER_DP \/ radius\)/)
  assert.match(layer, /transform: \[\{ scale: interpolate\(progress\.value/)
  assert.match(layer, /withTiming\(1, \{ duration: REVEAL_DURATION_MS, easing: Easing\.bezier\(0\.18, 0\.22, 0\.58, 1\) \}/)
  assert.doesNotMatch(layer, /<Mask(?:\s|>)|animatedProps|useAnimatedProps|ViewShot|<Image|captureRef/)
  assert.match(provider, /<ThemeTransitionLayer key=\{transition\.id\}/)
  assert.match(provider, /current\?\.id === id \? null : current/)
})

test('History uses one source-anchored expansion surface, while Profile stays mounted', () => {
  const history = read('app/profile-history.tsx')
  const profile = read('src/components/FullProfileV7View.tsx')
  assert.match(history, /opacity: progress\.value/)
  assert.match(history, /translateY: 8 \* \(1 - progress\.value\)/)
  assert.match(history, /duration: sourceIsValid \? 410 : 250/)
  assert.match(history, /duration: sourceIsValid \? 310 : 220/)
  assert.match(history, /testID="profile-history-expansion-surface"/)
  assert.doesNotMatch(history, /profile-history-radial-surface|<Mask(?:\s|>)|sourceCenterX|finalRadius/)
  assert.match(profile, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\}/)
  assert.doesNotMatch(profile, /<Modal[\s\S]*ProfileHistoryContent/)
  const open = profile.slice(profile.indexOf('const openHistory ='), profile.indexOf('const selectCollectionKind ='))
  assert.doesNotMatch(open, /router\.push|loadContent|loadProfile|setContent/)
})

test('Hero bio starts at the avatar-side outer inset, spans the width, and is not duplicated', () => {
  const hero = read('src/components/FullProfileView.tsx')
  assert.match(hero, /heroIdentityBlock: \{ alignSelf: 'stretch', marginHorizontal: 16/)
  assert.match(hero, /heroBio: \{ marginTop: 14/)
  assert.doesNotMatch(hero, /heroBio: \{[^}]*marginLeft/)
  assert.match(hero, /<View style=\{styles\.identityRow\}>[\s\S]*<View style=\{styles\.heroMetrics\}[\s\S]*\{bio \? <Text/)
  assert.equal((hero.match(/testID="profile-hero-bio"/g) || []).length, 1)
  assert.match(hero, /numberOfLines=\{3\} ellipsizeMode="tail"/)
})

test('real Web Post share QR resolves natively before external HTTPS, while unknown ECFC URLs stay explicit', () => {
  const parser = read('src/lib/qr-scan-routing.ts')
  const scanner = read('app/scanner.tsx')
  assert.deepEqual(parseQrScanPayload('https://ecfc.fans/posts/post_123'), { kind: 'post', postId: 'post_123' })
  assert.deepEqual(parseQrScanPayload('https://www.ecfc.fans/posts/post_123?focus=reply'), { kind: 'post', postId: 'post_123' })
  assert.deepEqual(parseQrScanPayload('https://ecfc.fans/salon/42'), { kind: 'unsupported-ecfc' })
  assert.equal(parseQrScanPayload('https://example.com/posts/post_123').kind, 'external')
  assert.deepEqual(parseQrScanPayload('javascript:alert(1)'), { kind: 'blocked' })
  assert.ok(parser.indexOf('if (ecfcHost && scheme') < parser.indexOf("return { kind: 'external'"))
  assert.match(scanner, /target\.kind === 'post'[\s\S]*router\.push\(postDetailRoute\(target\.postId\)\)/)
  assert.match(scanner, /target\.kind === 'external'[\s\S]*setScanState\(\{ kind: 'external', target \}\)/)
})
