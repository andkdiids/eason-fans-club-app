import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { DETAIL_ACTION_HEIGHT, DETAIL_ACTION_ICON_SIZE, DETAIL_ACTION_ICON_SLOT, DETAIL_ACTION_WIDTH, detailActionText } from '../src/lib/detail-action-layout'
import { absoluteTabCenterError } from '../src/lib/tab-bar-geometry'
import { advancePlazaSecondaryScrollState, PLAZA_SECONDARY_TOP_THRESHOLD_DP, type PlazaSecondaryScrollState } from '../src/lib/plaza-secondary-visibility'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')

test('Plaza Secondary occupies normal flow space and one progress drives visibility and feed space', () => {
  const feed = read('src/components/PlazaMasonryFeed.tsx')
  const header = feed.indexOf('testID="plaza-secondary-header-collapse"')
  const list = feed.indexOf('<AnimatedFlatList')
  assert.ok(header >= 0 && list > header)
  assert.match(feed, /const secondaryProgress = useSharedValue\(1\)/)
  assert.match(feed, /height: secondaryHeaderHeight === null \? undefined : secondaryHeaderHeight \* secondaryProgress\.value/)
  assert.match(feed, /opacity: secondaryProgress\.value/)
  assert.match(feed, /secondaryHeaderHeight \* \(1 - secondaryProgress\.value\)/)
  assert.doesNotMatch(feed, /ListHeaderComponent|plaza-secondary-header-spacer|secondaryHeaderOverlay/)
  assert.match(feed, /advancePlazaSecondaryScrollState\(previous, y, 0\)/)
  assert.doesNotMatch(feed, /direction > 0 \? !state\.collapsed : state\.collapsed/)
  assert.match(read('src/components/PlazaPrimaryFeedPage.tsx'), /trendingTopics\.length \? <View style=\{styles\.trendingRow\}/)
})

test('Secondary shows only in the top zone and remains hidden during mid-feed upward scrolling', () => {
  let state: PlazaSecondaryScrollState = { direction: 0, distance: 0, collapsed: false }
  assert.equal(PLAZA_SECONDARY_TOP_THRESHOLD_DP, 16)
  state = advancePlazaSecondaryScrollState(state, 0, 0)
  assert.equal(state.collapsed, false)
  state = advancePlazaSecondaryScrollState(state, 40, 40)
  assert.equal(state.collapsed, true)
  state = advancePlazaSecondaryScrollState(state, 550, 510)
  assert.equal(state.collapsed, true)
  state = advancePlazaSecondaryScrollState(state, 300, -250)
  assert.equal(state.collapsed, true)
  state = advancePlazaSecondaryScrollState(state, 17, -283)
  assert.equal(state.collapsed, true)
  state = advancePlazaSecondaryScrollState(state, PLAZA_SECONDARY_TOP_THRESHOLD_DP, -1)
  assert.equal(state.collapsed, false)
})

test('bottom tab diagnostics compare actual screen frames and full-width cell centers', () => {
  const barSource = read('src/components/AppTabBar.tsx')
  assert.match(barSource, /barRef\.current\?\.measureInWindow/)
  assert.match(barSource, /rowRef\.current\?\.measureInWindow/)
  assert.match(barSource, /indicatorRef\.current\?\.measureInWindow/)
  assert.match(barSource, /target\?\.measureInWindow/)
  assert.match(barSource, /BOTTOM TAB INDICATOR GEOMETRY/)
  assert.match(barSource, /deltaIconSlotDp/)
  assert.match(barSource, /deltaIconVisualDp/)
  assert.match(barSource, /deltaLabelDp/)
  assert.match(barSource, /deltaIndicatorDp/)
  assert.match(barSource, /iconVisualMeasurement/)
  assert.match(barSource, /screenWidth: Dimensions\.get\('window'\)\.width/)
  assert.match(barSource, /withinHalfDp:/)
  assert.match(barSource, /<Pressable[\s\S]*onPress=\{activeDoubleAction \? undefined : onSingle\}/)
  assert.match(barSource, /iconSlot: \{ width: 28, height: 28/)
  assert.match(barSource, /avatarFrame: \{ width: 28, height: 28/)
  assert.match(barSource, /avatarVisual: \{ width: 24, height: 24/)
  for (const width of [360, 393, 412, 430]) {
    const bar = { x: 12, width }
    const row = { x: 12, width }
    const cellWidth = width / 5
    for (let index = 0; index < 5; index += 1) {
      assert.ok(absoluteTabCenterError(bar, row, { x: index * cellWidth, width: cellWidth }, index) <= 0.5)
      const cellCenter = index * cellWidth + cellWidth / 2
      for (const slotWidth of [28, 23, 24, cellWidth, 21]) {
        const child = { x: cellCenter - slotWidth / 2, width: slotWidth }
        assert.ok(Math.abs(child.x + child.width / 2 - cellCenter) <= 0.5)
      }
    }
    assert.ok(absoluteTabCenterError(bar, { x: 16, width: width - 4 }, { x: cellWidth * 2, width: cellWidth }, 2) > 0.5)
  }
})

test('detail action text keeps semantic labels at zero and fixed dimensions for all counts', () => {
  assert.deepEqual([DETAIL_ACTION_WIDTH, DETAIL_ACTION_HEIGHT, DETAIL_ACTION_ICON_SLOT, DETAIL_ACTION_ICON_SIZE], [68, 56, 28, 24])
  for (const count of [0, null, undefined]) {
    assert.equal(detailActionText(count, '点赞'), '点赞')
    assert.equal(detailActionText(count, '收藏'), '收藏')
    assert.equal(detailActionText(count, '评论'), '评论')
  }
  for (const count of [1, 9, 10, 25, 99, 999]) {
    assert.equal(detailActionText(count, '点赞'), String(count))
    assert.equal(detailActionText(count, '收藏'), String(count))
    assert.equal(detailActionText(count, '评论'), String(count))
  }
  const item = read('src/components/DetailActionItem.tsx')
  assert.match(item, /width: DETAIL_ACTION_WIDTH, height: DETAIL_ACTION_HEIGHT/)
  assert.match(item, /width: DETAIL_ACTION_ICON_SLOT, height: DETAIL_ACTION_ICON_SLOT/)
  assert.match(item, /fontSize: 15, includeFontPadding: false, lineHeight: 20/)
})

test('Detail uses a shared heart plus fixed four-zone action bar and outline star/comment icons', () => {
  const detail = read('app/post/[postId].tsx')
  assert.match(detail, /<View style=\{styles\.actionBar\} testID="post-detail-bottom-action-bar">/)
  assert.match(detail, /PostLikeButton[\s\S]*size=\{DETAIL_ACTION_ICON_SIZE\}[\s\S]*iconSlotSize=\{28\}[\s\S]*emptyLabel="点赞"/)
  assert.match(detail, /DETAIL_STAR_PATH/)
  assert.match(detail, /DETAIL_COMMENT_PATH/)
  assert.match(detail, /viewBox="0 0 24 24"/)
  assert.match(detail, /accessibilityLabel=\{post\.favoritedByMe \? '取消收藏' : '收藏'\}[\s\S]*disabled=\{favoriting \|\| !authReady \|\| status !== 'authenticated' \|\| !user\}[\s\S]*label="收藏"[\s\S]*count=\{post\.favoriteCount\}[\s\S]*onPress=\{\(\) => void togglePostFavorite\(\)\}/)
  assert.match(detail, /label="评论"[\s\S]*count=\{post\.replyCount\}[\s\S]*onPress=\{scrollToComments\}/)
  assert.match(detail, /actionBar: \{ width: '100%', height: 56/)
  assert.match(detail, /replyTriggerArea: \{ flex: 1, minWidth: 0, height: 44/)
  assert.match(detail, /useSafeAreaInsets/)
  assert.match(detail, /<Screen edges=\{\['top'\]\}>/)
  assert.match(detail, /paddingBottom: Math\.max\(insets\.bottom, 6\)/)
  assert.doesNotMatch(detail, /<Screen edges=\{\['top', 'bottom'\]\}>/)
  assert.doesNotMatch(detail, /bookmark|❤️|💗/)
})

test('Ecenter distinguishes confirmed anonymous from API failure and uses the root auth context', () => {
  const root = read('app/_layout.tsx')
  const tabs = read('app/(tabs)/_layout.tsx')
  const home = read('app/(tabs)/home.tsx')
  const tabBar = read('src/components/AppTabBar.tsx')
  const sheet = read('src/components/EcenterSheet.tsx')
  assert.match(root, /<AuthProvider>\s*<AccountScopedApp/)
  assert.match(root, /function AccountScopedApp[\s\S]*<RootNavigator/)
  assert.match(tabs, /<EcenterProvider>/)
  assert.match(home, /useAuth\(\)/)
  assert.match(tabBar, /useAuth\(\)/)
  assert.match(sheet, /useAuth\(\)/)
  assert.match(sheet, /status === 'unauthenticated'[\s\S]*请先登录/)
  assert.match(sheet, /E院中心加载失败，请重试/)
  assert.match(sheet, /e-center-retry/)
  assert.doesNotMatch(sheet, /canLoadAuthenticatedData\(status, authReady\)|<AuthProvider|signOut\(/)
  const client = read('src/api/client.ts')
  assert.match(client, /ECENTER LOAD/)
  assert.match(client, /const authMode = authorization\?\.toLowerCase\(\)\.startsWith\('bearer '\) \? 'BEARER' : 'NONE'/)
  assert.match(client, /authTokenPresent: Boolean\(accessToken\)/)
  assert.match(client, /credentialsMode: 'OMIT'/)
  for (const category of ['AUTH_ERROR', 'NETWORK_ERROR', 'SERVER_ERROR', 'PARSE_ERROR', 'UNKNOWN']) {
    assert.ok(client.includes(category), `missing Ecenter diagnostic category ${category}`)
  }
})
