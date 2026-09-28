import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { resolveDarkMode } from '../src/theme/appearance-preference'
import { toggledAppearance } from '../src/theme/theme-transition'

const read = (path: string) => readFileSync(path, 'utf8')

test('Theme uses one canonical palette immediately and mounts no transition overlay', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const home = read('app/(tabs)/home.tsx')
  assert.equal(existsSync('src/theme/ThemeTransitionLayer.tsx'), false)
  assert.match(provider, /resolvedAppearance: 'light' \| 'dark' = resolveDarkMode\(preference, systemScheme\)/)
  assert.match(provider, /colors: resolvedAppearance === 'dark' \? darkColors : lightColors/)
  assert.match(provider, /preferenceRef\.current = next\s+setPreferenceState\(next\)/)
  assert.match(provider, /void persist\(next\)\.catch/)
  assert.doesNotMatch(provider, /ThemeTransitionLayer|setTransition|activeTransitionRef|absoluteFill|pointerEvents|captureRef|ViewShot/)
  assert.match(home, /toggleResolvedAppearanceAt\(\)/)
  assert.match(home, /themeButtonScale\.value = withTiming\(0\.96, \{ duration: 80/)
  assert.doesNotMatch(home, /themeOriginRef|measureThemeOrigin|themeButtonRef/)
})

test('rapid toggles resolve from the authoritative ref before the next React render', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const toggle = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt'), provider.indexOf('const value = useMemo'))
  assert.match(toggle, /resolveDarkMode\(preferenceRef\.current, systemScheme\)/)
  assert.ok(toggle.indexOf('preferenceRef.current = next') < toggle.indexOf('setPreferenceState(next)'))
  let preference: 'light' | 'dark' = 'light'
  for (let index = 0; index < 10; index += 1) preference = toggledAppearance(resolveDarkMode(preference, 'light'))
  assert.equal(preference, 'light')
})

test('Ecenter remains closable and no theme pointer layer can cover its sheet', () => {
  const ecenter = read('src/components/EcenterSheet.tsx')
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  assert.match(ecenter, /BackHandler\.addEventListener\('hardwareBackPress', \(\) => \{\s+close\(\)/)
  assert.match(ecenter, /pointerEvents=\{visible \? 'box-none' : 'none'\}/)
  assert.match(ecenter, /const visible = homeFocused && isOpen/)
  assert.doesNotMatch(provider, /<View|pointerEvents|zIndex|overlay/)
})

test('History opens directly through a transparent in-tree portal and preserves Profile state', () => {
  const profile = read('src/components/FullProfileV7View.tsx')
  const portal = read('src/components/RootOverlayPortal.tsx')
  const history = read('app/profile-history.tsx')
  assert.match(profile, /setRootOverlay\(<ProfileHistoryContent originOverride=/)
  assert.match(profile, /const closeHistory = useCallback\(\(\) => \{\s+setRootOverlay\(null\)/)
  assert.match(portal, /backgroundColor: 'transparent'/)
  assert.match(history, /testID="profile-history-screen"/)
  assert.match(history, /backgroundColor: theme\.colors\.background/)
  assert.match(history, /BackHandler\.addEventListener\('hardwareBackPress'/)
  assert.match(history, /void fetchPage\(1, false\)/)
  assert.doesNotMatch(history, /Animated|useSharedValue|withTiming|scale:|translateX:|translateY:|HISTORY_SOURCE_SCALE|HISTORY_OPEN_DURATION_MS|<Modal/)
  assert.doesNotMatch(profile, /router\.push\('\/profile-history'\)/)
})

test('the physically approved Plaza text title remains in the canonical text-card path', () => {
  const card = read('src/components/PlazaMasonryCard.tsx')
  assert.match(card, /plazaTextCardCopy/)
  assert.match(card, /post\.title/)
  assert.doesNotMatch(card, /sectionLabel|categoryBadge/)
})
