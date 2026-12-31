import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { ACTIVE_TAB_KEYS, activeTabIndex, activeTabKeyAt } from '../src/lib/active-pager-swipe'

const read = (path: string) => readFileSync(path, 'utf8')

test('Active Syndrome hosts a four-page horizontal pager with all panels permanently mounted', () => {
  const screen = read('src/components/ActiveSyndromeOverlay.tsx')
  assert.match(screen, /HorizontalPager/)
  assert.match(screen, /Animated\.createAnimatedComponent\(ScrollView\)/)
  assert.match(screen, /pagingEnabled/)
  assert.match(screen, /directionalLockEnabled/)
  assert.match(screen, /decelerationRate="fast"/)
  assert.match(screen, /onMomentumScrollEnd=\{onPagerSettled\}/)
  assert.match(screen, /testID="active-syndrome-pager"/)
  assert.match(screen, /<ActiveMessagesPanel active=\{activeTab === 'chat'\} \/>/)
  assert.match(screen, /<ActiveContactsPanel active=\{activeTab === 'friends'\}/)
  assert.match(screen, /<ActiveTodayPanel active=\{activeTab === 'today'\} overview=\{overview\}/)
  assert.match(screen, /<ActiveNewLifePanel overview=\{overview\}/)
  // State preservation: pages are mounted unconditionally, never keyed/remounted per tab.
  assert.doesNotMatch(screen, /activeTab === 'chat' \? <|activeTab === 'friends' \? </)
})

test('Tab order is fixed: chat, friends, today, new-life with hard boundaries', () => {
  const swipe = read('src/lib/active-pager-swipe.ts')
  assert.match(swipe, /\['chat', 'friends', 'today', 'new-life'\]/)
  assert.match(swipe, /'worklet'/)
  // No wrap-around: clamping keeps index 0 and the last index stable.
  assert.match(swipe, /index <= 0 \? 'chat'/)
  assert.match(swipe, /: 'new-life'/)
  const screen = read('src/components/ActiveSyndromeOverlay.tsx')
  assert.match(screen, /Math\.max\(0, Math\.min\(ACTIVE_TAB_COUNT - 1 \+ Number\(hasReviews\),/)
})

test('Tabs header tracks pager progress with a UI-thread indicator and interpolated labels', () => {
  const header = read('src/components/active/ActiveTabsHeader.tsx')
  assert.match(header, /pagerProgress: SharedValue<number>/)
  assert.match(header, /useAnimatedStyle/)
  assert.match(header, /interpolateColor/)
  assert.match(header, /const center = x \+ width \/ 2/)
  assert.match(header, /left \+ \(right - left\) \* \(progress - index\) - 10/)
  assert.match(header, /accessibilityRole="tab"/)
  assert.match(header, /accessibilityState=\{\{ selected: item\.key === activeTab \}\}/)
  assert.match(header, /onPress=\{\(\) => onTabChange\(item\.key\)\}/)
})

test('Pager scrolls follow finger via scroll offset, not instant jumps', () => {
  const screen = read('src/components/ActiveSyndromeOverlay.tsx')
  assert.match(screen, /useAnimatedScrollHandler/)
  assert.match(screen, /event\.contentOffset\.x \/ Math\.max\(1, width\)/)
  // Tab tap animates the scroll position instead of remounting pages.
  assert.match(screen, /pagerRef\.current\?\.scrollTo\(\{ x: width \* activeTabIndex\(nextTab, hasReviews\), y: 0, animated: !reduceMotion \}\)/)
  assert.match(screen, /useReduceMotion\(\)/)
})

test('Panels load once when first activated and keep their own refresh handles', () => {
  const messages = read('src/components/active/ActiveMessagesPanel.tsx')
  const contacts = read('src/components/active/ActiveContactsPanel.tsx')
  // Chat reads the app-level store, so it only revalidates once per activation.
  assert.match(messages, /const wasActive = useRef\(false\)/)
  assert.match(messages, /if \(wasActive\.current\) return/)
  assert.match(messages, /refreshConversations\(\{ silent: hasItems \}\)/)
  assert.match(messages, /onRefresh=\{\(\) => void refreshConversations\(\)\}/)
  // Contacts owns its own loader and refresh handle.
  assert.match(contacts, /hasLoadedRef\.current/)
  assert.match(contacts, /if \(!active\) return/)
  assert.match(contacts, /void load\(false, hasLoadedRef\.current && lastLoadedGroup\.current === selectedGroup\)/)
  assert.match(contacts, /onRefresh=\{\(\) => void load\(true\)\}/)
})

test('Today and New Life panels preserve expansion state locally and share parent data', () => {
  const today = read('src/components/active/ActiveTodayPanel.tsx')
  const newLife = read('src/components/active/ActiveNewLifePanel.tsx')
  assert.match(today, /useState\(false\)/)
  assert.match(today, /completedExpanded/)
  assert.match(newLife, /newLifeExpanded/)
  assert.match(newLife, /newLifeCompletedExpanded/)
  // Neither panel fetches: data flows from the single parent overview load.
  assert.doesNotMatch(today, /dataSource\.getOverview|fetch\(/)
  assert.doesNotMatch(newLife, /getOverview\(\)/)
})

test('permission changes remap the same tab keys without remounting the four normal pages', () => {
  assert.deepEqual(ACTIVE_TAB_KEYS.map((key, index) => [activeTabIndex(key), activeTabIndex(key, true), activeTabKeyAt(index + 1, true)]), [[0, 1, 'chat'], [1, 2, 'friends'], [2, 3, 'today'], [3, 4, 'new-life']])
  assert.equal(activeTabKeyAt(0, true), 'reviews')
  assert.equal(activeTabIndex('reviews'), 2)
  assert.equal(activeTabKeyAt(100), 'new-life')
  const screen = read('src/components/ActiveSyndromeOverlay.tsx')
  assert.match(screen, /selectedTab === 'reviews' && !hasReviews \? 'today'/)
  assert.match(screen, /hasReviews \? <View key="reviews"/)
  assert.match(screen, /const hasReviews = review\.layoutHasReviews/)
  assert.match(screen, /review\.scope \? <PostReviewDeck/)
  assert.match(screen, /PostReviewDeck key=\{review\.scope\}/)
  for (const key of ACTIVE_TAB_KEYS) assert.match(screen, new RegExp('key="' + key + '"'))
})
