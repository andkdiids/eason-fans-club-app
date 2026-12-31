import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { resolveDarkMode } from '../src/theme/appearance-preference'
import { toggledAppearance } from '../src/theme/theme-transition'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((item) => {
    const path = join(directory, item.name)
    return item.isDirectory() ? sourceFiles(path) : /\.(ts|tsx)$/.test(item.name) ? [path] : []
  })
}

test('one provider resolves System, Light and Dark and owns every palette snapshot', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const root = read('app/_layout.tsx')
  assert.equal(resolveDarkMode('system', 'dark'), true)
  assert.equal(resolveDarkMode('system', 'light'), false)
  assert.equal(resolveDarkMode('light', 'dark'), false)
  assert.equal(resolveDarkMode('dark', 'light'), true)
  assert.match(root, /<ThemePreferenceProvider>/)
  assert.match(provider, /const systemScheme = useColorScheme\(\)/)
  assert.match(provider, /resolvedAppearance: 'light' \| 'dark' = resolveDarkMode\(preference, systemScheme\) \? 'dark' : 'light'/)
  assert.match(provider, /colors: resolvedAppearance === 'dark' \? darkColors : lightColors/)
  assert.match(provider, /return context\.theme/)
  assert.doesNotMatch(provider.slice(provider.indexOf('export function useAppTheme')), /useColorScheme|resolveDarkMode/)
})

test.skip('single-provider spatial accent cannot leave stale theme state after a toggle', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const screen = read('src/components/Screen.tsx')
  const toggle = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt'), provider.indexOf('const value = useMemo'))
  assert.ok(toggle.indexOf('activeTransitionRef.current = nextTransition') < toggle.indexOf('setTransition(nextTransition)'))
  assert.match(screen, /backgroundColor: theme\.colors\.background/)
  assert.match(provider, /activeTransitionRef\.current = null[\s\S]*setTransition\(null\)/)
  assert.match(provider, /if \(!current \|\| current\.id !== id\) return/)
  assert.equal((provider.match(/<ThemeTransitionLayer transition=\{transition\}/g) || []).length, 1)
  assert.doesNotMatch(provider + screen, /surfaceTransition|interpolateColor|captureRef|ViewShot/)
  assert.match(provider + screen, /<ThemeTransitionLayer/)
  let isDark = false
  for (let index = 0; index < 10; index += 1) isDark = toggledAppearance(isDark) === 'dark'
  assert.equal(isDark, false)
})

test('all mounted shared roots and card shells consume the canonical provider', () => {
  const files = [
    'app/_layout.tsx',
    'app/(tabs)/_layout.tsx',
    'app/(tabs)/home.tsx',
    'app/(tabs)/index.tsx',
    'src/components/AppTabBar.tsx',
    'src/components/PlazaPrimaryHeader.tsx',
    'src/components/PlazaMasonryFeed.tsx',
    'src/components/PlazaMasonryCard.tsx',
    'src/components/EcenterSheet.tsx',
    'src/components/FullProfileV7View.tsx',
    'src/components/FullProfileView.tsx',
    'app/profile-history.tsx',
  ]
  for (const file of files) assert.match(read(file), /useAppTheme\(\)/, file)
  for (const file of [
    'app/(tabs)/home.tsx',
    'src/components/PlazaPrimaryHeader.tsx',
    'src/components/PlazaMasonryCard.tsx',
    'src/components/EcenterSheet.tsx',
    'app/profile-history.tsx',
    'src/components/AppTabBar.tsx',
  ]) {
    assert.match(read(file), /theme\.colors\.(background|surface)/, file)
    assert.doesNotMatch(read(file), /backgroundColor:\s*['"](?:white|#fff(?:fff)?)[ '"]/i, file)
  }
  const home = read('app/(tabs)/home.tsx')
  const plaza = read('app/(tabs)/index.tsx')
  const easMusic = read('app/(tabs)/easmusic.tsx')
  const activeTab = read('app/(tabs)/active-syndrome.tsx')
  const profileTab = read('app/(tabs)/profile.tsx')
  const plazaHeader = read('src/components/PlazaPrimaryHeader.tsx')
  const plazaCard = read('src/components/PlazaMasonryCard.tsx')
  const tabBar = read('src/components/AppTabBar.tsx')
  const ecenter = read('src/components/EcenterSheet.tsx')
  assert.match(home, /<HomeHeroCarousel slides=\{heroSlides\}/)
  assert.match(read('src/components/HomeHeroCarousel.tsx'), /source=\{\{ uri: localUri \|\| source, cache: 'force-cache' \}\}/)
  assert.doesNotMatch(home, /styles\.hero, \{[^}]*theme\.colors/)
  assert.match(home, /styles\.publicStats, \{ borderColor: theme\.colors\.border, backgroundColor: theme\.colors\.surface/)
  assert.match(home, /styles\.publicStatLabel, \{ color: theme\.colors\.textMuted/)
  assert.match(home, /styles\.publicStatValue, \{ color: theme\.colors\.text/)
  assert.match(home, /borderLeftColor: theme\.colors\.border/)
  assert.match(easMusic, /EasMusicHomeScreen/)
  const easMusicScreens = read('src/features/easmusic/screens.tsx')
  assert.match(easMusicScreens, /function Page\([\s\S]*useAppTheme\(\)/)
  assert.match(easMusicScreens, /backgroundColor: theme\.colors\.surface/)
  assert.match(activeTab, /ActiveSyndromeScreen as default/)
  assert.match(read('src/components/ActiveSyndromeOverlay.tsx'), /useAppTheme\(\)/)
  assert.match(profileTab, /<FullProfileView uid=\{user\.uid\}/)
  assert.match(plaza, /return <Screen|<Screen edges=/)
  assert.match(plazaHeader, /styles\.header, \{ backgroundColor: theme\.colors\.background \}/)
  assert.match(plazaCard, /styles\.card, \{ backgroundColor: theme\.colors\.surface/)
  assert.match(tabBar, /theme\.colors\.surface/)
  assert.match(ecenter, /theme\.colors\.surface/)
})

test('feature code cannot resolve native appearance independently or cache a global palette', () => {
  const allowed = join(process.cwd(), 'src/theme/ThemePreferenceProvider.tsx').toLowerCase()
  for (const file of [...sourceFiles(join(process.cwd(), 'app')), ...sourceFiles(join(process.cwd(), 'src'))]) {
    if (file.toLowerCase() === allowed) continue
    const source = readFileSync(file, 'utf8')
    assert.doesNotMatch(source, /\buseColorScheme\s*\(|\bAppearance\.getColorScheme\s*\(/, file)
    assert.doesNotMatch(source, /\bconst\s+\w+\s*=\s*(?:lightColors|darkColors)\b/, file)
  }
})

test('persisted preference rehydrates through the same provider without overriding a fresh user choice', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  assert.match(provider, /SecureStore\.getItemAsync\(APPEARANCE_PREFERENCE_KEY\)/)
  assert.match(provider, /!userSelectedPreference\.current && isAppearancePreference\(saved\)/)
  assert.match(provider, /preferenceRef\.current = saved[\s\S]*setPreferenceState\(saved\)/)
  assert.match(provider, /SecureStore\.setItemAsync\(APPEARANCE_PREFERENCE_KEY, next\)/)
})
