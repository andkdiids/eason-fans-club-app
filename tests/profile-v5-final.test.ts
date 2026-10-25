import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import type { ApiClient } from '../src/api/client'
import { ProfileApi } from '../src/api/profile'
import {
  profileCollectionSections,
  profileGridRows,
  profileTabs,
  profileTileFromPost,
  profileWallColumnCount,
  PROFILE_COLLECTION_REGISTRY,
  PROFILE_POST_SECTIONS,
} from '../src/lib/profile-view-model'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const profile = source('src/components/FullProfileView.tsx')
const profileV7 = source('src/components/FullProfileV7View.tsx')
const draftScreen = source('app/drafts.tsx')
const createPost = source('app/create-post.tsx')
const phase4Api = source('src/api/phase4.ts')
const prescriptionApi = source('src/api/prescription.ts')
const badgeApi = source('src/api/badges.ts')

test('final Profile IA has only Posts and Collection Museum at top level', () => {
  assert.deepEqual(profileTabs(true), ['works', 'collections'])
  assert.deepEqual(profileTabs(false), ['works', 'collections'])
  assert.deepEqual(PROFILE_POST_SECTIONS.map((item) => item.label), ['合集', '收藏', '浏览历史'])
  assert.match(profile, /works: '作品',[\s\S]*collections: '收藏馆'/)
  assert.match(profileV7, /setPostSection\('published'\)/)
  assert.doesNotMatch(profileV7, /label: '发布'/)
  assert.match(profileV7, /if \(!isSelf\) return/)
})

test('post archive is a virtualized regular 3-column phone grid with bounded wide-screen expansion', () => {
  assert.equal(profileWallColumnCount(390), 3)
  assert.equal(profileWallColumnCount(599), 3)
  assert.equal(profileWallColumnCount(600), 4)
  assert.deepEqual(profileGridRows(['a', 'b', 'c', 'd', 'e'], 3), [['a', 'b', 'c'], ['d', 'e']])
  assert.match(profile, /<FlatList[\s\S]*?data=\{sections\}/)
  assert.match(profile, /profileGridRows\(current\.tiles, columns\)/)
  assert.match(profile, /gap: 4/)
  assert.match(profile, /borderRadius: 5/)
  assert.doesNotMatch(profile, /masonry|Masonry|two.?column/i)
  const tile = profile.slice(profile.indexOf('function ProfileWallTileView'), profile.indexOf('function ProfilePostGridRow'))
  assert.match(tile, /Animated\.Image/)
  assert.doesNotMatch(tile, /nickname|caption|likeCount|commentCount|timestamp|title|footer|PostCard/)
})

test('text-only tiles require the server-generated media card instead of rendering raw post copy', () => {
  assert.equal(profileTileFromPost('text', { title: '不应渲染', content: '正文不应渲染' }), null)
  assert.equal(profileTileFromPost('card', { media: [{ type: 'IMAGE', url: '/generated-card.webp' }] })?.uri, '/generated-card.webp')
  assert.match(profile, /resizeMethod="resize"/)
  assert.match(profile, /profileWallRowAspectRatio\(row\)/)
})

test('published posts and favorites use the real Bearer profile module API with server-authorized public favorites', async () => {
  const calls: { path: string; authenticated: boolean }[] = []
  const client = {
    get: async (path: string, options?: { authenticated?: boolean }) => {
      calls.push({ path, authenticated: options?.authenticated === true })
      return { items: [], pagination: { page: 1, hasMore: false } }
    },
  } as unknown as ApiClient
  const api = new ProfileApi(client)
  await api.module(12, 'posts', 2)
  await api.module(12, 'favorites', 1)
  assert.deepEqual(calls, [
    { path: '/api/users/00012/public-modules?module=posts&page=2', authenticated: true },
    { path: '/api/users/00012/public-modules?module=favorites&page=1', authenticated: true },
  ])
  assert.match(profileV7, /if \(!isSelf && \['drafts', 'history', 'prescriptions'\]\.includes\(id\)\) return/)
  assert.match(profile, /const module = id === 'favorites' \? 'favorites' : 'posts'/)
  assert.match(profileV7, /profileApi\.publicPostCollections\(uid\)/)
  assert.match(profileV7, /profileApi\.module\(uid, 'favorites'\)/)
})

test('cloud draft reuses the existing single-draft contract and editor; no second draft store is added', () => {
  assert.match(phase4Api, /draft: \(\) => apiClient\.get<DraftResponse>\('\/api\/posts\/draft', \{ authenticated: true \}\)/)
  assert.match(phase4Api, /saveDraft:[\s\S]*authenticated: true/)
  assert.match(phase4Api, /deleteDraft:[\s\S]*authenticated: true/)
  assert.match(draftScreen, /const \[draft, setDraft\] = useState<CloudDraft \| null>/)
  assert.match(draftScreen, /router\.push\('\/create-post'\)/)
  assert.match(createPost, /const \[boardResponse, draftResponse\] = await Promise\.all\(\[phase4Api\.boards\(\), phase4Api\.draft\(\)\]\)/)
  assert.match(profile, /const response = await phase4Api\.draft\(\)/)
  assert.match(profile, /router\.push\('\/create-post'\)/)
  assert.deepEqual(PROFILE_POST_SECTIONS.map((section) => section.label), ['合集', '收藏', '浏览历史'])
  assert.match(profileV7, /ProfileDraftGridTile/)
  assert.match(profileV7, /accessibilityLabel="草稿，继续编辑"/)
})

test('browsing history uses the owner-private real paginated API, not local fabricated records', () => {
  assert.match(profileV7, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\}/)
  assert.match(source('src/api/profile.ts'), /\/api\/profile\/view-history/)
  assert.match(source('app/profile-history.tsx'), /profileApi\.viewHistory\(/)
  assert.doesNotMatch(profileV7, /AsyncStorage|SecureStore/)
})

test('Collection Museum contains only real badge and prescription object types, never saved posts', () => {
  assert.deepEqual(PROFILE_COLLECTION_REGISTRY.map((item) => item.id), ['badges', 'prescriptions'])
  assert.deepEqual(profileCollectionSections(true).map((item) => item.id), ['badges', 'prescriptions'])
  assert.deepEqual(profileCollectionSections(false, false), [])
  assert.deepEqual(profileCollectionSections(false, true).map((item) => item.id), ['badges'])
  assert.match(profile, /accessibilityLabel="收藏馆藏品分类"/)
  assert.match(profile, /<CollectionMuseum sections=\{visibleMuseumSections\}/)
  assert.doesNotMatch(profile.slice(profile.indexOf('export function FullProfileView')), /收藏帖子.*ProfileCollection|id: 'favorites', label: '收藏帖子'/)
})

test('badge visibility stays server-authoritative and prescriptions use the existing private history API', () => {
  assert.match(badgeApi, /\/api\/users\/me\/badges/)
  assert.match(badgeApi, /\/api\/users\/\$\{encodeURIComponent\(formatPublicUid\(uid\)\)\}\/badges/)
  assert.match(badgeApi, /authenticated: true/)
  assert.match(profile, /profileBadgesFromCollection\(collection\.items \|\| \[\], isSelf\)/)
  assert.match(prescriptionApi, /\/api\/entertainment\/daily-draw\/history/)
  assert.match(prescriptionApi, /authenticated: true/)
  assert.match(profile, /prescriptionApi\.history\(page, \{ limit: preview \? 3 : 20 \}\)/)
  assert.match(profile, /response\.pagination\.hasNext/)
  assert.match(profile, /prescriptions: \{ \.\.\.emptyTab\(\), status: 'loaded', prescriptions: unique/)
  assert.match(profile, /prescriptionTile/)
})

test('only authorized public badges can appear in another user museum; private datasets are never loaded for them', () => {
  assert.match(profileV7, /profileCollectionSections\(isSelf, true\)/)
  assert.match(profileV7, /if \(!isSelf && \['drafts', 'history', 'prescriptions'\]\.includes\(id\)\) return/)
  assert.match(profileV7, /if \(isSelf\) return\s*const requestId = \+\+publicLibrariesRequestRef\.current/)
  assert.match(profileV7, /ProfilePublicLibraries/)
})
