import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { PLAZA_PRIMARY_MODES, plazaPrimaryModeAtIndex, plazaPrimaryPageIndex } from '../src/lib/plaza-primary-swipe'

const root = process.cwd()
const read = (file: string) => readFileSync(path.join(root, file), 'utf8')

test('plaza native pager maps Friends, Recommended, and Latest to stable adjacent pages', () => {
  assert.deepEqual(PLAZA_PRIMARY_MODES, ['friends', 'recommend', 'latest'])
  assert.deepEqual(PLAZA_PRIMARY_MODES.map(plazaPrimaryPageIndex), [0, 1, 2])
  assert.deepEqual([0, 1, 2, -1, 8].map(plazaPrimaryModeAtIndex), ['friends', 'recommend', 'latest', 'friends', 'latest'])
})

test('plaza uses a real horizontal paged ScrollView with independent persistent feed pages', () => {
  const screen = read('app/(tabs)/index.tsx')
  const feedPage = read('src/components/PlazaPrimaryFeedPage.tsx')
  const friendsApi = read('src/api/phase4.ts')

  assert.match(screen, /HorizontalPager = Animated\.createAnimatedComponent\(ScrollView\)/)
  assert.match(screen, /horizontal\s+pagingEnabled/)
  assert.match(screen, /onScroll=\{onPagerScroll\}/)
  assert.match(screen, /pagerProgress\.value\s*=\s*Math\.max\(0, Math\.min\(primaryModes\.length - 1, event\.contentOffset\.x \/ Math\.max\(1, width\)\)\)/)
  assert.match(screen, /primaryModes\.map\(\(mode\) => <View key=\{mode\} style=\{\{ width, flex: 1 \}\}>/)
  assert.match(screen, /<PlazaPrimaryFeedPage[\s\S]*?active=\{mode === primaryMode\}/)
  assert.match(screen, /pageRefs\.current\[primaryMode\]\?\.scrollToTop/)
  assert.doesNotMatch(screen, /Gesture\.Pan\(\)|getPlazaSwipeTarget|feedPreviewPosts/)
  assert.match(feedPage, /getFriendsActivity\(page, 20\)/)
  assert.match(friendsApi, /client\.get<unknown>\(`\/api\/friends\/activity\?page=\$\{page\}&limit=\$\{limit\}`/)
  assert.match(feedPage, /<PlazaMasonryFeed/)
  assert.doesNotMatch(feedPage, /好友动态暂不可用，当前没有可复用的好友帖子数据源/)
})

test('plaza tab indicator follows the same continuous shared page progress as the native pager', () => {
  const header = read('src/components/PlazaPrimaryHeader.tsx')
  const screen = read('app/(tabs)/index.tsx')
  assert.match(header, /progress = Math\.max\(0, Math\.min\(primaryModes\.length - 1, pagerProgress\.value\)\)/)
  assert.match(header, /translateX: tabWidth \* progress/)
  assert.match(header, /interpolateColor\(distance, \[0, 1\], \[activeColor, inactiveColor\]\)/)
  assert.match(header, /pagerProgress\.value - index/)
  assert.match(screen, /pagerProgress=\{pagerProgress\}/)
  assert.match(screen, /setPrimaryMode\(plazaPrimaryModeAtIndex\(index\)\)/)
})
