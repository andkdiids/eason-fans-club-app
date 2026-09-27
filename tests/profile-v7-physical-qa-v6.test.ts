import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { coarseProfileIpRegion } from '../src/lib/profile-ip-region'
import { parseQrScanPayload } from '../src/lib/qr-scan-routing'
import { THEME_REVEAL_DURATION_MS } from '../src/theme/theme-transition'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('Theme starts one continuous 520ms color circle before committing live UI', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  const toggle = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt ='), provider.indexOf('const onTransitionCommit ='))
  assert.equal(THEME_REVEAL_DURATION_MS, 520)
  assert.match(layer, /REVEAL_DURATION_MS = 520/)
  assert.match(layer, /REVEAL_FEATHER_DP = 26/)
  assert.match(layer, /REVEAL_COMMIT_PROGRESS = 0\.84/)
  assert.equal((layer.match(/<Circle /g) || []).length, 1)
  assert.equal((layer.match(/<RadialGradient /g) || []).length, 1)
  assert.match(layer, /useAnimatedReaction\([\s\S]*runOnJS\(commit\)\(\)/)
  assert.match(layer, /transform: \[\{ scale: interpolate\(progress\.value/)
  assert.match(layer, /Easing\.bezier\(0\.18, 0\.22, 0\.58, 1\)/)
  assert.match(toggle, /if \(!canReveal\) setPreferenceState\(next\)/)
  assert.match(toggle, /setTransition\(geometry && !reduceMotion/)
  assert.match(provider, /const onTransitionCommit = useCallback[\s\S]*active\?\.id === id\) setPreferenceState\(active\.target\)/)
  assert.match(provider, /activeTransitionRef\.current = canReveal \? \{ id, target: next \} : null/)
  assert.match(provider, /current\?\.id === id \? null : current/)
  assert.match(provider, /darkColors\.background : lightColors\.background/)
  assert.doesNotMatch(provider + layer, /ViewShot|captureRef|<Image|<Mask(?:\s|>)|rootContent.*scale/)
})

test('History expands one entry-measured surface on the UI thread and keeps Profile mounted', () => {
  const history = read('app/profile-history.tsx')
  const profile = read('src/components/FullProfileV7View.tsx')
  const entry = read('src/components/FullProfileView.tsx')
  assert.match(entry, /historyAnchor\.current\?\.measureInWindow\(\(x, y, width, height\)/)
  assert.match(history, /originOverride\.x - rootFrame\.x/)
  assert.match(history, /localOrigin\.width \/ rootFrame\.width/)
  assert.match(history, /localOrigin\.height \/ rootFrame\.height/)
  assert.equal((history.match(/testID="profile-history-expansion-surface"/g) || []).length, 1)
  assert.match(history, /duration: sourceIsValid \? 410 : 250/)
  assert.match(history, /duration: sourceIsValid \? 310 : 220/)
  assert.match(history, /scaleX: interpolate\(progress\.value/)
  assert.match(history, /scaleY: interpolate\(progress\.value/)
  assert.match(history, /opacity: interpolate\(progress\.value, \[0, 0\.82, 0\.96, 1\]/)
  assert.doesNotMatch(history, /<Mask(?:\s|>)|useAnimatedProps|requestAnimationFrame/)
  assert.match(profile, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\}/)
  assert.doesNotMatch(profile, /<Modal[\s\S]*ProfileHistoryContent/)
  const open = profile.slice(profile.indexOf('const openHistory ='), profile.indexOf('const selectCollectionKind ='))
  assert.doesNotMatch(open, /router\.push|loadContent|loadProfile|setContent/)
})

test('Hero moves only the identity column upward and renders a safe optional Server IP label', () => {
  const hero = read('src/components/FullProfileView.tsx')
  const api = read('src/api/phase4.ts')
  assert.match(hero, /avatarFrame: \{ width: 64, height: 64/)
  assert.match(hero, /identityTextLowered: \{ transform: \[\{ translateY: 12 \}\] \}/)
  const identity = hero.slice(hero.indexOf('testID="profile-identity-text"'), hero.indexOf('testID="profile-follower-count"'))
  assert.ok(identity.indexOf('identityUid') < identity.indexOf('profile-hero-ip-region'))
  assert.ok(identity.indexOf('profile-hero-ip-region') < identity.indexOf('heroMetrics'))
  assert.match(identity, /profile\.ipRegion \? <Text numberOfLines=\{1\} ellipsizeMode="tail"/)
  assert.match(hero, /heroIdentityBlock: \{ alignSelf: 'stretch', marginHorizontal: 16/)
  assert.match(hero, /heroBio: \{ marginTop: 14/)
  assert.match(api, /ipRegion: coarseProfileIpRegion\(record\.ipRegion\)/)
  assert.doesNotMatch(api, /ipRegion:.*profile\.|ipRegion:.*location|ipRegion:.*GPS/i)
  assert.equal(coarseProfileIpRegion('广东'), '广东')
  assert.equal(coarseProfileIpRegion('日本'), '日本')
  assert.equal(coarseProfileIpRegion(undefined), null)
  assert.equal(coarseProfileIpRegion('192.168.1.1'), null)
  assert.equal(coarseProfileIpRegion('2001:db8::1'), null)
  assert.equal(coarseProfileIpRegion('22.5,113.9'), null)
  assert.equal(coarseProfileIpRegion('https://example.com'), null)
})

test('locked Web Post QR still opens native Post Detail', () => {
  const scanner = read('app/scanner.tsx')
  assert.deepEqual(parseQrScanPayload('https://ecfc.fans/posts/post_123'), { kind: 'post', postId: 'post_123' })
  assert.match(scanner, /target\.kind === 'post'[\s\S]*router\.push\(postDetailRoute\(target\.postId\)\)/)
  assert.deepEqual(parseQrScanPayload('javascript:alert(1)'), { kind: 'blocked' })
})
