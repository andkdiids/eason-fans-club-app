import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('History uses a root in-tree portal and never opens a native Modal from Profile', () => {
  const root = read('app/_layout.tsx')
  const portal = read('src/components/RootOverlayPortal.tsx')
  const profile = read('src/components/FullProfileV7View.tsx')
  const open = profile.slice(profile.indexOf('const openHistory ='), profile.indexOf('const selectCollectionKind ='))
  assert.match(root, /<RootOverlayPortalProvider>[\s\S]*<BetaAwareRoot/)
  assert.match(portal, /position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 10000, elevation: 10000/)
  assert.match(portal, /pointerEvents=\{overlay \? 'box-none' : 'none'\}/)
  assert.match(open, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\} onClose=\{closeHistory\} fullScreenOverlay \/>/)
  assert.doesNotMatch(profile, /import[\s\S]{0,400}\bModal\b|<Modal[\s\S]*ProfileHistoryContent/)
  assert.doesNotMatch(open, /router\.push|loadProfile|loadContent|setContent/)
  assert.match(profile, /const closeHistory = useCallback\(\(\) => \{\s*setRootOverlay\(null\)/)
  assert.match(profile, /useEffect\(\(\) => \(\) => setRootOverlay\(null\), \[setRootOverlay\]\)/)
})

test('History portal is transparent at mount, measures once, and defers data until expansion completes', () => {
  const history = read('app/profile-history.tsx')
  assert.match(history, /const progress = useSharedValue\(0\)/)
  assert.match(history, /const rootFrameMeasured = useRef\(false\)/)
  assert.match(history, /if \(rootFrameMeasured\.current\) return[\s\S]*rootFrameMeasured\.current = true/)
  assert.match(history, /style=\{\{ flex: 1, backgroundColor: 'transparent' \}\}/)
  assert.match(history, /StyleSheet\.absoluteFill, \{ opacity: 0, backgroundColor: sourceIsValid/)
  assert.match(history, /progress\.value = withTiming\(1, \{ duration: sourceIsValid \? 410 : 250/)
  assert.match(history, /if \(animationReady\) void fetchPage\(1, false\)/)
  assert.match(history, /headerRevealStyle = useAnimatedStyle[\s\S]*interpolate\(progress\.value, \[0, 0\.88, 0\.98, 1\]/)
  assert.match(history, /categoryRevealStyle = useAnimatedStyle[\s\S]*interpolate\(progress\.value, \[0, 0\.86, 0\.96, 1\]/)
  assert.match(history, /dividerRevealStyle = useAnimatedStyle[\s\S]*interpolate\(progress\.value, \[0, 0\.93, 1\]/)
  assert.equal((history.match(/testID="profile-history-expansion-surface"/g) || []).length, 1)
  assert.match(history, /pendingPostId\.current = item\.entityId[\s\S]*close\(\)/)
  assert.match(history, /if \(onClose\) \{\s*onClose\(\)\s*router\.push\(route\)/)
  assert.match(history, /BackHandler\.addEventListener\('hardwareBackPress'/)
})

test('Hero identity group is ten dp down as one row and the bio follows by four dp', () => {
  const hero = read('src/components/FullProfileView.tsx')
  assert.match(hero, /identityRow: \{ flexDirection: 'row', alignItems: 'center', gap: 12, transform: \[\{ translateY: 10 \}\] \}/)
  assert.match(hero, /identityTextLowered: \{ transform: \[\{ translateY: 12 \}\] \}/)
  const identity = hero.slice(hero.indexOf('testID="profile-identity-text"'), hero.indexOf('testID="profile-follower-count"'))
  assert.ok(identity.indexOf('identityUid') < identity.indexOf('profile-hero-ip-region'))
  assert.ok(identity.indexOf('profile-hero-ip-region') < identity.indexOf('heroMetrics'))
  assert.match(hero, /heroIdentityBlock: \{ alignSelf: 'stretch', marginHorizontal: 16/)
  assert.match(hero, /heroBio: \{ marginTop: 14[^}]*transform: \[\{ translateY: 4 \}\]/)
})
