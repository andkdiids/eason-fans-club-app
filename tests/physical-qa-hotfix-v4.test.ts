import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { formatPostLikeCount } from '../src/lib/post-like-format'
import { GENERATED_TEXT_CARD_HEIGHT, GENERATED_TEXT_CARD_WIDTH, PLAZA_NORMAL_MEDIA_ASPECT_RATIO, isGeneratedTextCardMedia, plazaPostImageAspectRatio, plazaTextContentAreaHeight } from '../src/lib/plaza-card-layout'
import { postLikeErrorMessage } from '../src/lib/post-like-error'
import { normalizeSearchHistory } from '../src/lib/search-history-core'
import { ApiError } from '../src/api/client'

const read = (path: string) => readFileSync(path, 'utf8')

test('text-only Plaza media area equals the normal fallback single-image area at mobile column widths', () => {
  for (const width of [142, 168, 184, 220]) {
    assert.equal(plazaTextContentAreaHeight(width), width / PLAZA_NORMAL_MEDIA_ASPECT_RATIO)
  }
})

test('mixed image, text, long-title and refresh ordering preserve stable Masonry card identity', () => {
  const feed = read('src/components/PlazaMasonryFeed.tsx')
  const card = read('src/components/PlazaMasonryCard.tsx')
  const masonry = read('src/lib/masonry.ts')
  const layout = read('src/lib/plaza-card-layout.ts')
  assert.match(feed, /data=\{bands\}/)
  assert.match(feed, /getHeight:|measuredHeights\[postLayoutKey\(post\)\]/)
  assert.match(feed, /post\.id/)
  assert.match(feed, /postLayoutKey\(post\)/)
  assert.match(masonry, /columnY\[column\] = top \+ itemHeight \+ gap/)
  assert.match(masonry, /key: `\$\{index\}:/)
  assert.match(card, /numberOfLines=\{2\} ellipsizeMode="tail"/)
  assert.match(card, /numberOfLines=\{4\} ellipsizeMode="tail"/)
  assert.doesNotMatch(card, /numberOfLines=\{5\}/)
  assert.match(card, /aspectRatio: ratio/)

  const sample = {
    id: 'portrait', title: 'long title', content: '', createdAt: '', likeCount: 1, replyCount: 0, viewCount: 0,
    topics: [], board: { name: '公告', slug: 'notice' }, author: { id: 'author', nickname: '院友' },
    cover: { url: '/portrait.jpg', width: 900, height: 1600 },
  }
  assert.equal(plazaPostImageAspectRatio(sample), 900 / 1600)
  assert.equal(plazaPostImageAspectRatio({ ...sample, cover: { url: '/unknown.jpg' } }), PLAZA_NORMAL_MEDIA_ASPECT_RATIO)
  assert.match(layout, /plazaTextContentAreaHeight/)
})

test('Plaza post content, footer, and shared like control form one compact surface container', () => {
  const card = read('src/components/PlazaMasonryCard.tsx')
  const like = read('src/components/PostLikeButton.tsx')
  assert.match(card, /styles\.card[\s\S]*backgroundColor: theme\.colors\.surface[\s\S]*overflow: 'hidden'/)
  assert.match(card, /card: \{ width: '100%', minWidth: 0, overflow: 'hidden' \}/)
  assert.match(card, /textContentArea[\s\S]*height: textAreaHeight/)
  assert.match(card, /footer: \{ width: '100%',[^\n]*paddingTop: 4/)
  assert.doesNotMatch(card, /justifyContent: 'space-between'|flex:\s*1\s*,\s*minWidth: 0\s*\}[\s\S]*footer/i)
  assert.match(card, /author: \{ flex: 1, minWidth: 0/)
  assert.match(card, /likeArea: \{ flexShrink: 0/)
  assert.match(card, /<PostLikeButton liked=/)
  assert.match(like, /includeFontPadding: false/)
  assert.match(like, /textAlignVertical: 'center'/)
  assert.match(like, /minWidth: 40, minHeight: 40/)
  assert.match(like, /gap: 4/)
})

test('Plaza and Detail posts use one outline/filled heart control, not emoji hearts', () => {
  const card = read('src/components/PlazaMasonryCard.tsx')
  const detail = read('app/post/[postId].tsx')
  const like = read('src/components/PostLikeButton.tsx')
  assert.match(card, /<PostLikeButton/)
  assert.match(detail, /<PostLikeButton/)
  assert.match(like, /Svg width=\{size\} height=\{size\} viewBox="0 0 24 24"/)
  assert.match(like, /fill=\{liked \? iconColor : 'none'\}/)
  assert.match(like, /strokeWidth=\{liked \? 0\.5 : 1\.8\}/)
  assert.doesNotMatch(detail, /❤️|💗|♥\s*\{post\.likeCount\}/)
  assert.deepEqual([0, 1, 9, 10, 99, 999, 1000].map(formatPostLikeCount), ['0', '1', '9', '10', '99', '999', '1k+'])
})

test('search uses local deduplicated history and real topic data, debounced server search, and three result modes', () => {
  const screen = read('app/search.tsx')
  assert.deepEqual(normalizeSearchHistory([' Foo ', 'foo', 'Bar', '', 'BA R']), ['Foo', 'Bar', 'BA R'])
  assert.match(screen, /readSearchHistory\(\)/)
  assert.match(screen, /saveSearchHistory\(next\)/)
  assert.match(screen, /clearSearchHistory\(\)/)
  assert.match(screen, /topicsApi\.list\(\)/)
  assert.match(screen, /setTimeout\(\(\) => setKeyword\(next\), 360\)/)
  assert.match(screen, /\['topics', '话题'\]/)
  assert.match(screen, /phase4Api\.search\(keyword, 1\)/)
  assert.match(screen, /profileRouteForUid\(item\.uid\)/)
  assert.match(screen, /pathname: '\/topic\/\[topicId\]'/)
  assert.doesNotMatch(screen, /猜测的搜索词|硬编码热搜/)
})

test('bottom bar measures each equal cell and separates the system safe-area spacer', () => {
  const bar = read('src/components/AppTabBar.tsx')
  assert.match(bar, /onLayout=\{\(event\) => onTabLayout\(tab\.route, 'cell', event, cellRef\.current\)\}/)
  assert.match(bar, /const cellCenter = cell\.x \+ cell\.width \/ 2/)
  assert.match(bar, /target\?\.measureInWindow/)
  assert.match(bar, /deltaIconVisualDp/)
  assert.match(bar, /indicatorX\.value - indicatorWidth\.value \/ 2/)
  assert.match(bar, /contentArea:[^\n]*flexDirection: 'row'/)
  assert.match(bar, /tabButton: \{ flex: 1, minWidth: 0, alignItems: 'center'/)
  assert.match(bar, /testID="bottom-tab-safe-area"/)
  assert.match(bar, /centerContainer: \{ flex: 1, width: '100%', alignItems: 'center'/)
  assert.match(bar, /width: 28, height: 28/)
  assert.match(bar, /Platform\.OS === 'android'[\s\S]*<TabGlyph/)
})

test('Ecenter entries are frameless and retain the existing three-column route grid', () => {
  const sheet = read('src/components/EcenterSheet.tsx')
  assert.match(sheet, /entry: \{ flex: 1, minWidth: 0, paddingVertical: 1 \}/)
  assert.match(sheet, /entryPress: \{ height: 78/)
  assert.match(sheet, /entryIcon: \{ width: 36, height: 36/)
  assert.doesNotMatch(sheet, /entry: \{[^}]*borderWidth|entry: \{[^}]*backgroundColor|entryIcon: \{[^}]*backgroundColor/)
  assert.match(sheet, /visibleFeatures\.length; index \+= 3/)
  assert.match(sheet, /getEcenterRoute\(feature\)/)
})

test('unlike 401 keeps QA diagnostics out of normal user-facing error copy', () => {
  const apiError = new ApiError(401, 'AUTH_REQUIRED', '请先登录')
  const message = postLikeErrorMessage(apiError, true, true)
  assert.equal(message, '操作失败，请稍后重试。')
  assert.doesNotMatch(message, /^请先登录/)
  assert.doesNotMatch(message, /HTTP 401|登录会话|接口返回/)
  assert.equal(postLikeErrorMessage(apiError, false, false), '登录状态已失效，请重新登录后再试。')
  assert.match(postLikeErrorMessage(new ApiError(403, 'FORBIDDEN', '没有权限'), true, true), /没有权限/)
})

test('generated text-card identity uses the same fixed export dimensions or its preserved upload filename marker', () => {
  assert.equal(GENERATED_TEXT_CARD_WIDTH, 1080)
  assert.equal(GENERATED_TEXT_CARD_HEIGHT, 1317)
  assert.equal(isGeneratedTextCardMedia({ width: 1080, height: 1317 }), true)
  assert.equal(isGeneratedTextCardMedia({ url: '/uploads/ecfc-text-card-v1-1080x1317.png' }), false)
  assert.equal(isGeneratedTextCardMedia({ url: '/uploads/photo.png', width: 1080, height: 1316 }), false)
})
