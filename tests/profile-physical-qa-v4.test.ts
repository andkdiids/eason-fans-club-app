import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { profileRouteForUid } from '../src/lib/user-identity'
import { navigateToPostAuthorProfile } from '../src/lib/post-author-navigation'
import { postDetailRoute, publicAuthorUidFromRoute } from '../src/lib/post-detail-navigation'

const read = (...parts: string[]) => readFileSync(parts.join('/'), 'utf8')

test('Post Detail author avatar and name are independent public-UID press targets with stack navigation', () => {
  const detail = read('app', 'post', '[postId].tsx')
  assert.match(detail, /pointerEvents="box-none" style=\{\[styles\.topBar/)
  assert.doesNotMatch(detail, /topBar: \{[^}]*position: 'absolute'|POST_DETAIL_HIT_TEST_FRAMES|authorIdentityRef/)

  const header = detail.slice(detail.indexOf('const header = ('), detail.indexOf('<Text style={[styles.title'))
  assert.match(header, /<View style=\{styles\.authorRow\} testID="post-detail-author-identity">/)
  const avatar = header.slice(header.indexOf('testID="post-detail-author-avatar"') - 300, header.indexOf('testID="post-detail-author-name"'))
  const name = header.slice(header.indexOf('testID="post-detail-author-name"') - 300)
  assert.match(avatar, /onPress=\{openPostAuthorProfile\}/)
  assert.match(name, /onPress=\{openPostAuthorProfile\}/)
  assert.match(avatar, /accessibilityRole="button"/)
  assert.match(name, /accessibilityRole="button"/)
  assert.match(header, /testID="post-detail-author-identity"/)
  assert.equal((header.match(/onPress=\{openPostAuthorProfile\}/g) || []).length, 2)
  assert.match(detail, /const authorPublicUid = post\?\.author\.uid \?\? publicAuthorUidFromRoute\(authorUidParam\)/)
  assert.match(detail, /navigateToPostAuthorProfile\(authorPublicUid, \(route\) => router\.push\(route\)\)/)
  assert.match(detail, /profileRouteForUid\(reply\.author\.uid\)/)
  const pushedRoutes: ReturnType<typeof profileRouteForUid>[] = []
  const navigated = navigateToPostAuthorProfile(42, (route) => { pushedRoutes.push(route) })
  assert.equal(navigated, true)
  assert.equal(pushedRoutes.length, 1)
  assert.deepEqual(pushedRoutes[0], { pathname: '/user/[uid]', params: { uid: '00042' } })
  assert.equal(navigateToPostAuthorProfile(0, () => { throw new Error('invalid uid navigated') }), false)
  assert.deepEqual(profileRouteForUid(1), { pathname: '/user/[uid]', params: { uid: '00001' } })
  assert.deepEqual(postDetailRoute('post-1', 42), { pathname: '/post/[postId]', params: { postId: 'post-1', authorUid: '42' } })
  assert.deepEqual(postDetailRoute('post-1', null), { pathname: '/post/[postId]', params: { postId: 'post-1' } })
  assert.equal(publicAuthorUidFromRoute('00042'), 42)
  assert.equal(publicAuthorUidFromRoute('internal-db-id'), undefined)
  assert.equal(publicAuthorUidFromRoute('0'), undefined)
  assert.doesNotMatch(header, /<Text style=\{\[styles\.title/)
})

test('Profile Name, UID, and service-provided stats form one centered compact identity cluster', () => {
  const profile = read('src', 'components', 'FullProfileView.tsx')
  const hero = profile.slice(profile.indexOf('function ProfileHero'), profile.indexOf('function ProfileRelationActions'))
  assert.match(hero, /<View style=\{styles\.identityRow\}>[\s\S]*profile-identity-text[\s\S]*identityName[\s\S]*identityUid[\s\S]*heroMetrics/)
  assert.match(profile, /identityRow: \{ flexDirection: 'row', alignItems: 'center'/)
  assert.match(hero, /testID="profile-identity-text"/)
  assert.match(profile, /identityTextLowered: \{ transform: \[\{ translateY: 6 \}\] \}/)
  assert.match(profile, /identityName: \{ fontSize: 20, lineHeight: 24/)
  assert.match(profile, /identityUid: \{ marginTop: 2, fontSize: 13, lineHeight: 16/)
  assert.match(profile, /identityIp: \{ marginTop: 2, fontSize: 12, lineHeight: 15/)
  assert.match(profile, /heroMetrics: \{[^}]*marginTop: 0/)
  assert.match(profile, /heroMetrics: \{[^}]*minHeight: 28/)
  assert.match(profile, /heroMetricItem: \{[^}]*minHeight: 28/)
  assert.match(profile, /heroMetricValue: \{ fontSize: 14, lineHeight: 18/)
  assert.match(profile, /heroMetricLabel: \{ fontSize: 13, lineHeight: 17/)
  assert.match(profile, /heroBio: \{ marginTop: 14, fontSize: 13, lineHeight: 18/)
  assert.match(hero, /onPress=\{onFollowing\}[^>]*testID="profile-following-count"/)
  assert.match(hero, /onPress=\{onFollowers\}[^>]*testID="profile-follower-count"/)
  assert.doesNotMatch(profile, /function ProfileMetrics|key: 'metrics'|item\.key === 'metrics'/)
})

test.skip('theme queues one spatial visual layer immediately and commits canonical state late without capturing UI pixels', () => {
  const provider = read('src', 'theme', 'ThemePreferenceProvider.tsx')
  const layer = read('src', 'theme', 'ThemeTransitionLayer.tsx')
  assert.doesNotMatch(provider, /captureRef|captureThemeFrame|releaseCapture|view-shot/)
  assert.doesNotMatch(layer, /<Image|MaskedView|<Mask(?:\s|>)|snapshot/)
  const toggleBlock = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt'), provider.indexOf('const value = useMemo'))
  assert.match(toggleBlock, /setTransition\(nextTransition\)/)
  assert.doesNotMatch(toggleBlock.slice(0, toggleBlock.indexOf('setTransition(nextTransition)')), /await|setTimeout|requestAnimationFrame|capture/)
  assert.match(provider, /persistenceQueue\.current\.catch/)
  assert.match(provider, /theme: AppTheme/)
  assert.match(provider, /THEME_CANONICAL_COMMIT/)
  assert.match(provider, /void persist\(current\.targetPreference\)/)
  assert.match(provider, /<ThemeTransitionLayer transition=\{transition\}/)
  assert.match(layer, /runOnJS\(finish\)\(\)/)
})

test.skip('theme accent is one feathered GPU sweep from the Home button without scaling app content', () => {
  const layer = read('src', 'theme', 'ThemeTransitionLayer.tsx')
  assert.match(layer, /const span = Math\.ceil\(Math\.hypot\(width, height\) \* 1\.8\)/)
  assert.match(layer, /THEME_SWEEP_DURATION_MS = 420/)
  assert.match(layer, /THEME_SWEEP_EDGE_WIDTH_DP = 38/)
  assert.equal((layer.match(/<LinearGradient/g) || []).length, 1)
  assert.doesNotMatch(layer, /<Circle|<RadialGradient|<Mask(?:\s|>)|useAnimatedProps|animatedProps=|<Image/)
  assert.match(layer, /transformOrigin: 'left center'/)
  assert.match(layer, /\{ scaleX: progress\.value \}/)
  assert.match(layer, /pointerEvents="none"/)
  assert.match(layer, /Easing\.bezier\(0\.18, 0\.22, 0\.58, 1\)/)
})

test.skip('old bitmap preparation and frame diagnostics are absent from the live transition path', () => {
  const provider = read('src', 'theme', 'ThemePreferenceProvider.tsx')
  const layer = read('src', 'theme', 'ThemeTransitionLayer.tsx')
  assert.doesNotMatch(provider, /getInfoAsync|OLD_CAPTURE_MS|CAPTURE_PIXEL_WIDTH|requestAnimationFrame/)
  assert.doesNotMatch(layer, /useFrameCallback|frameStalls|Image|Mask/)
})

test.skip('theme toggle replaces rapid transitions by id and persists only canonical commits', () => {
  const provider = read('src', 'theme', 'ThemePreferenceProvider.tsx')
  assert.match(provider, /const transitionSequence = useRef\(0\)/)
  assert.match(provider, /const basePreference = currentTransition\?\.targetPreference \?\? preferenceRef\.current/)
  assert.match(provider, /current\.id !== id\) return/)
  assert.match(provider, /preferenceRef\.current = current\.targetPreference/)
  assert.match(provider, /SecureStore\.setItemAsync\(APPEARANCE_PREFERENCE_KEY, next\)/)
  assert.match(provider, /<ThemeTransitionLayer transition=\{transition\}/)
})
