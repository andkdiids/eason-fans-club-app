import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { profileRouteForUid } from '../src/lib/user-identity'
import { navigateToPostAuthorProfile } from '../src/lib/post-author-navigation'
import { postDetailRoute, publicAuthorUidFromRoute } from '../src/lib/post-detail-navigation'
import {
  THEME_REVEAL_DURATION_MS,
  THEME_REVEAL_EDGE_OVERSCAN_DP,
  THEME_REVEAL_FEATHER_DP,
  themeRevealGeometry,
  themePointInRoot,
  themeRevealGradientStops,
} from '../src/theme/theme-transition'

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
  assert.match(profile, /identityTextLowered: \{ transform: \[\{ translateY: 12 \}\] \}/)
  assert.match(profile, /identityUid: \{ marginTop: 4/)
  assert.match(profile, /heroMetrics: \{[^}]*marginTop: 2/)
  assert.match(hero, /onPress=\{onFollowing\}[^>]*testID="profile-following-count"/)
  assert.match(hero, /onPress=\{onFollowers\}[^>]*testID="profile-follower-count"/)
  assert.doesNotMatch(profile, /function ProfileMetrics|key: 'metrics'|item\.key === 'metrics'/)
})

test('theme reveal starts before live state commit and never captures UI pixels', () => {
  const provider = read('src', 'theme', 'ThemePreferenceProvider.tsx')
  const layer = read('src', 'theme', 'ThemeTransitionLayer.tsx')
  assert.doesNotMatch(provider, /captureRef|captureThemeFrame|releaseCapture|view-shot/)
  assert.doesNotMatch(layer, /<Image|MaskedView|<Mask(?:\s|>)|snapshot/)
  const toggleBlock = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt'), provider.indexOf('const onTransitionFinish'))
  assert.ok(toggleBlock.indexOf('setTransition(') < toggleBlock.indexOf('return persist(next)'))
  assert.match(toggleBlock, /if \(!canReveal\) setPreferenceState\(next\)/)
  assert.match(provider, /const onTransitionCommit = useCallback[\s\S]*setPreferenceState\(active.target\)/)
  assert.match(provider, /persistenceQueue\.current\.catch/)
  assert.match(provider, /setTransition\(\(current\) => current\?\.id === id \? null : current\)/)
  assert.match(layer, /runOnJS\(finish\)\(\)/)
})

test('theme accent uses a single circular GPU transform without scaling app content', () => {
  const layer = read('src', 'theme', 'ThemeTransitionLayer.tsx')
  const geometry = themeRevealGeometry(360, 748, { x: 327, y: 36 })
  assert.ok(geometry)
  const corners = [
    Math.hypot(geometry.originX, geometry.originY),
    Math.hypot(geometry.width - geometry.originX, geometry.originY),
    Math.hypot(geometry.originX, geometry.height - geometry.originY),
    Math.hypot(geometry.width - geometry.originX, geometry.height - geometry.originY),
  ]
  assert.equal(geometry.maxRadius, Math.max(...corners))
  assert.match(layer, /radius = Math\.ceil\(transition\.maxRadius \+ REVEAL_FEATHER_DP\)/)
  assert.match(layer, /const TEXTURE_RADIUS_DP = 256/)
  assert.equal((layer.match(/<Circle /g) || []).length, 1)
  assert.match(layer, /transform: \[\{ scale: interpolate\(progress\.value/)
  assert.doesNotMatch(layer, /<Mask(?:\s|>)|useAnimatedProps|animatedProps=|<Image/)
  assert.match(layer, /pointerEvents="none"/)
  assert.equal(THEME_REVEAL_DURATION_MS, 520)
  assert.equal(THEME_REVEAL_FEATHER_DP, 26)
  assert.match(layer, /Easing\.bezier\(0\.18, 0\.22, 0\.58, 1\)/)
})

test('root-local origin conversion accounts for system insets and validates 1080x2316-like and wider screens', () => {
  const localPoint = themePointInRoot({ x: 327, y: 60 }, { x: 0, y: 24, width: 360, height: 748 })
  assert.deepEqual(localPoint, { x: 327, y: 36 })
  const phone = themeRevealGeometry(360, 748, localPoint!)
  assert.ok(phone)
  assert.equal(phone.originX, 327)
  assert.equal(phone.originY, 36)
  assert.equal(themePointInRoot({ x: 400, y: 60 }, { x: 0, y: 24, width: 360, height: 748 }), null)
  const wider = themeRevealGeometry(412, 860, { x: 382, y: 48 })
  assert.ok(wider)
  assert.equal(wider.maxRadius, wider.farthestCornerDistance)
})

test('native radial mask has one continuous 26dp feather band and no opacity rings', () => {
  const stops = themeRevealGradientStops(900)
  const offsets = stops.filter((_, index) => index % 2 === 0)
  assert.equal(stops.length, 12)
  assert.ok(offsets.every((offset, index) => index === 0 || offset > offsets[index - 1]))
  assert.ok(Math.abs((1 - offsets[1]) * 900 - THEME_REVEAL_FEATHER_DP) < 1e-9)
  assert.equal(stops.at(-1), 0x00ffffff)
  assert.equal(themeRevealGradientStops(0).at(-1), 0x00ffffff)
})

test('mask final radius covers every viewport corner beyond the complete feather band', () => {
  for (const [width, height, origin] of [
    [360, 748, { x: 327, y: 36 }],
    [412, 860, { x: 384, y: 48 }],
    [393, 852, { x: 370, y: 42 }],
  ] as const) {
    const geometry = themeRevealGeometry(width, height, origin)
    assert.ok(geometry)
    const lastFrameRadius = geometry.maxRadius + THEME_REVEAL_FEATHER_DP + THEME_REVEAL_EDGE_OVERSCAN_DP
    assert.ok(lastFrameRadius - geometry.farthestCornerDistance >= THEME_REVEAL_FEATHER_DP + THEME_REVEAL_EDGE_OVERSCAN_DP)
  }
})

test('old bitmap preparation and frame diagnostics are absent from the live transition path', () => {
  const provider = read('src', 'theme', 'ThemePreferenceProvider.tsx')
  const layer = read('src', 'theme', 'ThemeTransitionLayer.tsx')
  assert.doesNotMatch(provider, /getInfoAsync|OLD_CAPTURE_MS|CAPTURE_PIXEL_WIDTH|requestAnimationFrame/)
  assert.doesNotMatch(layer, /useFrameCallback|frameStalls|Image|Mask/)
})

test('theme toggle accepts rapid presses, persists preference, and respects reduced motion', () => {
  const provider = read('src', 'theme', 'ThemePreferenceProvider.tsx')
  const layer = read('src', 'theme', 'ThemeTransitionLayer.tsx')
  assert.match(provider, /preferenceRef\.current = next/)
  assert.match(provider, /transitionSequence\.current/)
  assert.match(provider, /SecureStore\.setItemAsync\(APPEARANCE_PREFERENCE_KEY, next\)/)
  assert.match(provider, /geometry && !reduceMotion/)
  assert.match(layer, /if \(transition\.reducedMotion\)/)
  assert.match(layer, /accessibilityElementsHidden/)
  assert.match(layer, /pointerEvents="none"/)
})
