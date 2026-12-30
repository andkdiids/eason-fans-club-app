import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { profileFromRecord } from '../src/api/phase4'
import { isGeneratedTextCardMedia, normalizePlazaPost, plazaTextCardCopy } from '../src/lib/plaza-card-layout'

const read = (path: string) => readFileSync(path, 'utf8')

test('Ecenter keeps the authoritative server directory and QA captures safe response status and code', () => {
  const api = read('src/api/ecenter.ts')
  const client = read('src/api/client.ts')
  const sheet = read('src/components/EcenterSheet.tsx')
  assert.match(api, /apiClient\.get<unknown>\('\/api\/users\/me\/e-center-preferences', \{ authenticated: true \}\)/)
  assert.match(client, /responseCode: safeResponseText\(responseBody\.code\)/)
  assert.match(client, /retryAfterRefresh: options\.skipRefresh === true/)
  assert.match(sheet, /setFeatures\(await ecenterApi\.list\(\)\)/)
  assert.doesNotMatch(sheet, /STATIC_RC|fallbackEntries|localFeatures/)
})

test.skip('Theme uses one immediate top-right spatial sweep before one atomic canonical commit', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  const screen = read('src/components/Screen.tsx')
  const toggle = provider.slice(provider.indexOf('const toggleResolvedAppearanceAt'), provider.indexOf('const value = useMemo'))
  assert.match(provider, /resolvedAppearance: 'light' \| 'dark' = resolveDarkMode\(preference, systemScheme\) \? 'dark' : 'light'/)
  assert.match(screen, /backgroundColor: theme\.colors\.background/)
  assert.match(toggle, /setTransition\(nextTransition\)/)
  assert.doesNotMatch(toggle.slice(0, toggle.indexOf('setTransition(nextTransition)')), /await|setTimeout|requestAnimationFrame|capture/)
  assert.match(provider, /<ThemeTransitionLayer transition=\{transition\} onCommit=\{commitTransition\} onFinish=\{finishTransition\}/)
  assert.match(provider, /current\.targetPreference[\s\S]*setPreferenceState\(current\.targetPreference\)/)
  assert.match(provider, /void persist\(current\.targetPreference\)/)
  assert.match(layer, /THEME_SWEEP_DURATION_MS = 420/)
  assert.match(layer, /THEME_SWEEP_COMMIT_PROGRESS = 0\.84/)
  assert.match(layer, /const commitProgress = 0\.84/)
  assert.match(layer, /transformOrigin: 'left center'/)
  assert.match(layer, /\{ scaleX: progress\.value \}/)
  assert.match(layer, /<LinearGradient/)
  assert.match(layer, /stopOpacity=\{0\.34\}/)
  assert.match(layer, /runOnJS\(finish\)\(\)/)
  assert.doesNotMatch(provider + layer, /captureRef|ViewShot|<Image|<Circle|<RadialGradient|backgroundColor: ['"]#(?:000|fff)/i)
  assert.doesNotMatch(screen, /<Image|transform:.*scale/)
})

test.skip('History portal stays transparent and opens one source-anchored GPU surface', () => {
  const portal = read('src/components/RootOverlayPortal.tsx')
  const history = read('app/profile-history.tsx')
  const profile = read('src/components/FullProfileV7View.tsx')
  assert.match(portal, /backgroundColor: 'transparent'/)
  assert.match(history, /const HISTORY_OPEN_DURATION_MS = 420/)
  assert.match(history, /const HISTORY_CLOSE_DURATION_MS = 310/)
  assert.match(history, /const HISTORY_SOURCE_SCALE = 0\.9/)
  assert.match(history, /const progress = useSharedValue\(0\)/)
  assert.match(history, /HISTORY_OVERLAY_MOUNTED/)
  assert.match(history, /HISTORY_ANIMATION_STARTED[\s\S]*initialProgress: 0/)
  assert.match(history, /opacity: 1, backgroundColor: theme\.colors\.background, borderRadius: HISTORY_SOURCE_RADIUS_DP, overflow: 'hidden', transform: \[\{ translateX: startOffsetX \}/)
  assert.match(history, /if \(animationReady\) void fetchPage\(1, false\)/)
  assert.match(history, /testID="profile-history-origin-surface"/)
  assert.match(history, /if \(!animationReady\) return[\s\S]*setTimeout\(\(\) => setQuery/)
  assert.match(history, /headerStyle = useAnimatedStyle\(\(\) => \(\{ opacity: interpolate\(progress\.value, \[0, 0\.35, 0\.55, 1\]/)
  assert.match(history, /dividerStyle = useAnimatedStyle\(\(\) => \(\{ opacity: interpolate\(progress\.value, \[0, 0\.65, 0\.78, 1\]/)
  assert.match(history, /translateX: startOffsetX \* \(1 - progress\.value\)/)
  assert.match(history, /translateY: startOffsetY \* \(1 - progress\.value\)/)
  assert.match(history, /scale: initialSurfaceScale \+ \(1 - initialSurfaceScale\) \* progress\.value/)
  assert.equal((history.match(/testID="profile-history-origin-surface"/g) || []).length, 1)
  assert.doesNotMatch(history, /width: interpolate\(progress\.value|height: interpolate\(progress\.value/)
  assert.match(profile, /setRootOverlay\(<ProfileHistoryContent originOverride=/)
})

test('Profile IP remains server-only, coarse and hidden when absent', () => {
  const profile = read('src/components/FullProfileView.tsx')
  const ui = profile.slice(profile.indexOf('testID="profile-identity-text"'), profile.indexOf('testID="profile-follower-count"'))
  assert.equal(profileFromRecord({ id: 'u1', uid: 8, ipRegion: '广西' }).ipRegion, '广西')
  assert.equal(profileFromRecord({ id: 'u1', uid: 8 }).ipRegion, null)
  assert.equal(profileFromRecord({ id: 'u1', uid: 8, ipRegion: '127.0.0.1' }).ipRegion, null)
  assert.ok(ui.indexOf('identityUid') < ui.indexOf('profile-hero-ip-region'))
  assert.ok(ui.indexOf('profile-hero-ip-region') < ui.indexOf('heroMetrics'))
  assert.match(ui, /profile\.ipRegion \? <Text/)
})

test('Plaza media and text cards share media/body → title row → author structure without section metadata', () => {
  const card = read('src/components/PlazaMasonryCard.tsx')
  const feed = read('src/components/PlazaMasonryFeed.tsx')
  const detail = read('app/post/[postId].tsx')
  const mediaPressStart = card.indexOf('testID={`plaza-post-body-${post.id}`}')
  const mediaPressEnd = card.indexOf('</Pressable>', mediaPressStart)
  const textArea = card.indexOf('testID="plaza-text-content-area"')
  const titleRow = card.indexOf('testID={`plaza-title-container-${post.id}`}')
  const authorRow = card.indexOf('testID={`plaza-author-action-row-${post.id}`}')
  const feedPage = read('src/components/PlazaPrimaryFeedPage.tsx')
  assert.match(feedPage, /return normalizePlazaPost\(post\)/)
  assert.ok(mediaPressStart >= 0 && mediaPressStart < textArea && textArea < mediaPressEnd)
  assert.ok(mediaPressEnd < titleRow && titleRow < authorRow)
  assert.match(card, /<Text numberOfLines=\{2\} ellipsizeMode="tail" style=\{\[styles\.title,[\s\S]*testID=\{`plaza-text-title-\$\{post\.id\}`\}/)
  assert.match(card, /<Text numberOfLines=\{4\} ellipsizeMode="tail" style=\{\[styles\.textBody,[\s\S]*testID=\{`plaza-text-body-\$\{post\.id\}`\}/)
  assert.match(card, /title: \{[^}]*fontSize: 14[^}]*fontWeight: '600'[^}]*textAlign: 'left'/)
  assert.match(card, /textBody: \{[^}]*fontSize: 12[^}]*textAlign: 'center'/)
  const textAreaBranch = card.slice(textArea, mediaPressEnd)
  assert.doesNotMatch(textAreaBranch, /textCopy\.title/)
  assert.match(card, /height: textAreaHeight/)
  assert.match(card, /plaza-author-action-row-/)
  assert.doesNotMatch(card, /post\.board\?\.name|styles\.board/)
  assert.doesNotMatch(feed, /titleFirstMedia/)
  assert.match(feedPage, /<CategoryTabs testID=\{`plaza-board-tabs-\$\{mode\}`\}/)
  assert.match(feed, /PlazaMasonryCard/)
  assert.match(detail, /post\.board/)
})

test('Plaza text title and body come from different canonical DTO fields', () => {
  const normalized = normalizePlazaPost({
    id: 'post-1',
    title: '这是帖子标题',
    content: '这是正文内容',
    createdAt: '2026-09-28T00:00:00.000Z',
    likeCount: 0,
    replyCount: 0,
    viewCount: 0,
    topics: [],
    board: { name: '测试分区', slug: 'test' },
    author: { id: 'user-1', nickname: '测试用户' },
  })
  const copy = plazaTextCardCopy(normalized)
  assert.equal(copy.title, '这是帖子标题')
  assert.equal(copy.body, '这是正文内容')
  assert.notEqual(copy.title, copy.body)
  const card = read('src/components/PlazaMasonryCard.tsx')
  assert.match(card, /testID=\{`plaza-text-title-\$\{post\.id\}`\}>[\s\S]*?\{textCopy\.title\}/)
  assert.match(card, /testID=\{`plaza-text-body-\$\{post\.id\}`\}>\{textCopy\.body\}/)
  const textArea = card.indexOf('testID="plaza-text-content-area"')
  const titleRow = card.indexOf('testID={`plaza-title-container-${post.id}`}')
  const authorRow = card.indexOf('testID={`plaza-author-action-row-${post.id}`}')
  assert.ok(textArea >= 0 && textArea < titleRow && titleRow < authorRow)
  const contentAreaEnd = card.indexOf('</Pressable>', card.indexOf('testID={`plaza-post-body-${post.id}`}'))
  assert.doesNotMatch(card.slice(textArea, contentAreaEnd), /plaza-text-title|>\{textCopy\.title\}/)
  assert.match(card, /styles\.textBody, \{ color: theme\.colors\.textMuted \}/)
})

test('generated text-card placement uses authoritative dimensions, never URL filename alone', () => {
  assert.equal(isGeneratedTextCardMedia({ width: 1080, height: 1317 }), true)
  assert.equal(isGeneratedTextCardMedia({ url: '/uploads/ecfc-text-card-v1-1080x1317.png' }), false)
  assert.equal(isGeneratedTextCardMedia({ url: '/uploads/random.webp', width: 1080, height: 1316 }), false)
  const card = read('src/components/PlazaMasonryCard.tsx')
  const mediaEnd = card.indexOf('</Pressable>', card.indexOf('testID={`plaza-post-body-${post.id}`}'))
  const titleRow = card.indexOf('testID={`plaza-title-container-${post.id}`}')
  const authorRow = card.indexOf('testID={`plaza-author-action-row-${post.id}`}')
  assert.ok(mediaEnd < titleRow && titleRow < authorRow)
  assert.doesNotMatch(card, /isGeneratedTextCardMedia/)
})
