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

test.skip('History uses a source-biased transparent first frame and preserves its safe fallback', () => {
  const history = read('app/profile-history.tsx')
  const entry = read('src/components/FullProfileView.tsx')
  assert.match(entry, /onPressIn=\{measureHistoryAnchor\}/)
  assert.match(entry, /logQaDiagnostic\('HISTORY_PRESS', \{ sourceRectAvailable: Boolean\(measuredHistoryAnchor\.current\)/)
  assert.match(history, /opacity: 1,/)
  assert.match(history, /transform: \[\{ translateX: startOffsetX \}/)
  assert.match(history, /translateY: startOffsetY \* \(1 - progress\.value\)/)
  assert.match(history, /sourceCenterX = sourceIsValid/)
  assert.match(history, /HISTORY_OPEN_DURATION_MS = 420/)
  assert.doesNotMatch(history, /finalRadius|profile-history-expansion-surface|profile-history-radial-surface/)
  assert.match(history, /testID="profile-history-origin-surface"/)
  assert.match(history, /testID="profile-history-content"/)
  assert.match(history, /if \(finished\) runOnJS\(finishClose\)\(\)/)
  assert.match(history, /BackHandler\.addEventListener\('hardwareBackPress'/)
})

test.skip('Theme uses the press origin for a spatial transition and commits one palette without blocking', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const home = read('app/(tabs)/home.tsx')
  const toggle = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt ='), provider.indexOf('const value = useMemo'))
  assert.match(toggle, /setTransition\(nextTransition\)/)
  assert.doesNotMatch(toggle.slice(0, toggle.indexOf('setTransition(nextTransition)')), /await|setTimeout|requestAnimationFrame|capture/)
  assert.match(provider, /persistenceQueue\.current\.catch\(\(\) => undefined\)/)
  assert.match(provider, /preferenceRef\.current = current\.targetPreference/)
  assert.match(provider, /theme: AppTheme/)
  assert.match(provider, /<ThemeTransitionLayer transition=\{transition\}/)
  assert.doesNotMatch(provider, /captureRef|captureThemeFrame|releaseCapture|react-native-view-shot|requestAnimationFrame/)
  assert.match(home, /onPressIn=\{pressThemeButtonIn\}/)
  assert.match(home, /toggleResolvedAppearanceAt\(themeOriginRef\.current \|\| undefined, reduceMotion\)/)
  assert.match(home, /opacity: pressed \? 0\.74 : 1/)
})

test.skip('Theme transition is one UI-thread gradient sweep and cannot intercept touches', () => {
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  assert.match(layer, /THEME_SWEEP_DURATION_MS = 420/)
  assert.match(layer, /THEME_SWEEP_EDGE_WIDTH_DP = 38/)
  assert.equal((layer.match(/<LinearGradient/g) || []).length, 1)
  assert.doesNotMatch(layer, /<Circle|<RadialGradient/)
  assert.match(layer, /useAnimatedStyle\(\(\) =>/)
  assert.match(layer, /withTiming\(1,/)
  assert.match(layer, /cancelAnimation\(progress\)/)
  assert.match(layer, /\{ scaleX: progress\.value \}/)
  assert.match(layer, /pointerEvents="none"/)
  assert.match(layer, /runOnJS\(finish\)\(\)/)
  assert.doesNotMatch(layer, /<Image|<Mask(?:\s|>)|MaskedView|captureRef|snapshot|ViewShot|setState\(/)
})
