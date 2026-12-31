import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import type { ApiClient } from '../src/api/client'
import { ProfileApi } from '../src/api/profile'
import {
  classifyProfileLoadFailure,
  profileBadgesFromCollection,
  profileCollectionSections,
  profileGridRows,
  profileHeroHeight,
  profileRelationPresentation,
  profileRelationStateFromResponse,
  profileTabs,
  profileWallColumnCount,
  profileWallRowAspectRatio,
  PROFILE_COLLECTION_REGISTRY,
  PROFILE_POST_SECTIONS,
  profileTileFromModuleItem,
  profileTileFromPost,
  resolveProfileInternalId,
} from '../src/lib/profile-view-model'
import { APPEARANCE_PREFERENCE_KEY, isAppearancePreference, resolveDarkMode } from '../src/theme/appearance-preference'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const profileSource = source('src/components/FullProfileView.tsx')
const profileV7Source = source('src/components/FullProfileV7View.tsx')

test('self and other profiles expose only their permitted tab sets', () => {
  assert.deepEqual(profileTabs(true), ['works', 'collections'])
  assert.deepEqual(profileTabs(false), ['works', 'collections'])
  assert.deepEqual(PROFILE_POST_SECTIONS.map((item) => item.label), ['合集', '收藏', '浏览历史'])
  assert.match(profileV7Source, /setActiveTab\('works'\)/)
  assert.match(profileV7Source, /useState<ProfileWorkTypeId>\('posts'\)/)
  assert.match(profileV7Source, /<ProfilePostSecondaryMenu/)
  assert.doesNotMatch(profileV7Source, /label: '发布'/)
  assert.match(profileV7Source, /<Animated\.ScrollView[\s\S]*?pagingEnabled/)
  assert.match(profileV7Source, /onMomentumScrollEnd=\{onPagerSettled\}/)
  assert.match(profileV7Source, /progress=\{pagerX\} pageWidth=\{pagerWidth\}/)
})

test('relationship actions and private-message entry are controlled by server state', () => {
  assert.equal(profileRelationPresentation('SELF').primaryLabel, null)
  assert.equal(profileRelationPresentation('NONE').primaryLabel, '+ 关注')
  assert.equal(profileRelationPresentation('FOLLOWING').primaryLabel, '已关注')
  assert.equal(profileRelationPresentation('FOLLOWED_BY').primaryLabel, '回关')
  assert.equal(profileRelationPresentation('MUTUAL').primaryLabel, '互相关注')
  assert.equal(profileRelationPresentation('MUTUAL').canMessage, false)
  assert.equal(profileRelationPresentation('BLOCKED').primaryLabel, null)
  assert.equal(profileRelationStateFromResponse({ relationship: { state: 'MUTUAL' } }), 'MUTUAL')
  assert.equal(profileRelationStateFromResponse({ relationship: { viewerFollowsTarget: true, targetFollowsViewer: false } }), 'FOLLOWING')
  assert.equal(profileRelationStateFromResponse({ relationship: { blocked: true, state: 'MUTUAL' } }), 'BLOCKED')
  assert.equal(profileRelationStateFromResponse({}), null)
  assert.doesNotMatch(profileSource, /原生私信暂未开放/)
  assert.match(profileSource, /canMessage && onMessage/)
  assert.match(profileV7Source, /directMessagesApi\.openForUid\(profile\.uid\)/)
  assert.match(profileV7Source, /canMessage=\{profile\.canMessage\}/)
})

test('follow API uses the profile internal ID, Bearer client, and authoritative endpoints', async () => {
  const calls: { method: string; path: string; authenticated: boolean }[] = []
  const client = {
    get: async (path: string, options?: { authenticated?: boolean }) => {
      calls.push({ method: 'GET', path, authenticated: options?.authenticated === true })
      return { relationship: { state: 'FOLLOWING' } }
    },
    post: async (path: string, _body?: unknown, options?: { authenticated?: boolean }) => {
      calls.push({ method: 'POST', path, authenticated: options?.authenticated === true })
      return { relationship: { state: 'MUTUAL' } }
    },
    delete: async (path: string, options?: { authenticated?: boolean }) => {
      calls.push({ method: 'DELETE', path, authenticated: options?.authenticated === true })
      return { relationship: { state: 'FOLLOWED_BY' } }
    },
  } as unknown as ApiClient
  const api = new ProfileApi(client)

  await api.relationship('internal-user-id')
  await api.follow('internal-user-id')
  await api.unfollow('internal-user-id')

  assert.deepEqual(calls, [
    { method: 'GET', path: '/api/users/internal-user-id/relationship', authenticated: true },
    { method: 'POST', path: '/api/users/internal-user-id/follow', authenticated: true },
    { method: 'DELETE', path: '/api/users/internal-user-id/follow', authenticated: true },
  ])
  assert.equal(calls.some((call) => call.path.includes('00008')), false)
})

test('followers and following API paginate with bounded page size', async () => {
  const paths: string[] = []
  const client = { get: async (path: string) => { paths.push(path); return { users: [], page: 2, pageSize: 20, total: 30, hasMore: true } } } as unknown as ApiClient
  const api = new ProfileApi(client)
  await api.followers('user/8', 2, 20)
  await api.following('user/8', 3, 1)
  assert.equal(paths[0], '/api/users/user%2F8/followers?page=2&pageSize=20')
  assert.equal(paths[1], '/api/users/user%2F8/following?page=3&pageSize=1')
})

test('follow mutation always reloads the authoritative relationship and blocks duplicate submits', () => {
  assert.match(profileSource, /relationMutationLock\.current/)
  assert.match(profileSource, /await profileApi\.follow\(profile\.id\)[\s\S]*await loadSocial\(profile, true\)/)
  assert.match(profileSource, /await profileApi\.unfollow\(profile\.id\)[\s\S]*await loadSocial\(profile, true\)/)
  assert.match(profileSource, /Promise\.allSettled\(/)
})

test('background, identity, optional bio, and private background-like follow the supported API scope', () => {
  assert.match(profileSource, /source=\{\{ uri: backgroundUri \}\}/)
  assert.match(profileSource, /<Avatar uid=\{profile\.uid\} uri=\{profile\.avatarUrl\} label=\{displayName\} size=\{58\}/)
  assert.match(profileSource, /UID \{formatPublicUid\(profile\.uid\)\}/)
  const hero = profileSource.slice(profileSource.indexOf('export function ProfileHero'), profileSource.indexOf('export function ProfileRelationActions'))
  assert.match(hero, /const bio = profile\.bio\?\.trim\(\) \|\| ''/)
  assert.match(hero, /\{bio \? <Text accessibilityLabel="个人简介" numberOfLines=\{3\} ellipsizeMode="tail"/)
  assert.match(hero, /profile-hero-metrics[\s\S]*?profile-hero-bio/)
  assert.doesNotMatch(profileSource, /key: 'bio'|item\.key === 'bio'/)
  assert.doesNotMatch(profileSource, /暂无简介|这位院友还没有简介|添加个人简介/)
  assert.doesNotMatch(profileSource, /background-like|profile-background-like|背景点赞|点赞背景/)
})

test('post tiles require real media including generated text-card media; raw text is never rendered into a tile', () => {
  assert.deepEqual(profileTileFromPost('image', { media: [{ type: 'IMAGE', url: '/image.jpg', width: 900, height: 1200 }] }), {
    postId: 'image', uri: '/image.jpg', isMultiImage: false, isVideo: false, aspectRatio: 0.75,
  })
  const multi = profileTileFromPost('multi', { media: [{ type: 'IMAGE', url: '/first.png' }, { type: 'IMAGE', url: '/second.png' }] })
  assert.equal(multi?.uri, '/first.png')
  assert.equal(multi?.isMultiImage, true)
  assert.equal(profileTileFromPost('video', { media: [{ type: 'VIDEO', thumbnail: '/cover.jpg' }] })?.isVideo, true)
  assert.equal(profileTileFromPost('generated', { media: [{ type: 'IMAGE', url: '/generated-card.png' }], content: 'ignored by image-first renderer' })?.uri, '/generated-card.png')
  assert.equal(profileTileFromPost('text', { title: '纯文字标题', content: '真实帖子正文' }), null)
  assert.deepEqual(profileTileFromModuleItem({ post: { id: 'favorite-post' } }, 'favorites'), { postId: 'favorite-post' })
  assert.match(profileSource, /hasMore: !preview && Boolean\(response\.pagination\?\.hasMore\)/)
  assert.match(profileSource, /selectedContent\?\.hasMore/)
  assert.match(profileSource, /<ProfilePostGridRow/)
  assert.doesNotMatch(profileSource, /<PostCard|tile\.text/)
})

test('badge wall respects visibility and ownership state without revealing hidden or secret badges to others', () => {
  const records = [
    { id: 'public-owned', name: '公开已得', visibility: 'PUBLIC', status: 'OBTAINED' },
    { id: 'hidden', name: '隐藏', visibility: 'HIDDEN', status: 'OBTAINED' },
    { id: 'secret', name: '秘密', visibility: 'SECRET', status: 'OBTAINED' },
    { id: 'not-owned', name: '未获得', visibility: 'PUBLIC', status: 'NOT_OBTAINED' },
    { id: 'owner-hidden', name: '本人隐藏', visibility: 'PUBLIC', status: 'OBTAINED', isHidden: true },
  ]
  assert.deepEqual(profileBadgesFromCollection(records, false).map((item) => item.id), ['public-owned'])
  assert.deepEqual(profileBadgesFromCollection(records, true).map((item) => item.id), ['public-owned', 'hidden', 'secret', 'owner-hidden'])
  assert.match(profileSource, /<ProfileBadgeGridRow badges=\{item\.items\} columns=\{columns\}/)
})

test('history and background like are not locally fabricated; Story placeholder is not exposed', () => {
  assert.match(profileV7Source, /setRootOverlay\(<ProfileHistoryContent originOverride=\{anchor \|\| undefined\}/)
  assert.match(source('app/profile-history.tsx'), /profileApi\.viewHistory\(/)
  assert.doesNotMatch(profileV7Source, /AsyncStorage|historyApi|storyApi|\/api\/stories|hasStory/)
  assert.doesNotMatch(profileSource, /背景点赞|profile-background-like/)
})

test('Profile to Post Detail pushes the existing stack route and the Profile remains mounted for back navigation', () => {
  assert.match(profileSource, /router\.push\(postDetailRoute\(postId, profile\?\.uid\)\)/)
  assert.match(profileSource, /postDetailRoute\(postId, profile\?\.uid\)/)
  assert.match(profileSource, /onBack=\{\(\) => router\.back\(\)\}/)
  assert.doesNotMatch(profileSource, /router\.replace\([^\n]*plaza|router\.replace\([^\n]*tabs/)
})

test('profile has real following and follower navigation, canonical public UID, sticky tabs, and safe-area split', () => {
  const connections = source('app/user-connections.tsx')
  assert.match(profileSource, /profileApi\.connections|openConnections/)
  assert.match(profileSource, /params: \{ uid: formatPublicUid\(uid\), kind \}/)
  assert.match(connections, /profileApi\.connections\(ownerId, kind, requestedPage, PAGE_SIZE\)/)
  assert.match(connections, /profileFromRecord\(record\)\.id \|\| \(currentUserUid === numericUid \? currentUserId \|\| null : null\)/)
  assert.match(connections, /profileRouteForUid\(item\.uid\)/)
  assert.match(profileSource, /stickyHeaderIndices=\{\[3\]\}/)
  assert.match(profileSource, /Screen edges=\{showBack \? \['top', 'bottom'\] : \['top'\]\}/)
  assert.match(profileSource, /router\.push\(\{ pathname: '\/user-connections'/)
})

test('Phase6 theme tokens and semantic native icons are used without a fake Story ring', () => {
  assert.match(profileSource, /theme\.radius\.(small|image|control)/)
  assert.match(profileSource, /SymbolView name=\{ICON\.back\}/)
  assert.match(profileSource, /testID="profile-menu-icon-slot"/)
  assert.match(profileSource, /heroMenuHitbox: \{ width: 44, height: 44/)
  assert.match(profileSource, /SymbolView name=\{ICON\.video\}/)
  assert.doesNotMatch(profileSource, /#[0-9a-f]{3,8}\b/i)
  assert.doesNotMatch(profileSource, /hasStory|Story Ring|限时动态/)
})

test('profile archives use a regular three-column phone grid and only widen at tablet width', () => {
  assert.equal(profileWallColumnCount(360), 3)
  assert.equal(profileWallColumnCount(599), 3)
  assert.equal(profileWallColumnCount(600), 4)
  const tiles = [0, 1, 2, 3, 4, 5, 6].map((item) => ({ id: `t${item}`, aspectRatio: 0.62 + item * 0.16 }))
  assert.deepEqual(profileGridRows(tiles, 3).map((row) => row.length), [3, 3, 1])
  assert.deepEqual(profileGridRows(tiles, 4).map((row) => row.length), [4, 3])
  assert.equal(profileWallRowAspectRatio([{ aspectRatio: 0.62 }, { aspectRatio: 1.5 }]), 1.06)
  assert.equal(profileWallRowAspectRatio([{ aspectRatio: 0.62 }]), 0.76)
  assert.match(profileSource, /ProfilePostGridRow/)
  assert.doesNotMatch(profileSource, /Masonry|masonry|buildProfileMasonryColumns/)
})

test('收藏馆 registry contains only true collectible types; private post favorites stay under Posts', () => {
  assert.deepEqual(PROFILE_COLLECTION_REGISTRY.map((item) => item.id), ['badges', 'prescriptions'])
  assert.equal(PROFILE_COLLECTION_REGISTRY.some((item) => String(item.id) === 'favorites'), false)
  assert.deepEqual(profileCollectionSections(true).map((item) => item.id), ['badges', 'prescriptions'])
  assert.deepEqual(profileCollectionSections(false, false), [])
  assert.deepEqual(profileCollectionSections(false, true).map((item) => item.id), ['badges'])
  assert.match(profileSource, /profileApi\.module\(uid, module, page\)/)
  assert.match(profileSource, /phase4Api\.draft\(\)/)
  assert.match(profileSource, /router\.push\('\/create-post'\)/)
  assert.match(profileSource, /prescriptionApi\.history\(page/)
  assert.doesNotMatch(profileSource, /profileApi\.module\(uid, 'favorites'/)
})

test('draft and history stay owner-only while public favorites remain server-authorized', () => {
  assert.match(profileV7Source, /if \(!isSelf && \['drafts', 'history', 'prescriptions'\]\.includes\(id\)\) return/)
  assert.match(profileV7Source, /profileApi\.module\(uid, 'favorites'\)/)
  assert.match(profileV7Source, /profileApi\.publicPostCollections\(uid\)/)
  assert.match(source('app/profile-history.tsx'), /supportedTypes\.includes\(category\)/)
  const history = source('app/profile-history.tsx')
  assert.match(history, /includeUnavailable: true/)
  assert.match(history, /if \(!canOpen \|\| !item\.entityId\) return/)
  assert.match(history, /disabled=\{!canOpen\}/)
  assert.match(history, /!item\.unavailable && item\.previewUrl/)
  assert.match(history, /entityId: null, viewedAt: item\.viewedAt, title: '原帖已不可查看', previewUrl: null, unavailable: true/)
  assert.match(profileSource, /收藏馆藏品分类/)
  assert.match(profileSource, /section\.id === 'badges' && item\.status === 'loaded'/)
  assert.doesNotMatch(profileV7Source, /\/api\/.*browse-history|activityTab|PROFILE_ACTIVITY_SECTIONS/)
})

test('own /api/users/me profile accepts optional fields and uses the authenticated internal ID', () => {
  const ownProfileDto = {
    uid: 11541,
    nickname: '院友昵称',
    avatarUrl: null,
    _count: { followers: 3, following: 4 },
    profile: null,
  }
  assert.equal(resolveProfileInternalId(ownProfileDto), '')
  assert.equal(resolveProfileInternalId(ownProfileDto, 'auth-internal-user-id'), 'auth-internal-user-id')
  assert.equal(resolveProfileInternalId({ ...ownProfileDto, id: 'server-internal-id' }, 'auth-internal-user-id'), 'server-internal-id')
  assert.match(profileSource, /normalizeProfileRecord\(raw, isSelf \? user\?\.id : null\)/)
  assert.match(profileSource, /if \(!nextProfile\.uid\) throw/)
  assert.doesNotMatch(profileSource, /if \(!nextProfile\.id \|\| !nextProfile\.uid\) throw/)
})

test('profile load failure classification distinguishes HTTP auth, missing, network, server, and DTO mapping errors', () => {
  assert.equal(classifyProfileLoadFailure(401, 'UNAUTHENTICATED'), 'unauthorized')
  assert.equal(classifyProfileLoadFailure(404, 'NOT_FOUND'), 'not-found')
  assert.equal(classifyProfileLoadFailure(0, 'NETWORK_ERROR'), 'network')
  assert.equal(classifyProfileLoadFailure(503, 'SERVER_ERROR'), 'server')
  assert.equal(classifyProfileLoadFailure(0, 'INVALID_PROFILE'), 'invalid-profile')
})

test('relationship failure remains a compact local retry and never invents NONE', () => {
  assert.match(profileSource, /if \(!targetProfile\.id\)\s*\{\s*setRelationshipError\(/)
  assert.match(profileSource, /setRelationshipError\('关系信息暂时无法加载。'\)/)
  assert.match(profileSource, /relationshipErrorText: \{ fontSize: 12 \}/)
  assert.match(profileSource, /if \(!relationshipReady\) setRelationshipError/)
  assert.match(profileSource, /profileApi\.relationship\(targetProfile\.id\)/)
  assert.doesNotMatch(profileSource, /relationshipState\s*=\s*'NONE'/)
})

test('V7 relationship failure removes stale counts and retry reloads only authoritative relationship data', () => {
  assert.match(profileV7Source, /relationshipState: undefined, followerCount: undefined, followingCount: undefined, canMessage: false/)
  assert.match(profileV7Source, /followerCount: ready && typeof response\.counts\?\.followers === 'number' \? response\.counts\.followers : undefined/)
  assert.match(profileV7Source, /followingCount: ready && typeof response\.counts\?\.following === 'number' \? response\.counts\.following : undefined/)
  assert.match(profileV7Source, /onPress=\{\(\) => void loadSocial\(profile\)\}/)
  assert.doesNotMatch(profileV7Source, /followerCount: response\?\.counts\?\.followers \?\? current/)
})

test('V7 pull refresh preserves the selected collection and reloads its content', () => {
  assert.match(profileV7Source, /profileRefreshViewRef = useRef\(\{ activeTab, selectedMuseumCollection \}\)/)
  assert.match(profileV7Source, /if \(asRefresh \|\| warmMount\) \{[\s\S]*?const currentView = profileRefreshViewRef\.current[\s\S]*?if \(currentView\.activeTab === 'collections'\)[\s\S]*?loadContent\(currentView\.selectedMuseumCollection\)[\s\S]*?return\s*\}/)
  assert.match(profileV7Source, /onRefresh=\{\(\) => void loadProfile\(true\)\}/)
  assert.match(profileV7Source, /profileRefreshViewRef\.current = \{ activeTab, selectedMuseumCollection \}/)
})

test('fallback hero height is width-based, compact without a cover, and larger with a real cover', () => {
  assert.equal(profileHeroHeight(360, false), 220)
  assert.equal(profileHeroHeight(360, true), 266)
  assert.ok(profileHeroHeight(300, false) < profileHeroHeight(300, true))
  assert.match(profileSource, /nameColor = hasCover \? theme\.colors\.mediaOverlayText : theme\.colors\.text/)
  assert.match(profileSource, /uidColor = hasCover \? theme\.colors\.mediaOverlayMuted : theme\.colors\.textMuted/)
  assert.match(profileSource, /identityRow: \{ flexDirection: 'row', alignItems: 'center', gap: 12, transform: \[\{ translateY: 10 \}\] \}/)
  assert.match(profileSource, /heroIdentityBlock: \{ alignSelf: 'stretch', marginHorizontal: 16/)
  assert.match(profileSource, /heroBio: \{ marginTop: 14/)
})

test('profile menu uses an anchored native popover while global theme preference persists with system default', () => {
  const themeSource = source('src/theme/ThemePreferenceProvider.tsx')
  const appearanceSource = source('src/theme/appearance-preference.ts')
  const rootSource = source('app/_layout.tsx')
  assert.equal(APPEARANCE_PREFERENCE_KEY, 'ecfc_appearance_preference')
  assert.equal(isAppearancePreference('system'), true)
  assert.equal(isAppearancePreference('light'), true)
  assert.equal(isAppearancePreference('dark'), true)
  assert.equal(isAppearancePreference('automatic-ish'), false)
  assert.equal(resolveDarkMode('system', 'dark'), true)
  assert.equal(resolveDarkMode('system', 'light'), false)
  assert.equal(resolveDarkMode('light', 'dark'), false)
  assert.equal(resolveDarkMode('dark', 'light'), true)
  assert.match(themeSource, /SecureStore\.getItemAsync\(APPEARANCE_PREFERENCE_KEY\)/)
  assert.match(themeSource, /SecureStore\.setItemAsync\(APPEARANCE_PREFERENCE_KEY, next\)/)
  assert.match(themeSource, /resolvedAppearance: 'light' \| 'dark' = resolveDarkMode\(preference, systemScheme\) \? 'dark' : 'light'/)
  assert.match(rootSource, /<ThemePreferenceProvider>/)
  assert.match(profileSource, /onRequestClose=\{onClose\}/)
  assert.match(profileSource, /<Pressable accessibilityLabel="关闭菜单"[\s\S]*?onPress=\{onClose\}[^>]*testID="profile-popover-outside"/)
  assert.match(profileSource, /<Modal animationType="none" onRequestClose=\{onClose\} statusBarTranslucent transparent visible=\{mounted\}/)
  assert.doesNotMatch(profileSource, /ProfileBottomSheet|sheetDock|animationType="slide"/)
  assert.match(profileSource, /ProfilePopoverAction icon=\{ICON\.share\} label="分享主页"/)
  assert.doesNotMatch(profileSource, /外观 \/ 主题|跟随系统|浅色模式|深色模式/)
  assert.doesNotMatch(profileSource, /Alert\.alert\(isSelf \? '个人主页'/)
  assert.match(appearanceSource, /export type AppearancePreference = 'system' \| 'light' \| 'dark'/)
  assert.match(rootSource, /<StatusBar style=\{theme\.isDark \? 'light' : 'dark'\} \/>/)
  const homeSource = source('app/(tabs)/home.tsx')
  assert.match(homeSource, /testID="home-theme-toggle"/)
  assert.match(homeSource, /useAppearancePreference\(\)/)
  assert.match(profileSource, /heroIconButton: \{ width: 44, height: 44, padding: 0, alignItems: 'center', justifyContent: 'center'/)
  assert.doesNotMatch(profileSource, /[“”"'](?:•••|\.\.\.)[“”"']/)
})
