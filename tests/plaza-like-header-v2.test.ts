import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { getFriendsActivity } from '../src/api/phase4'
import { advancePlazaSecondaryScrollState, type PlazaSecondaryScrollState } from '../src/lib/plaza-secondary-visibility'
import { PostLikeMutationGuard, publishPostLikeSnapshot, subscribePostLikeSnapshots, togglePostLikeSnapshot } from '../src/lib/post-like-state'

const read = (...parts: string[]) => readFileSync(parts.join('/'), 'utf8')

test('like snapshot toggles immediately with bounded counts and guard serializes a post mutation', () => {
  assert.deepEqual(togglePostLikeSnapshot({ likedByMe: false, likeCount: 4 }), { likedByMe: true, likeCount: 5 })
  assert.deepEqual(togglePostLikeSnapshot({ likedByMe: true, likeCount: 0 }), { likedByMe: false, likeCount: 0 })
  const guard = new PostLikeMutationGuard()
  assert.equal(guard.begin('p1'), true)
  assert.equal(guard.begin('p1'), false)
  guard.end('p1')
  assert.equal(guard.begin('p1'), true)
})

test('plaza and detail observe the same confirmed or rolled-back post like snapshot', () => {
  const events: { postId: string; likedByMe: boolean; likeCount: number }[] = []
  const unsubscribe = subscribePostLikeSnapshots((postId, snapshot) => events.push({ postId, ...snapshot }))
  publishPostLikeSnapshot('p2', { likedByMe: true, likeCount: 8 })
  publishPostLikeSnapshot('p2', { likedByMe: false, likeCount: 7 })
  unsubscribe()
  assert.deepEqual(events, [
    { postId: 'p2', likedByMe: true, likeCount: 8 },
    { postId: 'p2', likedByMe: false, likeCount: 7 },
  ])
})

test('masonry like is an independent accessible press target and footer keeps author and like areas stable', () => {
  const card = read('src', 'components', 'PlazaMasonryCard.tsx')
  const shared = read('src', 'components', 'PostLikeButton.tsx')
  assert.match(shared, /event\.stopPropagation\(\)[\s\S]*onPress\(\)/)
  assert.match(shared, /accessibilityLabel=\{accessibilityLabel \|\| \(liked \? `取消点赞/)
  assert.match(shared, /testID="post-like-icon-slot"[\s\S]*testID="post-like-count"/)
  assert.match(shared, /defaultLineHeight = size \+ 2/)
  assert.match(shared, /flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4/)
  assert.match(card, /footer: \{ width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center'/)
  assert.match(card, /author: \{ flex: 1, minWidth: 0/)
  assert.match(card, /likeArea: \{ flexShrink: 0/)
  assert.match(card, /numberOfLines=\{1\} ellipsizeMode="tail" style=\{\[styles\.authorName/)
  assert.match(card, /<PostLikeButton liked=\{Boolean\(post\.likedByMe\)\}/)
})

test('plaza uses existing post like endpoints, optimistic publish/rollback, and a per-post pending guard', () => {
  const plaza = read('app', '(tabs)', 'index.tsx')
  const api = read('src', 'api', 'replies.ts')
  assert.match(plaza, /likeMutationGuard\.current\.begin\(post\.id\)/)
  assert.match(plaza, /togglePostLikeSnapshot\(before\)/)
  assert.match(plaza, /optimistic\.likedByMe \? await repliesApi\.likePost\(post\.id\) : await repliesApi\.unlikePost\(post\.id\)/)
  assert.match(plaza, /publishPostLikeSnapshot\(post\.id, before\)/)
  assert.match(plaza, /likePendingIds=\{likePendingIds\}/)
  assert.match(api, /unlikePost: \(postId: string\) => apiClient\.request<LikeResponse>\([\s\S]*method: 'DELETE', authenticated: true/)
})

test('post detail syncs like snapshots and business like errors do not directly sign the user out', () => {
  const detail = read('app', 'post', '[postId].tsx')
  const toggle = detail.slice(detail.indexOf('const togglePostLike'), detail.indexOf('const toggleReplyLike'))
  const replyToggle = detail.slice(detail.indexOf('const toggleReplyLike'), detail.indexOf('const submitReply'))
  assert.match(toggle, /postLikeGuard\.current\.begin/)
  assert.match(toggle, /publishPostLikeSnapshot\(post\.id, optimistic\)/)
  assert.match(toggle, /publishPostLikeSnapshot\(post\.id, before\)/)
  assert.doesNotMatch(toggle, /handleAuthError|signOut/)
  assert.doesNotMatch(replyToggle, /handleAuthError|signOut/)
  assert.match(detail, /subscribePostLikeSnapshots/)
  const session = read('src', 'api', 'session.ts')
  assert.match(session, /statusOf\(error\) === 401[\s\S]*onSessionExpired/)
})

test('plaza header exposes only Menu, Friends, Recommend, Latest and Search; friend mode has no fabricated endpoint', () => {
  const header = read('src', 'components', 'PlazaPrimaryHeader.tsx')
  const plaza = read('app', '(tabs)', 'index.tsx')
  const page = read('src', 'components', 'PlazaPrimaryFeedPage.tsx')
  assert.match(header, /primaryModes:[\s\S]*'friends'[\s\S]*'recommend'[\s\S]*'latest'/)
  assert.match(header, /打开侧边栏/)
  assert.match(header, /搜索帖子/)
  assert.match(header, /plaza-empty-drawer-shell/)
  assert.doesNotMatch(header, /个人资料|设置|退出登录|勋章|活动/)
  assert.doesNotMatch(plaza, /title="广场"|calendar\.badge\.plus|gamecontroller|square\.and\.pencil/)
  assert.match(plaza, /primaryModes\.map\(\(mode\) => <View key=\{mode\}/)
  assert.match(plaza, /mode=\{mode\}/)
  assert.match(page, /if \(mode === 'friends'\)/)
  assert.match(page, /import \{ getFriendsActivity \} from '@\/src\/api\/phase4'/)
  assert.match(page, /getFriendsActivity\(page, 20\)/)
  assert.match(page, /好友动态暂时无法加载/)
  assert.doesNotMatch(page, /router\.replace\([^\n]*login|signOut\(/)
})

test('friends feed helper sends the requested page through authenticated API client', async () => {
  const calls: { url: string; options: unknown }[] = []
  const client = { get: async (url: string, options: unknown) => { calls.push({ url, options }); return { activities: [] } } } as unknown as NonNullable<Parameters<typeof getFriendsActivity>[2]>
  await getFriendsActivity(3, 20, client)
  assert.deepEqual(calls, [{ url: '/api/friends/activity?page=3&limit=20', options: { authenticated: true } }])
})

test('secondary plaza navigation stays in the sole feed and visibility follows top-zone scroll position', () => {
  const feed = read('src', 'components', 'PlazaMasonryFeed.tsx')
  const plaza = read('app', '(tabs)', 'index.tsx')
  const page = read('src', 'components', 'PlazaPrimaryFeedPage.tsx')
  assert.match(feed, /useAnimatedScrollHandler/)
  assert.match(feed, /advancePlazaSecondaryScrollState\(previous, y, 0\)/)
  assert.match(feed, /runOnJS\(setSecondaryCollapsed\)/)
  assert.match(feed, /useState<number \| null>\(null\)/)
  assert.match(feed, /const secondaryProgress = useSharedValue\(1\)/)
  assert.match(feed, /height: secondaryHeaderHeight === null \? undefined : secondaryHeaderHeight \* secondaryProgress\.value/)
  assert.doesNotMatch(feed, /plaza-secondary-header-spacer|secondaryHeaderOverlay/)
  assert.ok(feed.indexOf('testID="plaza-secondary-header-collapse"') < feed.indexOf('<AnimatedFlatList'))
  assert.match(feed, /onLayout=\{onHeaderLayout\}/)
  assert.doesNotMatch(feed, /stickyHeaderIndices/)
  assert.doesNotMatch(feed, /height: listHeaderHeight \* \(1 - collapse\.value\)/)
  assert.match(feed, /testID="plaza-secondary-header-collapse"/)
  assert.equal((feed.match(/createAnimatedComponent\(FlatList</g) || []).length, 1)
  assert.equal((feed.match(/<RefreshControl\b/g) || []).length, 1)
  assert.match(plaza, /testID="plaza-primary-pager"/)
  assert.match(page, /testID=\{`plaza-board-tabs-\$\{mode\}`\}/)
  assert.match(page, /<CategoryTabs[\s\S]*onSelect=\{selectBoard\}/)
  assert.match(page, /mode !== 'friends' && event\.type === 'updated'/)
  assert.match(page, /if \(mode === 'friends'\) \{\s*return <FlatList/)
  assert.match(page, /return <PlazaMasonryFeed[\s\S]*listHeaderComponent=\{listHeader\}/)
  assert.match(plaza, /primaryModes\.map\(\(mode\) => <View key=\{mode\}/)
  assert.match(plaza, /mode=\{mode\}/)
})

test('secondary header starts expanded, stays collapsed on mid-feed upward scroll, and expands only near top', () => {
  const advance = (state: PlazaSecondaryScrollState, y: number, delta: number) => advancePlazaSecondaryScrollState(state, y, delta)
  let state: PlazaSecondaryScrollState = { direction: 0, distance: 0, collapsed: false }
  state = advance(state, 0, 0)
  assert.equal(state.collapsed, false)
  state = advance(state, 30, 10)
  assert.equal(state.collapsed, true)
  state = advance(state, 70, 40)
  assert.equal(state.collapsed, true)
  state = advance(state, 62, -8)
  assert.equal(state.collapsed, true)
  state = advance(state, 17, -45)
  assert.equal(state.collapsed, true)
  state = advance(state, 16, -1)
  assert.deepEqual(state, { direction: 0, distance: 0, collapsed: false })
})
