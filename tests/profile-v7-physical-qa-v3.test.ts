import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('History opens over the mounted Profile without route navigation or post refetch', () => {
  const profile = read('src/components/FullProfileV7View.tsx')
  const openBlock = profile.slice(profile.indexOf('const openHistory ='), profile.indexOf('const selectCollectionKind ='))
  assert.match(openBlock, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\}/)
  assert.doesNotMatch(openBlock, /router\.push|loadProfile|loadContent|setContent/)
  assert.doesNotMatch(profile, /<Modal[\s\S]*ProfileHistoryContent/)
  assert.match(profile, /useRootOverlayPortal\(\)/)
  assert.match(profile, /<FlatList[\s\S]*testID="profile-posts-list"/)
  assert.match(profile, /onClose=\{closeHistory\}/)
  assert.doesNotMatch(openBlock, /pathname: '\/profile-history'/)
})

test('History uses one source-anchored expansion surface while preserving its safe fallback', () => {
  const history = read('app/profile-history.tsx')
  const entry = read('src/components/FullProfileView.tsx')
  assert.match(entry, /onPressIn=\{measureHistoryAnchor\}/)
  assert.match(entry, /onPress=\{\(\) => onHistory\(measuredHistoryAnchor\.current\)\}/)
  assert.match(history, /opacity: progress\.value/)
  assert.match(history, /translateY: 8 \* \(1 - progress\.value\)/)
  assert.match(history, /profile-history-expansion-surface/)
  assert.match(history, /duration: sourceIsValid \? 410 : 250/)
  assert.doesNotMatch(history, /sourceCenterX|finalRadius|scale: interpolate|profile-history-radial-surface/)
  assert.match(history, /testID="profile-history-content"/)
  assert.match(history, /if \(finished\) runOnJS\(finishClose\)\(\)/)
  assert.match(history, /BackHandler\.addEventListener\('hardwareBackPress'/)
})

test('Theme reveal begins before visual commit, persistence remains unawaited, and Android pixels are never captured', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const home = read('app/(tabs)/home.tsx')
  const toggle = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt ='), provider.indexOf('const onTransitionFinish ='))
  assert.ok(toggle.indexOf('setTransition(') < toggle.indexOf('return persist(next)'))
  assert.match(toggle, /if \(!canReveal\) setPreferenceState\(next\)/)
  assert.match(provider, /persistenceQueue\.current\.catch\(\(\) => undefined\)/)
  assert.match(provider, /preferenceRef\.current = next/)
  assert.match(provider, /transitionSequence\.current/)
  assert.match(provider, /current\?\.id === id \? null : current/)
  assert.doesNotMatch(provider, /captureRef|captureThemeFrame|releaseCapture|react-native-view-shot|requestAnimationFrame/)
  assert.match(home, /onPressIn=\{measureThemeOrigin\}/)
  assert.match(home, /toggleResolvedAppearanceAt\(themeOriginRef\.current \|\| undefined\)/)
  assert.match(home, /opacity: pressed \? 0\.74 : 1/)
})

test('Theme feather is one static circle, UI-thread driven, and cannot intercept touches', () => {
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  assert.match(layer, /const REVEAL_DURATION_MS = 520/)
  assert.match(layer, /const REVEAL_FEATHER_DP = 26/)
  assert.equal((layer.match(/<Circle /g) || []).length, 1)
  assert.match(layer, /useAnimatedStyle\(\(\) =>/)
  assert.match(layer, /withTiming\(1,/)
  assert.match(layer, /cancelAnimation\(progress\)/)
  assert.match(layer, /pointerEvents="none"/)
  assert.match(layer, /runOnJS\(finish\)\(\)/)
  assert.doesNotMatch(layer, /<Image|<Mask(?:\s|>)|MaskedView|capture|snapshot|ViewShot|setState\(/)
})
