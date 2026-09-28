import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { PROFILE_WORK_TYPES } from '../src/lib/profile-view-model'
import { themeRevealGeometry } from '../src/theme/theme-transition'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('Works type row is a centered content-width group, while management stays three equal cells', () => {
  const profile = read('src/components/FullProfileV7View.tsx')
  const shared = read('src/components/FullProfileView.tsx')
  assert.deepEqual(PROFILE_WORK_TYPES.map((item) => item.label), ['帖子', '沙龙', '贝多芬与我'])
  const workMenu = profile.slice(profile.indexOf('function ProfileWorkMenu'), profile.indexOf('function ProfileDraftGridTile'))
  assert.match(workMenu, /justifyContent: 'center', gap: 36/)
  assert.match(workMenu, /minWidth: 44, minHeight: 44/)
  assert.doesNotMatch(workMenu, /flex: item\.id|flex: 1/)
  assert.match(workMenu, /selected \? <View style=\{\{ position: 'absolute', bottom: 0, left: 0, right: 0/)
  assert.match(shared, /secondaryAction: \{[^}]*flex: 1[^}]*alignItems: 'center'/)
  assert.doesNotMatch(shared, /secondaryMenu: \{[^}]*gap:/)
})

test.skip('history measures the entry and starts a spatial surface transform from its first inserted frame', () => {
  const history = read('app/profile-history.tsx')
  const entry = read('src/components/FullProfileView.tsx')
  assert.match(entry, /historyAnchor\.current\?\.measureInWindow\(\(x, y, width, height\)/)
  assert.match(history, /HISTORY_OPEN_DURATION_MS = 420/)
  assert.match(history, /const progress = useSharedValue\(0\)/)
  assert.match(history, /HISTORY_OVERLAY_MOUNTED/)
  assert.match(history, /HISTORY_ANIMATION_INITIALIZED[\s\S]*initialProgress: progress\.value/)
  assert.match(history, /HISTORY_ANIMATION_STARTED[\s\S]*initialProgress: 0/)
  assert.match(history, /opacity: 1, backgroundColor: theme\.colors\.background[^}]*transform: \[\{ translateX: startOffsetX \}/)
  assert.match(history, /HISTORY_FALLBACK_OPEN_DURATION_MS = 320/)
  assert.match(history, /translateY: startOffsetY \* \(1 - progress\.value\)/)
  assert.match(history, /testID="profile-history-origin-surface"/)
  assert.doesNotMatch(history, /profile-history-radial-surface|finalRadius|scaleX: interpolate/)
  assert.match(history, /testID="profile-history-content"/)
})

test.skip('history closes toward the source with safe fallback if geometry is unavailable', () => {
  const history = read('app/profile-history.tsx')
  assert.match(history, /HISTORY_CLOSE_DURATION_MS = 310/)
  assert.match(history, /duration: closeDuration, easing: Easing\.inOut\(Easing\.cubic\)/)
  assert.match(history, /if \(finished\) runOnJS\(finishClose\)\(\)/)
  assert.match(history, /BackHandler\.addEventListener\('hardwareBackPress'/)
  assert.match(history, /cancelAnimation\(progress\)/)
})

test.skip('theme uses one feathered spatial sweep and animates only its surface transform without screenshots', () => {
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  assert.match(layer, /THEME_SWEEP_EDGE_WIDTH_DP = 38/)
  assert.equal((layer.match(/<LinearGradient/g) || []).length, 1)
  assert.match(layer, /transformOrigin: 'left center'/)
  assert.match(layer, /\{ scaleX: progress\.value \}/)
  assert.match(layer, /withTiming\(1,/)
  assert.doesNotMatch(layer, /useAnimatedProps|animatedProps=|<Mask(?:\s|>)|<Image|ViewShot/)
  assert.doesNotMatch(provider, /captureRef|view-shot|captureThemeFrame/)
  assert.match(provider, /setTransition\(nextTransition\)/)
  assert.match(provider, /THEME_CANONICAL_COMMIT/)
  assert.match(provider, /void persist\(current\.targetPreference\)/)
})

test.skip('theme geometry reaches the farthest corner without moving live content', () => {
  const geometry = themeRevealGeometry(360, 748, { x: 326, y: 38 })
  assert.ok(geometry)
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  assert.equal(geometry.maxRadius, geometry.farthestCornerDistance)
  assert.match(layer, /const span = Math\.ceil\(Math\.hypot\(width, height\) \* 1\.8\)/)
  assert.match(layer, /left: transition\.originX/)
  assert.match(layer, /top: transition\.originY - THEME_SWEEP_EDGE_WIDTH_DP \/ 2/)
  assert.match(layer, /direction: 'TOP_RIGHT_TO_BOTTOM_LEFT'/)
  assert.doesNotMatch(layer, /counterScale|rootContent|translateX: -width \* progress\.value/)
})
