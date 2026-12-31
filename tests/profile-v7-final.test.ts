import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import type { ApiClient } from '../src/api/client'
import { ProfileApi } from '../src/api/profile'
import {
  PROFILE_COLLECTION_REGISTRY,
  PROFILE_POST_SECTIONS,
  PROFILE_WORK_TYPES,
  profileTabs,
  profileWallColumnCount,
} from '../src/lib/profile-view-model'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const profile = read('src/components/FullProfileV7View.tsx')
const shared = read('src/components/FullProfileView.tsx')
const historySource = read('app/profile-history.tsx')
const apiSource = read('src/api/profile.ts')
const postDetail = read('app/post/[postId].tsx')
const collectionActions = read('src/components/PostCollectionActions.tsx')
const ownRoute = read('app/(tabs)/profile.tsx')
const otherRoute = read('app/user/[uid].tsx')
const privacyScreen = read('app/profile-privacy.tsx')
const settingsScreen = read('app/profile-settings.tsx')

test('final V7 top-level and works IA uses Works/Collection Museum with private owner actions', () => {
  assert.deepEqual(profileTabs(true), ['works', 'collections'])
  assert.deepEqual(profileTabs(false), ['works', 'collections'])
  assert.deepEqual(PROFILE_POST_SECTIONS.map((item) => item.label), ['合集', '收藏', '浏览历史'])
  assert.match(shared, /works: '作品',\s*collections: '收藏馆'/)
  assert.deepEqual(PROFILE_WORK_TYPES.map((item) => item.label), ['帖子', '沙龙', '贝多芬与我'])
  assert.match(profile, /useState<ProfileWorkTypeId>\('posts'\)/)
  assert.match(profile, /if \(workType === 'posts' && isSelf\) rows\.push\(\{ key: 'secondary' \}\)/)
  assert.doesNotMatch(profile, /ProfileActivityMenu|PROFILE_ACTIVITY_SECTIONS|点赞.{0,20}评论/)
  assert.doesNotMatch(profile, /label: '发布'/)
  assert.match(ownRoute, /FullProfileV7View/)
  assert.match(otherRoute, /FullProfileV7View/)
})

test('top pager is interactive, tap and drag share one index, and the indicator tracks scroll progress', () => {
  assert.match(profile, /<Animated\.ScrollView[\s\S]*?horizontal[\s\S]*?pagingEnabled/)
  assert.match(profile, /onScroll=\{Animated\.event\(/)
  assert.match(profile, /contentOffset: \{ x: pagerX \}/)
  assert.match(profile, /useNativeDriver: true/)
  assert.match(profile, /onMomentumScrollEnd=\{onPagerSettled\}/)
  assert.match(profile, /currentPageRef\.current = index/)
  assert.match(profile, /progress=\{pagerX\} pageWidth=\{pagerWidth\}/)
  assert.match(profile, /testID="profile-posts-page"/)
  assert.match(profile, /testID="profile-museum-page"/)
  assert.match(profile, /nestedScrollEnabled/)
  assert.match(shared, /progress\?\.interpolate\(/)
})

test('published, own collections, saved posts, and activity all keep the compact archive grid', () => {
  assert.equal(profileWallColumnCount(390), 3)
  assert.equal(profileWallColumnCount(599), 3)
  assert.equal(profileWallColumnCount(600), 4)
  assert.match(profile, /profileGridRows\(current\.tiles, columns\)/)
  assert.match(profile, /<ProfilePostGridRow/)
  assert.match(profile, /onRemove=\{item\.removableGroupId \? removePostFromSelectedCollection : undefined\}/)
  assert.match(shared, /accessibilityLabel="帖子档案墙"/)
  assert.match(shared, /onLongPress=\{onRemove/)
  assert.match(profile, /const module = id === 'favorites' \? 'favorites' : id === 'salon' \? 'salon' : 'posts'/)
})

test('saved posts stay separate from owner-created post groups', () => {
  assert.doesNotMatch(profile, /ProfileCollectionKindMenu|collection-kind-menu/)
  assert.match(profile, /if \(postSection === 'groups'\) \{[\s\S]*?rows\.push\(\{ key: 'group-list' \}\)/)
  assert.match(profile, /if \(postSection === 'favorites'\) \{\s*\/\/ 收藏 is content-only/)
  assert.match(profile, /const module = id === 'favorites' \? 'favorites' : id === 'salon' \? 'salon' : 'posts'/)
  assert.doesNotMatch(shared, /我的收藏合集|ProfileCollectionKindMenu|ProfilePostCollectionVisibility/)
  assert.match(profile, /groupLists\.OWN_POSTS/)
  assert.match(profile, /loadGroups\('OWN_POSTS'\)/)
  assert.doesNotMatch(profile, /groupLists\.FAVORITES|loadGroups\('FAVORITES'\)/)
  assert.deepEqual(PROFILE_COLLECTION_REGISTRY.map((item) => item.id), ['badges', 'prescriptions'])
  assert.doesNotMatch(PROFILE_COLLECTION_REGISTRY.map((item) => item.id).join(','), /favorites|groups|drafts|history/)
})

test('profile privacy uses the current server keys and does not become a post-group field', () => {
  assert.match(profile, /openProfileSettings[\s\S]*router\.push\('\/profile-settings'\)/)
  assert.match(settingsScreen, /隐私设置/)
  assert.match(settingsScreen, /router\.push\('\/profile-privacy'\)/)
  assert.match(privacyScreen, /profileApi\.privacy\(\)/)
  assert.match(privacyScreen, /profileApi\.updatePrivacy\(updates\)/)
  assert.match(privacyScreen, /profilePostWindow|profileCheckInMessageWindow/)
  assert.match(apiSource, /NativeProfilePrivacySettings/)
  assert.doesNotMatch(shared, /ProfilePostCollectionVisibility|visibility:.*ProfilePostCollection/)
})

test('Profile Hero bio is inside the background Hero after metrics and absent when empty', () => {
  const hero = shared.slice(shared.indexOf('export function ProfileHero'), shared.indexOf('export function ProfileRelationActions'))
  assert.match(hero, /profile\.bio\?\.trim\(\)/)
  assert.ok(hero.indexOf('profile-hero-metrics') < hero.indexOf('profile-hero-bio'))
  assert.match(hero, /numberOfLines=\{3\} ellipsizeMode="tail"/)
  assert.match(hero, /heroIdentityBlock/)
  assert.doesNotMatch(shared, /key: 'bio'|item\.key === 'bio'/)
})

test('Profile top actions expose Scanner on both profiles; owner menu has Edit then Settings', () => {
  const hero = shared.slice(shared.indexOf('export function ProfileHero'), shared.indexOf('export function ProfileRelationActions'))
  const popover = shared.slice(shared.indexOf('export function ProfilePopover'), shared.indexOf('function ProfilePopoverAction'))
  assert.match(hero, /testID="profile-scan-button"/)
  assert.match(hero, /width=\{24\} height=\{24\}/)
  assert.match(profile, /onScan=\{openScanActions\}/)
  assert.match(profile, /我的二维码/)
  assert.match(profile, /router\.push\('\/scanner'\)/)
  assert.ok(popover.indexOf('label="编辑资料"') < popover.indexOf('label="设置"'))
  assert.ok(popover.indexOf('label="设置"') < popover.indexOf('label="分享主页"'))
  assert.match(profile, /onEditProfile=\{isSelf \?/)
  assert.match(profile, /onSettings=\{isSelf \?/)
})

test.skip('drafts are conditional first grid tiles and browsing history opens above the mounted Profile', () => {
  assert.match(profile, /phase4Api\.draft\(\)/)
  assert.match(profile, /router\.push\('\/create-post'\)/)
  assert.match(profile, /content\.drafts\.status === 'loaded' \? content\.drafts\.draft : null/)
  assert.match(profile, /ProfileDraftGridTile/)
  assert.match(profile, /草稿/)
  assert.match(profile, /onHistory=\{openHistory\}/)
  assert.match(profile, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\}/)
  assert.doesNotMatch(profile, /<Modal[\s\S]*ProfileHistoryContent/)
  assert.match(apiSource, /\/api\/profile\/view-history/)
  assert.match(shared, /measureInWindow\(\(x, y, width, height\)/)
  assert.match(historySource, /translateY: startOffsetY \* \(1 - progress\.value\)/)
  assert.doesNotMatch(historySource, /profile-history-radial-surface/)
  assert.match(historySource, /全部[\s\S]*?帖子[\s\S]*?沙龙[\s\S]*?阿士匹灵[\s\S]*?贝多芬与我/)
  assert.doesNotMatch(historySource, /点赞|评论/)
})

test('history query API is owner-authenticated, paginated, category-aware, and server-searchable', async () => {
  const calls: string[] = []
  const client = { get: async (path: string) => { calls.push(path); return { items: [], pagination: { page: 1, pageSize: 24, hasMore: false }, supportedTypes: ['POST'] } } } as unknown as ApiClient
  const api = new ProfileApi(client)
  await api.viewHistory({ entityType: 'POST', query: '现场', page: 2 })
  await api.viewHistory({ page: 1, includeUnavailable: true })
  assert.deepEqual(calls, ['/api/profile/view-history?entityType=POST&q=%E7%8E%B0%E5%9C%BA&page=2','/api/profile/view-history?page=1&includeUnavailable=1'])
})

test('collection management is persistent API-backed and add-to-collection only appears when eligible', async () => {
  const calls: string[] = []
  const client = {
    get: async (path: string, options?: { authenticated?: boolean }) => { calls.push(`GET ${path} auth=${options?.authenticated}`); return { groups: [] } },
    post: async (path: string, body?: unknown, options?: { authenticated?: boolean }) => { calls.push(`POST ${path} ${JSON.stringify(body)} auth=${options?.authenticated}`); return { group: { id: 'g1' }, ok: true } },
    patch: async (path: string, body?: unknown, options?: { authenticated?: boolean }) => { calls.push(`PATCH ${path} ${JSON.stringify(body)} auth=${options?.authenticated}`); return { ok: true } },
    delete: async (path: string, options?: { authenticated?: boolean }) => { calls.push(`DELETE ${path} auth=${options?.authenticated}`); return { ok: true } },
  } as unknown as ApiClient
  const api = new ProfileApi(client)
  await api.postCollections(7)
  await api.createPostCollection('想重看的')
  await api.addPostToCollection('g1', 'post-1')
  await api.removePostFromCollection('g1', 'post-1')
  assert.deepEqual(calls, [
    'GET /api/users/00007/post-groups auth=true',
    'POST /api/profile/post-groups {"name":"想重看的"} auth=true',
    'PATCH /api/posts/post-1/profile-group {"groupId":"g1"} auth=true',
    'PATCH /api/posts/post-1/profile-group {"groupId":null,"expectedGroupId":"g1"} auth=true',
  ])
  assert.match(postDetail, /post\.author\.id === user\?\.id/)
  assert.match(postDetail, /testID="post-detail-menu-trigger"/)
  assert.match(postDetail, /canAddToCollection \? <MenuAction label="加入合集"/)
  assert.doesNotMatch(postDetail, /accessibilityLabel="加入合集"/)
  assert.match(postDetail, /postsApi\.setFavorite\(post\.id, !Boolean\(post\.favoritedByMe\)\)/)
  assert.match(collectionActions, /createPostCollection\(trimmed\)/)
  assert.match(collectionActions, /addPostToCollection\(response\.group\.id, postId\)/)
  assert.match(apiSource, /authenticated: true/)
})

test('post Detail favorite state is server-authoritative and global unfavorite remains separate', () => {
  assert.match(postDetail, /postsApi\.setFavorite\(post\.id, !Boolean\(post\.favoritedByMe\)\)/)
  assert.match(postDetail, /favoritedByMe: result\.isFavorited, favoriteCount: result\.favoriteCount/)
  assert.match(apiSource, /\/api\/posts\/\$\{encodeURIComponent\(postId\)\}\/profile-group/)
  assert.doesNotMatch(apiSource, /\/api\/profile\/post-collections/)
})
