import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { coarseProfileIpRegion } from '../src/lib/profile-ip-region'
import { parseQrScanPayload } from '../src/lib/qr-scan-routing'
import { THEME_REVEAL_DURATION_MS, THEME_REVEAL_FEATHER_DP } from '../src/theme/theme-transition'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('Theme uses one opaque destination-color circle with only one continuous feathered edge', () => {
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const colors = read('src/theme/colors.ts')
  assert.equal(THEME_REVEAL_DURATION_MS, 520)
  assert.equal(THEME_REVEAL_FEATHER_DP, 26)
  assert.match(layer, /REVEAL_DURATION_MS = 520/)
  assert.match(layer, /REVEAL_COMMIT_PROGRESS = 0\.84/)
  assert.match(layer, /REVEAL_FEATHER_DP = 26/)
  assert.equal((layer.match(/<Circle /g) || []).length, 1)
  assert.equal((layer.match(/<RadialGradient /g) || []).length, 1)
  assert.match(layer, /<Stop offset=\{featherStart\} stopColor=\{transition\.color\} stopOpacity=\{1\}/)
  assert.match(layer, /<Stop offset=\{1\} stopColor=\{transition\.color\} stopOpacity=\{0\}/)
  assert.doesNotMatch(layer, /centerAlpha|opacity: interpolate\(progress\.value|<Image|<Mask(?:\s|>)|ViewShot/)
  assert.match(layer, /useAnimatedReaction\([\s\S]*runOnJS\(commit\)\(\)/)
  assert.match(provider, /color: next === 'dark' \? darkColors\.background : lightColors\.background/)
  assert.match(provider, /activeTransitionRef\.current = canReveal \? \{ id, target: next \} : null/)
  assert.match(provider, /current\?\.id === id \? null : current/)
  assert.match(colors, /background: '#FAFAF8'/)
  assert.match(colors, /background: '#121212'/)
  assert.doesNotMatch(provider + layer, /captureRef|ViewShot|rootContent.*scale/)
})

test('History first frame stays invisible, reveals chrome late, and fetches only after the shell opens', () => {
  const history = read('app/profile-history.tsx')
  const profile = read('src/components/FullProfileV7View.tsx')
  assert.match(history, /const progress = useSharedValue\(0\)/)
  assert.match(history, /StyleSheet\.absoluteFill, \{ opacity: 0, backgroundColor: sourceIsValid/)
  assert.match(history, /setRootFrame\(\(current\) => current \|\|/)
  assert.match(history, /progress\.value = 0/)
  assert.match(history, /duration: sourceIsValid \? 410 : 250/)
  assert.match(history, /duration: sourceIsValid \? 310 : 220/)
  assert.match(history, /if \(finished\) runOnJS\(markAnimationReady\)\(\)/)
  assert.match(history, /if \(animationReady\) void fetchPage\(1, false\)/)
  assert.match(history, /opacity: interpolate\(progress\.value, \[0, 0\.82, 0\.96, 1\], \[0, 0, 1, 1\]\)/)
  assert.match(history, /headerRevealStyle[\s\S]*0\.88, 0\.98/)
  assert.match(history, /categoryRevealStyle[\s\S]*0\.86, 0\.96/)
  assert.match(history, /dividerRevealStyle[\s\S]*0\.93, 1/)
  assert.equal((history.match(/testID="profile-history-expansion-surface"/g) || []).length, 1)
  assert.match(history, /testID="profile-history-header-divider"/)
  assert.match(history, /testID="profile-history-category-divider"/)
  assert.doesNotMatch(history, /borderBottomWidth: 0\.5|scale: interpolate\(progress\.value/)
  assert.match(profile, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\}/)
  assert.doesNotMatch(profile, /<Modal[\s\S]*ProfileHistoryContent/)
  const open = profile.slice(profile.indexOf('const openHistory ='), profile.indexOf('const selectCollectionKind ='))
  assert.doesNotMatch(open, /router\.push|loadProfile|loadContent|setContent/)
})

test('Hero moves avatar and metadata together, restores right alignment, and closes the visual bio gap', () => {
  const hero = read('src/components/FullProfileView.tsx')
  assert.match(hero, /identityRow: \{ flexDirection: 'row', alignItems: 'center', gap: 12, transform: \[\{ translateY: 10 \}\] \}/)
  assert.match(hero, /identityTextLowered: \{ transform: \[\{ translateY: 12 \}\] \}/)
  assert.match(hero, /avatarFrame: \{ width: 64, height: 64/)
  assert.match(hero, /heroBio: \{ marginTop: 14[^}]*transform: \[\{ translateY: 4 \}\]/)
  assert.match(hero, /heroIdentityBlock: \{ alignSelf: 'stretch', marginHorizontal: 16/)
  const identity = hero.slice(hero.indexOf('testID="profile-identity-text"'), hero.indexOf('testID="profile-follower-count"'))
  assert.ok(identity.indexOf('identityUid') < identity.indexOf('profile-hero-ip-region'))
  assert.ok(identity.indexOf('profile-hero-ip-region') < identity.indexOf('heroMetrics'))
  assert.match(identity, /profile\.ipRegion \? <Text numberOfLines=\{1\}/)
  assert.equal((hero.match(/testID="profile-hero-bio"/g) || []).length, 1)
})

test('Mobile renders only the optional Server ipRegion below UID, and keeps Web Post QR native', () => {
  const profileApi = read('src/api/phase4.ts')
  const scanner = read('app/scanner.tsx')
  assert.match(profileApi, /ipRegion: coarseProfileIpRegion\(record\.ipRegion\)/)
  assert.doesNotMatch(profileApi, /ipRegion:.*locale|ipRegion:.*GPS|ipRegion:.*timezone/i)
  assert.equal(coarseProfileIpRegion('广东'), '广东')
  assert.equal(coarseProfileIpRegion('192.0.2.1'), null)
  assert.equal(coarseProfileIpRegion(null), null)
  assert.deepEqual(parseQrScanPayload('https://ecfc.fans/posts/post_123'), { kind: 'post', postId: 'post_123' })
  assert.match(scanner, /target\.kind === 'post'[\s\S]*router\.push\(postDetailRoute\(target\.postId\)\)/)
})
