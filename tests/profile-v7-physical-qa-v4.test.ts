import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('Theme feathered radial surface starts immediately and runs for 520ms before late visual commit', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const home = read('app/(tabs)/home.tsx')
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  const toggle = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt ='), provider.indexOf('const onTransitionFinish ='))

  assert.ok(toggle.indexOf('setTransition(') < toggle.indexOf('return persist(next)'))
  assert.doesNotMatch(toggle.slice(0, toggle.indexOf('setTransition(')), /await|setTimeout|requestAnimationFrame|capture/)
  assert.match(home, /const toggleTheme = useCallback\(\(\) => \{[\s\S]*void toggleResolvedAppearanceAt\(themeOriginRef\.current \|\| undefined\)/)
  assert.match(home, /onPress=\{toggleTheme\}/)
  assert.match(layer, /const REVEAL_DURATION_MS = 520/)
  assert.match(layer, /withTiming\(1,\s*\{ duration: REVEAL_DURATION_MS, easing: Easing\.bezier\(0\.18, 0\.22, 0\.58, 1\) \}/)
  assert.doesNotMatch(layer, /capture|snapshot|ViewShot|<Image|<Mask(?:\s|>)|scale\([^)]*root/i)
})

test('History header uses balanced 44dp hit targets and 24dp icons without growing the header', () => {
  const history = read('app/profile-history.tsx')
  const header = history.slice(history.indexOf('<Animated.View style={[{ height: 54'), history.indexOf('accessibilityLabel="浏览历史分类"'))

  assert.match(history, /<Svg accessibilityElementsHidden width=\{24\} height=\{24\} viewBox="0 0 24 24">/)
  assert.match(history, /strokeWidth=\{2\.1\}/)
  assert.match(header, /height: 54, flexDirection: 'row'/)
  assert.equal((header.match(/width: 44, height: 44/g) || []).length, 2)
  assert.match(header, /testID="profile-history-back"/)
  assert.match(header, /testID="profile-history-search"/)
  assert.match(header, /flex: 1,[\s\S]*textAlign: 'center'[\s\S]*浏览历史/)
  assert.match(header, /onPress=\{close\}/)
  assert.match(header, /setSearching\(\(current\) => !current\)/)
  assert.match(history, /BackHandler\.addEventListener\('hardwareBackPress'/)
})
