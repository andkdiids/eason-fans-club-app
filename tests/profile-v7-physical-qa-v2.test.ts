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

test('history measures the entry and expands one source-anchored native surface', () => {
  const history = read('app/profile-history.tsx')
  const entry = read('src/components/FullProfileView.tsx')
  assert.match(entry, /historyAnchor\.current\?\.measureInWindow\(\(x, y, width, height\)/)
  assert.match(history, /duration: sourceIsValid \? 410 : 250/)
  assert.match(history, /testID="profile-history-expansion-surface"/)
  assert.match(history, /scaleX: interpolate\(progress\.value/)
  assert.match(history, /translateY: 8 \* \(1 - progress\.value\)/)
  assert.doesNotMatch(history, /profile-history-radial-surface|finalRadius|sourceCenterX|scale: interpolate/)
  assert.match(history, /testID="profile-history-content"/)
})

test('history closes toward the source with safe fallback if geometry is unavailable', () => {
  const history = read('app/profile-history.tsx')
  assert.match(history, /duration: sourceIsValid \? 310 : 220, easing: Easing\.inOut\(Easing\.cubic\)/)
  assert.match(history, /if \(finished\) runOnJS\(finishClose\)\(\)/)
  assert.match(history, /BackHandler\.addEventListener\('hardwareBackPress'/)
  assert.match(history, /cancelAnimation\(progress\)/)
})

test('theme uses one static feathered color surface and animates its transform without screenshots', () => {
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  assert.match(layer, /REVEAL_FEATHER_DP = 26/)
  assert.equal((layer.match(/<Circle /g) || []).length, 1)
  assert.match(layer, /transform: \[\{ scale: interpolate\(progress\.value/)
  assert.match(layer, /withTiming\(1,/)
  assert.doesNotMatch(layer, /useAnimatedProps|animatedProps=|<Mask(?:\s|>)|<Image|ViewShot/)
  assert.doesNotMatch(provider, /captureRef|view-shot|captureThemeFrame/)
  assert.match(provider, /setPreferenceState\(next\)/)
  assert.match(provider, /return persist\(next\)/)
})

test('theme geometry reaches the farthest corner without moving live content', () => {
  const geometry = themeRevealGeometry(360, 748, { x: 326, y: 38 })
  assert.ok(geometry)
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  assert.equal(geometry.maxRadius, geometry.farthestCornerDistance)
  assert.match(layer, /radius = Math\.ceil\(transition\.maxRadius \+ REVEAL_FEATHER_DP\)/)
  assert.match(layer, /const TEXTURE_RADIUS_DP = 256/)
  assert.match(layer, /radius \/ TEXTURE_RADIUS_DP/)
  assert.doesNotMatch(layer, /transformOrigin|counterScale|rootContent/)
})
