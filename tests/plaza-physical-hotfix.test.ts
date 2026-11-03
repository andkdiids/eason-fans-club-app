import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (...parts: string[]) => readFileSync(resolve(...parts), 'utf8')

test('plaza filter strips size to their content instead of growing into screen-sized gaps', () => {
  const categories = read('src', 'components', 'CategoryTabs.tsx')
  const plaza = read('app', '(tabs)', 'index.tsx')
  assert.match(categories, /horizontal\s+style=\{styles\.scroll\}/)
  assert.match(categories, /scroll:\s*\{\s*flexGrow:\s*0,\s*flexShrink:\s*0\s*\}/)
  assert.match(plaza, /topicScroll:\s*\{\s*flexGrow:\s*0,\s*flexShrink:\s*1\s*\}/)
  assert.doesNotMatch(categories, /flex:\s*1|minHeight:\s*\d{3,}|Dimensions\.get|useWindowDimensions/)
  assert.doesNotMatch(plaza, /minHeight:\s*(?:Dimensions\.get|\w+Height)|height:\s*\w+Height\s*\*/)
})

test('plaza filters and posts share one virtualized vertical feed with one refresh owner', () => {
  const plaza = read('app', '(tabs)', 'index.tsx')
  const feed = read('src', 'components', 'PlazaMasonryFeed.tsx')
  assert.match(plaza, /listHeaderComponent=\{listHeader\}/)
  assert.match(plaza, /<PlazaPrimaryHeader\s+mode=\{primaryMode\}/)
  assert.match(plaza, /<CategoryTabs\s+testID="plaza-board-tabs"/)
  assert.match(plaza, /<ScrollView horizontal style=\{styles\.topicScroll\}/)
  assert.equal((feed.match(/createAnimatedComponent\(FlatList/g) || []).length, 1)
  assert.equal((feed.match(/<RefreshControl\b/g) || []).length, 1)
  assert.doesNotMatch(feed, /ListHeaderComponent=\{listHeader\}/)
  assert.match(feed, /data=\{bands\}/)
  assert.doesNotMatch(feed, /leftRef|rightRef|syncingSide|<ScrollView\b/)
  assert.match(feed, /useAnimatedScrollHandler/)
  assert.match(feed, /const secondaryProgress = useSharedValue\(1\)/)
  assert.match(feed, /height: secondaryHeaderHeight === null \? undefined : secondaryHeaderHeight \* secondaryProgress\.value/)
  assert.doesNotMatch(feed, /plaza-secondary-header-spacer|secondaryHeaderOverlay/)
  assert.ok(feed.indexOf('testID="plaza-secondary-header-collapse"') < feed.indexOf('<AnimatedFlatList'))
  assert.doesNotMatch(feed, /stickyHeaderIndices/)
  assert.equal((feed.match(/refreshControl=/g) || []).length, 1)
})

test('initial loading, pull refresh, and pagination have independent states and indicators', () => {
  const plaza = read('app', '(tabs)', 'index.tsx')
  const feed = read('src', 'components', 'PlazaMasonryFeed.tsx')
  assert.match(plaza, /initialLoading/)
  assert.match(plaza, /refreshing/)
  assert.match(plaza, /loadingMore/)
  assert.match(plaza, /kind === 'refresh' && refreshInFlight\.current/)
  assert.match(plaza, /kind === 'more' && \(paginationInFlight\.current/)
  assert.equal((feed.match(/<ActivityIndicator\b/g) || []).length, 1)
  assert.match(feed, /ListFooterComponent=\{listFooter\}/)
  assert.match(feed, /refreshControl=\{<RefreshControl refreshing=\{refreshing\}/)
})

test('masonry is virtualized in continuous stable-ID bands and does not do JavaScript work per scroll frame', () => {
  const feed = read('src', 'components', 'PlazaMasonryFeed.tsx')
  const masonry = read('src', 'lib', 'masonry.ts')
  const card = read('src', 'components', 'PlazaMasonryCard.tsx')
  const cardLayout = read('src', 'lib', 'plaza-card-layout.ts')
  assert.match(feed, /createMasonryBands\(/)
  assert.match(feed, /splitMasonryColumns\(/)
  assert.match(feed, /position: 'absolute'/)
  assert.match(feed, /initialNumToRender=\{2\}/)
  assert.match(feed, /windowSize=\{5\}/)
  assert.match(feed, /key=\{post\.id\}/)
  assert.match(feed, /memo\(function BandCell/)
  assert.match(card, /memo\(function PlazaMasonryCard/)
  assert.match(cardLayout, /return width && height && width > 0 && height > 0 \? width \/ height : PLAZA_NORMAL_MEDIA_ASPECT_RATIO/)
  assert.doesNotMatch(card, /onLoad=/)
  assert.match(masonry, /placementsByBand/)
  assert.match(masonry, /columnY\[column\] = top \+ itemHeight \+ gap/)
  assert.match(feed, /useAnimatedScrollHandler/)
  assert.doesNotMatch(feed, /setInterval|requestAnimationFrame|setState\(/)
  assert.doesNotMatch(read('app', '(tabs)', 'index.tsx'), /\bonScroll\s*=|scrollEventThrottle|setInterval|preferredRefreshRate|setFrameRate/)
})

test('plaza keeps cursor, feed seed, seen IDs, refresh, and pagination API semantics', () => {
  const plaza = read('app', '(tabs)', 'index.tsx')
  assert.match(plaza, /forumApi\.discover\(/)
  for (const field of ['cursor', 'feedSeed', 'seenPostIds', 'seenAuthorIds']) {
    assert.ok(plaza.includes(`${field}: reset ?`), `missing existing ${field} request semantics`)
  }
  assert.match(plaza, /setPosts\(\(current\) => kind === 'initial'[\s\S]*?kind === 'refresh'[\s\S]*?mergeRefreshedPlazaPosts/)
  assert.match(plaza, /onRefresh=\{onRefresh\}/)
  assert.match(plaza, /onLoadMore=\{onLoadMore\}/)
})
