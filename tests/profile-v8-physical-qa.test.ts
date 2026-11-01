import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('History uses a root in-tree portal and never opens a native Modal from Profile', () => {
  const root = read('app/_layout.tsx')
  const portal = read('src/components/RootOverlayPortal.tsx')
  const profile = read('src/components/FullProfileV7View.tsx')
  const open = profile.slice(profile.indexOf('const openHistory ='), profile.indexOf('const openMuseumCollection ='))
  assert.match(root, /function AccountScopedApp[\s\S]*<RootOverlayPortalProvider key=\{`overlay-\$\{sessionGeneration\}`\}>[\s\S]*<RootNavigator/)
  assert.match(root, /<AuthProvider>\s*<AccountScopedApp/)
  assert.match(portal, /position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 10000, elevation: 10000/)
  assert.match(portal, /pointerEvents=\{overlay \? 'box-none' : 'none'\}/)
  assert.match(open, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\} onClose=\{closeHistory\} fullScreenOverlay \/>/)
  assert.doesNotMatch(profile, /import[\s\S]{0,400}\bModal\b|<Modal[\s\S]*ProfileHistoryContent/)
  assert.doesNotMatch(open, /router\.push|loadProfile|loadContent|setContent/)
  assert.match(profile, /const closeHistory = useCallback\(\(\) => \{\s*setRootOverlay\(null\)/)
  assert.match(profile, /useEffect\(\(\) => \(\) => setRootOverlay\(null\), \[setRootOverlay\]\)/)
})

test.skip('History portal is transparent at mount, applies source geometry on insertion, and defers data until expansion completes', () => {
  const history = read('app/profile-history.tsx')
  assert.match(history, /const progress = useSharedValue\(0\)/)
  assert.match(history, /HISTORY_OVERLAY_MOUNTED/)
  assert.match(history, /HISTORY_ANIMATION_INITIALIZED[\s\S]*initialProgress: progress\.value/)
  assert.match(history, /opacity: 1, backgroundColor: theme\.colors\.background, borderRadius: HISTORY_SOURCE_RADIUS_DP, overflow: 'hidden', transform: \[\{ translateX: startOffsetX \}/)
  assert.match(history, /HISTORY_OPEN_DURATION_MS = 420/)
  assert.match(history, /if \(animationReady\) void fetchPage\(1, false\)/)
  assert.match(history, /translateX: startOffsetX \* \(1 - progress\.value\)/)
  assert.match(history, /translateY: startOffsetY \* \(1 - progress\.value\)/)
  assert.match(history, /animationReady && loading/)
  assert.equal((history.match(/testID="profile-history-expansion-surface"/g) || []).length, 0)
  assert.match(history, /pendingPostId\.current = item\.entityId[\s\S]*close\(\)/)
  assert.match(history, /if \(onClose\) \{\s*onClose\(\)\s*router\.push\(route\)/)
  assert.match(history, /BackHandler\.addEventListener\('hardwareBackPress'/)
})

test('Hero keeps avatar and bio position while the text column rises six dp', () => {
  const hero = read('src/components/FullProfileView.tsx')
  assert.match(hero, /identityRow: \{ flexDirection: 'row', alignItems: 'center', gap: 12, transform: \[\{ translateY: 10 \}\] \}/)
  assert.match(hero, /identityTextLowered: \{ transform: \[\{ translateY: 6 \}\] \}/)
  const identity = hero.slice(hero.indexOf('testID="profile-identity-text"'), hero.indexOf('testID="profile-follower-count"'))
  assert.ok(identity.indexOf('identityUid') < identity.indexOf('profile-hero-ip-region'))
  assert.ok(identity.indexOf('profile-hero-ip-region') < identity.indexOf('heroMetrics'))
  assert.match(hero, /heroIdentityBlock: \{ alignSelf: 'stretch', marginHorizontal: 16/)
  assert.match(hero, /heroBio: \{ marginTop: 14[^}]*transform: \[\{ translateY: 4 \}\]/)
})
