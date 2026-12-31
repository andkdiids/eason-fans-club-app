import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(path, 'utf8')

test('custom tab bar keeps the authorized five-tab order and hidden center fallback', () => {
  const layout = read('app/(tabs)/_layout.tsx')
  const names = [...layout.matchAll(/<Tabs\.Screen name="([^"]+)"/g)].map((match) => match[1])
  assert.deepEqual(names.slice(0, 5), ['easmusic', 'index', 'home', 'active-syndrome', 'profile'])
  assert.match(layout, /<Tabs\.Screen name="center" options=\{\{ href: null/)
  assert.match(layout, /tabBar=\{\(props\) => <AppTabBar \{\.\.\.props\} \/>\}/)
})

test('tab selection comes from React Navigation state and tap arbitration is native RNGH', () => {
  const bar = read('src/components/AppTabBar.tsx')
  assert.match(bar, /state\.routes\[state\.index\]/)
  assert.match(bar, /navigation\.emit\(\{ type: 'tabPress'/)
  assert.match(bar, /const activeDoubleAction = focused && \(tab\.route === 'home' \|\| tab\.route === 'index' \|\| tab\.route === 'active-syndrome'\)/)
  assert.match(bar, /onPress=\{activeDoubleAction \? undefined : onSingle\}/)
  assert.match(bar, /activeDoubleAction \? Gesture\.Simultaneous\(activeTapGesture, swipeGesture\) : swipeGesture/)
  assert.match(bar, /Gesture\.Exclusive\(doubleTap, singleTap\)/)
  assert.match(bar, /\.maxDelay\(200\)/)
  assert.match(bar, /onPressIn=\{handlePressIn\}/)
  assert.doesNotMatch(bar, /requireExternalGestureToFail/)
  assert.match(bar, /Gesture\.Pan\(\)/)
  assert.doesNotMatch(bar, /setTimeout|clickCount|Date\.now\(\)/)
  assert.doesNotMatch(bar, /useState\([^)]*activeTab/)
})

test('gesture root wraps existing Safe Area, Beta Gate and Auth bootstrap without reordering', () => {
  const root = read('app/_layout.tsx')
  assert.match(root, /<GestureHandlerRootView[^>]*>[\s\S]*<SafeAreaProvider>[\s\S]*<BetaAccessProvider>[\s\S]*<BetaAwareRoot[\s\S]*<\/BetaAccessProvider>[\s\S]*<\/SafeAreaProvider>[\s\S]*<\/GestureHandlerRootView>/)
  assert.match(root, /<AuthProvider>\s*<AccountScopedApp/)
  assert.match(root, /function AccountScopedApp[\s\S]*<RootNavigator/)
  assert.match(root, /<Stack key=\{sessionGeneration\}/)
  assert.doesNotMatch(root, /ActiveSyndromeOverlay/)
})

test('home reselect uses its mounted ScrollView and home banner remains the native hero', () => {
  const home = read('app/(tabs)/home.tsx')
  assert.match(home, /ref=\{scrollRef\}/)
  assert.match(home, /scrollRef\.current\?\.scrollTo\(\{ y: 0/)
  assert.match(home, /register\('home'/)
  assert.match(home, /<HomeHeroCarousel slides=\{heroSlides\}/)
  assert.match(read('src/components/HomeHeroCarousel.tsx'), /testID="home-brand-banner"/)
  assert.match(home, /Avatar uid=\{user\?\.uid\} uri=\{identity\.avatarUrl\} label=\{identity\.nickname\}/)
  assert.doesNotMatch(home, /ImageBackground|from ['"]\.\.\/.*web/i)
})

test('Plaza reselect and double press act on the active persistent feed page', () => {
  const plaza = read('app/(tabs)/index.tsx')
  const feed = read('src/components/PlazaPrimaryFeedPage.tsx')
  assert.match(plaza, /pageRefs\.current\[primaryMode\]\?\.scrollToTop/)
  assert.match(plaza, /doublePress: refreshAndScroll/)
  assert.match(plaza, /<PlazaPrimaryHeader mode=\{primaryMode\}/)
  assert.match(plaza, /onScrollToTop=\{scrollToTop\}/)
  assert.match(plaza, /pageRefs\.current\[primaryMode\]\?\.refresh\(\)/)
  assert.match(feed, /forumApi\.discover/)
  assert.match(feed, /FlatList/)
  assert.match(feed, /onRefresh=\{onRefresh\}/)
  assert.match(feed, /scrollToOffset\(\{ offset: 0, animated \}\)/)
})

test('E院中心 has three snap states, UI-thread pan and Android back handling without Modal', () => {
  const center = read('src/components/EcenterSheet.tsx')
  assert.match(center, /'closed' \| 'half' \| 'full'/)
  assert.match(center, /translationY\.value = Math\.max\(0, Math\.min\(availableHeight/)
  assert.match(center, /event\.velocityY/)
  assert.match(center, /scrollOffset\.value > 1/)
  assert.match(center, /BackHandler\.addEventListener\('hardwareBackPress'/)
  assert.match(center, /testID="e-center-sheet"/)
  assert.doesNotMatch(center, /<Modal/)
})

test('Active Syndrome is a real tab route and no longer has a floating/modal entry', () => {
  const layout = read('app/(tabs)/_layout.tsx')
  const route = read('app/(tabs)/active-syndrome.tsx')
  const screen = read('src/components/ActiveSyndromeOverlay.tsx')
  assert.match(layout, /<Tabs\.Screen name="active-syndrome"/)
  assert.match(route, /ActiveSyndromeScreen as default/)
  assert.match(screen, /testID="active-syndrome-screen"/)
  assert.doesNotMatch(screen, /<Modal|floatingButton|打开活跃症/)
  assert.match(screen, /dataSource\.getOverview/)
})
