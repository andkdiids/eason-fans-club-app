import {useNativePopupBlocker} from '@/src/lib/native-popup-priority'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFocusEffect, useRouter } from 'expo-router'
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { useProfileAvatarActions, type ProfileAvatarAction } from '@/src/components/useProfileAvatarActions'
import { badgesApi } from '@/src/api/badges'
import { profileApi, type ProfilePostCollection, type ProfilePostCollectionKind } from '@/src/api/profile'
import { findPublicProfileByUid, profileMatchesTarget, profileTargetKey } from '@/src/lib/profile-target'
import { directMessagesApi } from '@/src/api/direct-messages'
import { phase4Api } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { prescriptionApi } from '@/src/api/prescription'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { formatPublicUid } from '@/src/lib/user-identity'
import { shareGlobalTarget } from '@/src/lib/global-share-native'
import { buildGlobalSharePayload } from '@/src/lib/global-share'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { subscribePostMutations } from '@/src/lib/post-mutation-events'
import { SessionReadCache } from '@/src/lib/session-read-cache'
import { settleCollectionList } from '@/src/lib/profile-collection-load'
import {
  classifyProfileLoadFailure,
  PROFILE_WORK_TYPES,
  profileBadgesFromCollection,
  profileCollectionSections,
  profileGridRows,
  profilePagerIndex,
  profilePagerTab,
  profileRelationStateFromResponse,
  profileTabs,
  profileTileFromSalonItem,
  profileTileFromModuleItem,
  profileTileFromModuleCover,
  profileTileFromPost,
  profileWallColumnCount,
  profileWallRowAspectRatio,
  type ProfileBadgeTile,
  type ProfileCollectionId,
  type ProfileContentId,
  type ProfilePostSectionId,
  type ProfileRelationState,
  type ProfileTabId,
  type ProfileWorkTypeId,
  type ProfileWallTile,
} from '@/src/lib/profile-view-model'
import type { CloudDraft, MobileProfile } from '@/src/types/phase4'
import type { PrescriptionHistoryRecord } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'
import { Avatar } from '@/src/components/Avatar'
import { stopLiveMedia } from '@/src/components/LiveMedia'
import { AccountSwitcherSheet } from '@/src/components/AccountSwitcherSheet'
import QRCode from 'react-native-qrcode-svg'
import { ProfileHistoryContent } from '@/app/profile-history'
import { StudioAuthorWorks } from '@/src/features/beethoven/StudioCommunity'
import { useRootOverlayPortal } from '@/src/components/RootOverlayPortal'
import {
  CollectionMuseum,
  ProfileBadgeGridRow,
  ProfileHero,
  ProfilePopover,
  ProfilePostCollectionEditor,
  ProfilePostCollectionList,
  ProfilePublicLibraries,
  ProfilePostGridRow,
  ProfileWallTileView,
  ProfilePostSecondaryMenu,
  ProfileRelationActions,
  ProfileSkeleton,
  ProfileTabs,
  PrescriptionGridRow,
  normalizeProfileRecord,
} from '@/src/components/FullProfileView'
import type { ProfileCollectionEditor, ProfileMenuAnchor, ProfilePostCollectionPreview } from '@/src/components/FullProfileView'

type ProfileUiData = MobileProfile & {
  followerCount?: number
  followingCount?: number
  relationshipState?: ProfileRelationState
  canMessage?: boolean
}

type ContentState = {
  status: 'idle' | 'loading' | 'loaded' | 'error'
  tiles: ProfileWallTile[]
  badges: ProfileBadgeTile[]
  prescriptions: PrescriptionHistoryRecord[]
  draft: CloudDraft | null
  total?: number
  page: number
  hasMore: boolean
  previewOnly?: boolean
  error: string | null
}

type PaneRow =
  | { key: 'secondary' | 'work-menu' | 'group-list' | 'public-libraries' | 'museum' | 'beethoven-works' }
  | { key: 'group-title'; group: ProfilePostCollection; public?: boolean }
  | { key: 'post-row'; items: ProfileWallTile[]; aspectRatio: number; removableGroupId?: string; draft?: CloudDraft }
  | { key: 'badge-row'; items: ProfileBadgeTile[] }
  | { key: 'prescription-row'; items: PrescriptionHistoryRecord[] }
  | { key: 'draft'; draft: CloudDraft }
  | { key: 'empty'; message: string }
  | { key: 'error'; message: string; contentId: ProfileContentId; groupId?: string; groupOwnerUid?: number | null }
  | { key: 'inline-loading'; message: string }
  | { key: 'loading-more' }

type MenuAnchor = ProfileMenuAnchor
type GroupPreview = ProfilePostCollectionPreview
type EditorState = ProfileCollectionEditor

function ProfileWorkMenu({ active, onSelect }: { active: ProfileWorkTypeId; onSelect: (type: ProfileWorkTypeId) => void }) {
  const theme = useAppTheme()
  return (
    <View accessibilityLabel="作品类型" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', gap: 36, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border }} testID="profile-work-types">
      {PROFILE_WORK_TYPES.map((item) => {
        const selected = active === item.id
        return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected }} onPress={() => onSelect(item.id)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><View style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}><Text numberOfLines={1} style={{ color: selected ? theme.colors.accent : theme.colors.textMuted, fontSize: 13, fontWeight: selected ? '700' : '500' }}>{item.label}</Text>{selected ? <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 2, backgroundColor: theme.colors.accent }} /> : null}</View></Pressable>
      })}
    </View>
  )
}

function ProfileDraftGridTile({ draft, aspectRatio, onResume }: { draft: CloudDraft; aspectRatio: number; onResume: () => void }) {
  const theme = useAppTheme()
  const image = draft.imageUrls[0] ? resolveMediaUrl(draft.imageUrls[0]) || draft.imageUrls[0] : null
  const preview = draft.title.trim() || draft.content.trim() || '未命名草稿'
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="草稿，继续编辑" onPress={onResume} style={{ width: '100%', aspectRatio, overflow: 'hidden', borderRadius: 5, backgroundColor: theme.colors.surfaceMuted }} testID="profile-draft-tile">
      {image ? <Image source={{ uri: image }} resizeMode="cover" resizeMethod="resize" style={StyleSheet.absoluteFill} /> : <View style={{ flex: 1, justifyContent: 'center', padding: 10 }}><Text numberOfLines={5} style={{ color: theme.colors.text, fontSize: 12, lineHeight: 17 }}>{preview}</Text></View>}
      <View style={{ position: 'absolute', top: 6, left: 6, borderRadius: 3, paddingHorizontal: 7, paddingVertical: 4, backgroundColor: 'rgba(16,16,18,0.9)' }}><Text style={{ color: '#FFFFFF', fontSize: 11, lineHeight: 15, fontWeight: '700' }}>草稿</Text></View>
    </Pressable>
  )
}

function emptyContent(): ContentState {
  return { status: 'idle', tiles: [], badges: [], prescriptions: [], draft: null, page: 0, hasMore: false, error: null }
}

function initialContent(): Record<ProfileContentId, ContentState> {
  return {
    published: emptyContent(),
    drafts: emptyContent(),
    favorites: emptyContent(),
    history: { ...emptyContent(), status: 'loaded' },
    badges: emptyContent(),
    prescriptions: emptyContent(),
    salon: emptyContent(),
    beethoven: emptyContent(),
  }
}

function useProfileOverlayBackHandler(onClose: () => void) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose()
      return true
    })
    return () => subscription.remove()
  }, [onClose])
}

function ProfileAvatarActionsOverlay({ actions, onClose }: { actions: ProfileAvatarAction[]; onClose: () => void }) {
  const theme = useAppTheme()
  useProfileOverlayBackHandler(onClose)
  return <Pressable accessibilityLabel="关闭头像操作" onPress={onClose} style={[v7Styles.qrScrim, { backgroundColor: theme.colors.modalScrim }]} testID="profile-avatar-actions-overlay">
    <Pressable onPress={event => event.stopPropagation()} style={[v7Styles.avatarActionSheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      {actions.map((action, index) => <Pressable key={action.text} accessibilityRole="button" accessibilityLabel={action.text} onPress={() => { onClose(); action.onPress?.() }} style={[v7Styles.avatarAction, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }]}>
        <Text style={[v7Styles.avatarActionTitle, { color: action.onPress ? theme.colors.text : theme.colors.accent }]}>{action.text}</Text>
      </Pressable>)}
    </Pressable>
  </Pressable>
}

function ProfileQrActionsOverlay({ isSelf, onMyQr, onScan, onClose }: { isSelf: boolean; onMyQr: () => void; onScan: () => void; onClose: () => void }) {
  const theme = useAppTheme()
  useProfileOverlayBackHandler(onClose)
  return (
    <Pressable accessibilityLabel="关闭二维码菜单" onPress={onClose} style={[v7Styles.qrScrim, { backgroundColor: theme.colors.modalScrim }]} testID="profile-qr-actions-overlay">
      <Pressable onPress={(event) => event.stopPropagation()} style={[v7Styles.qrActionSheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text accessibilityRole="header" style={[v7Styles.qrSheetTitle, { color: theme.colors.text }]}>二维码</Text>
        {isSelf ? <Pressable accessibilityRole="button" accessibilityLabel="我的二维码" onPress={onMyQr} style={[v7Styles.qrAction, { borderTopColor: theme.colors.border }]}>
          <Text style={[v7Styles.qrActionTitle, { color: theme.colors.text }]}>我的二维码</Text><Text style={[v7Styles.qrActionDescription, { color: theme.colors.textMuted }]}>让其他用户扫码找到我</Text>
        </Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="扫一扫" onPress={onScan} style={[v7Styles.qrAction, { borderTopColor: theme.colors.border }]}>
          <Text style={[v7Styles.qrActionTitle, { color: theme.colors.text }]}>扫一扫</Text><Text style={[v7Styles.qrActionDescription, { color: theme.colors.textMuted }]}>扫描其他用户的二维码</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={[v7Styles.qrCancel, { borderTopColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent, fontWeight: '600' }}>取消</Text></Pressable>
      </Pressable>
    </Pressable>
  )
}

function ProfileMyQrOverlay({ profile, profileUrl, onClose }: { profile: ProfileUiData; profileUrl: string | undefined; onClose: () => void }) {
  const theme = useAppTheme()
  useProfileOverlayBackHandler(onClose)
  return (
    <Pressable accessibilityLabel="关闭我的二维码" onPress={onClose} style={[v7Styles.qrScrim, { backgroundColor: theme.colors.modalScrim }]} testID="profile-my-qr-overlay">
      <Pressable onPress={(event) => event.stopPropagation()} style={[v7Styles.myQrCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭我的二维码" onPress={onClose} style={v7Styles.myQrClose}><Text style={{ color: theme.colors.textMuted, fontSize: 24 }}>×</Text></Pressable>
        <Avatar uid={profile.uid} uri={profile.avatarUrl ?? undefined} label={profile.displayName || profile.nickname} size={68} />
        <Text numberOfLines={1} style={[v7Styles.myQrName, { color: theme.colors.text }]}>{profile.displayName || profile.nickname}</Text>
        <Text style={[v7Styles.myQrUid, { color: theme.colors.textMuted }]}>UID {formatPublicUid(profile.uid)}</Text>
        {profileUrl ? <QRCode value={profileUrl} size={224} ecl="M" logo={require('../../assets/images/icon.png')} logoSize={36} logoBackgroundColor="#FFFFFF" backgroundColor="#FFFFFF" color="#111827" /> : null}
        <Text style={[v7Styles.myQrCaption, { color: theme.colors.textMuted }]}>扫一扫，在私家E院找到我</Text>
      </Pressable>
    </Pressable>
  )
}

async function hydratePostIds(postIds: string[]): Promise<ProfileWallTile[]> {
  const uniqueIds = [...new Set(postIds.filter((id) => typeof id === 'string' && id.trim()))]
  const result: (ProfileWallTile | null)[] = Array.from({ length: uniqueIds.length }, () => null)
  let cursor = 0
  const worker = async () => {
    while (cursor < uniqueIds.length) {
      const index = cursor++
      try {
        const id = uniqueIds[index]
        const response = await profileApi.postDetail(id)
        result[index] = profileTileFromPost(id, response.post)
      } catch {
        // An inaccessible/deleted post does not block the remaining archive tiles.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, uniqueIds.length) }, worker))
  return result.filter((tile): tile is ProfileWallTile => tile !== null)
}

async function hydrateModuleItems(items: Record<string, unknown>[], module: 'posts' | 'favorites') {
  const direct = new Map<string, ProfileWallTile>()
  const ids = [...new Set(items.flatMap(item => {
    const target = profileTileFromModuleItem(item, module)
    const tile = profileTileFromModuleCover(item, module)
    if (tile) direct.set(tile.postId, tile)
    return target ? [target.postId] : []
  }))]
  const missing = ids.filter(id => !direct.has(id))
  if (missing.length) for (const tile of await hydratePostIds(missing)) direct.set(tile.postId, tile)
  return ids.flatMap(id => direct.has(id) ? [direct.get(id)!] : [])
}

// Private display snapshots stay in bounded memory, fenced to the active API
// generation. Other people's modules must be authorized anew before rendering.
const ownProfileCache = new SessionReadCache(() => apiClient.getSessionGeneration())
const OWN_PROFILE_CACHE_AGE = 60 * 60_000
let postSnapshotRevision = 0
subscribePostMutations(() => { postSnapshotRevision++; ownProfileCache.forgetPrefix('posts:') })
const profileHeaderKey = (target: string) => `profile:${target}`
const profileContentKey = (target: string, id: ProfileContentId) => `posts:${target}:${id}`

export function FullProfileView({ uid, showBack = false }: { uid: number; showBack?: boolean }) {
  const { user, sessionGeneration } = useAuth()
  return <SessionProfileView key={profileTargetKey(uid, user?.id, user?.uid === uid) + ':' + sessionGeneration} uid={uid} showBack={showBack} />
}

function SessionProfileView({ uid, showBack = false }: { uid: number; showBack?: boolean }) {
  const theme = useAppTheme()
  const router = useRouter()
  const { setRootOverlay } = useRootOverlayPortal()
  const { user, sessionGeneration } = useAuth()
  const { width: windowWidth } = useWindowDimensions()
  const isSelf = user?.uid === uid
  const targetKey = profileTargetKey(uid, user?.id, isSelf) + ':' + sessionGeneration
  const [cachedProfile] = useState(() => isSelf ? ownProfileCache.peek<ProfileUiData>(profileHeaderKey(targetKey), OWN_PROFILE_CACHE_AGE) : null)
  const [profile, setProfile] = useState<ProfileUiData | null>(cachedProfile)
  const [loadedTargetKey, setLoadedTargetKey] = useState<string | null>(cachedProfile ? targetKey : null)
  const loadedTargetKeyRef = useRef<string | null>(cachedProfile ? targetKey : null)
  const profileMatchesCurrentTarget = loadedTargetKey === targetKey && profileMatchesTarget(profile, uid, isSelf, user?.id)
  const [profileLoading, setProfileLoading] = useState(!cachedProfile)
  const [refreshing, setRefreshing] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  const [activeTab, setActiveTab] = useState<ProfileTabId>('works')
  const [workType, setWorkType] = useState<ProfileWorkTypeId>('posts')
  const [postSection, setPostSection] = useState<ProfilePostSectionId>('published')
  const [selectedMuseumCollection, setSelectedMuseumCollection] = useState<ProfileCollectionId | null>(null)
  const [selectedPostCollection, setSelectedPostCollection] = useState<ProfilePostCollection | null>(null)
  const [content, setContent] = useState<Record<ProfileContentId, ContentState>>(() => {
    const initial = initialContent()
    if (cachedProfile) for (const id of ['published', 'salon'] as const) initial[id] = ownProfileCache.peek<ContentState>(profileContentKey(targetKey, id), OWN_PROFILE_CACHE_AGE) ?? initial[id]
    return initial
  })
  const [groupLists, setGroupLists] = useState<Record<ProfilePostCollectionKind, GroupPreview[]>>({ OWN_POSTS: [] })
  const [groupListStatus, setGroupListStatus] = useState<Record<ProfilePostCollectionKind, ContentState['status']>>({ OWN_POSTS: 'idle' })
  const [publicGroupLists, setPublicGroupLists] = useState<GroupPreview[]>([])
  const [publicGroupStatus, setPublicGroupStatus] = useState<ContentState['status']>('idle')
  const [publicFavoritesCount, setPublicFavoritesCount] = useState(0)
  const [publicFavoritesOpen, setPublicFavoritesOpen] = useState(false)
  const [publicGroupOwnerUid, setPublicGroupOwnerUid] = useState<number | null>(null)
  const [groupContent, setGroupContent] = useState<Record<string, ContentState>>({})
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [menuVisible, setMenuVisible] = useState(false)
  const [accountSwitcherVisible, setAccountSwitcherVisible] = useState(false)
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [groupLoadingMore, setGroupLoadingMore] = useState(false)
  const [relationshipLoading, setRelationshipLoading] = useState(false)
  useNativePopupBlocker(Boolean(editor||menuVisible||accountSwitcherVisible||relationshipLoading))
  const [relationshipError, setRelationshipError] = useState<string | null>(null)

  const pagerRef = useRef<ScrollView>(null)
  const [pagerX] = useState(() => new Animated.Value(0))
  const [pagerWidth, setPagerWidth] = useState(windowWidth)
  const currentPageRef = useRef(0)
  const profileRequestRef = useRef(0)
  const contentRequestRef = useRef(new Map<ProfileContentId, number>())
  const contentRequestSequence = useRef(0)
  const socialRequestRef = useRef(0)
  const groupRequestRef = useRef<Record<ProfilePostCollectionKind, number>>({ OWN_POSTS: 0 })
  const publicLibrariesRequestRef = useRef(0)
  const relationMutationLock = useRef(false)
  const loadMoreLock = useRef(false)
  const profileRefreshViewRef = useRef({ activeTab, selectedMuseumCollection })
  useEffect(() => {
    profileRefreshViewRef.current = { activeTab, selectedMuseumCollection }
  }, [activeTab, selectedMuseumCollection])

  const columns = profileWallColumnCount(windowWidth)
  const coverHeight = useMemo(() => {
    const background = profile?.backgroundUrl
    const minimum = background ? 250 : 208
    const maximum = background ? 300 : 236
    const ratio = background ? 0.74 : 0.61
    return Math.min(maximum, Math.max(minimum, Math.round(windowWidth * ratio)))
  }, [profile?.backgroundUrl, windowWidth])

  const loadContent = useCallback(async (id: ProfileContentId, page = 1, append = false, preview = false) => {
    if (!isSelf && ['drafts', 'history', 'prescriptions'].includes(id)) return
    if (id === 'history') {
      setContent((current) => ({ ...current, history: { ...emptyContent(), status: 'loaded' } }))
      return
    }
    const seq = ++contentRequestSequence.current
    contentRequestRef.current.set(id, seq)
    const generation = apiClient.getSessionGeneration()
    const revision = postSnapshotRevision
    const canCache = isSelf && !preview && !append && page === 1 && (id === 'published' || id === 'salon')
    const currentRequest = () => apiClient.getSessionGeneration() === generation && contentRequestRef.current.get(id) === seq
    const cached = canCache ? ownProfileCache.peek<ContentState>(profileContentKey(targetKey, id), OWN_PROFILE_CACHE_AGE) : null
    if (append) setLoadingMore(true)
    else {
      setLoadingMore(false)
      setContent((current) => ({ ...current, [id]: current[id].status === 'loaded' && (isSelf || loadedTargetKeyRef.current === targetKey) ? { ...current[id], error: null } : cached ?? { ...current[id], status: 'loading', error: null } }))
    }
    try {
      if (id === 'drafts') {
        const response = await phase4Api.draft()
        if (!currentRequest()) return
        setContent((current) => ({ ...current, drafts: { ...emptyContent(), status: 'loaded', draft: response.draft, total: response.draft ? 1 : 0 } }))
        return
      }
      if (id === 'badges') {
        const response = isSelf ? await badgesApi.collection({ preview }) : await badgesApi.publicCollection(uid, { preview })
        if (!currentRequest()) return
        const badges = profileBadgesFromCollection(response.items || [], isSelf)
        setContent((current) => ({
          ...current,
          badges: { ...emptyContent(), status: 'loaded', badges, total: isSelf ? response.obtainedCount : response.publicObtainedCount, previewOnly: preview },
        }))
        return
      }
      if (id === 'prescriptions') {
        const response = await prescriptionApi.history(page, { limit: preview ? 3 : 20 })
        if (!currentRequest()) return
        setContent((current) => {
          const previous = current.prescriptions
          const allRecords = append ? [...previous.prescriptions, ...response.records] : response.records
          const seen = new Set<string>()
          const prescriptions = allRecords.filter((item) => !seen.has(item.id) && Boolean(seen.add(item.id)))
          return {
            ...current,
            prescriptions: { ...emptyContent(), status: 'loaded', prescriptions, total: response.pagination.total, page: response.pagination.page, hasMore: !preview && response.pagination.hasNext, previewOnly: preview },
          }
        })
        return
      }

      const module = id === 'favorites' ? 'favorites' : id === 'salon' ? 'salon' : 'posts'
      const response = await profileApi.module(uid, module, page)
      if (!currentRequest()) return
      const tiles = module === 'salon'
        ? ((response.items || []) as Record<string, unknown>[]).flatMap((item) => {
            const tile = profileTileFromSalonItem(item)
            return tile ? [tile] : []
          })
        : await hydrateModuleItems((response.items || []) as Record<string, unknown>[], module)
      if (!currentRequest()) return
      if (canCache && revision === postSnapshotRevision) ownProfileCache.put(profileContentKey(targetKey, id), {
        ...emptyContent(), status: 'loaded', tiles, page: response.pagination?.page || page,
        hasMore: Boolean(response.pagination?.hasMore), total: response.pagination?.total, previewOnly: false,
      } satisfies ContentState, generation)
      setContent((current) => {
        const previous = current[id]
        const allTiles = append ? [...previous.tiles, ...tiles] : tiles
        const seen = new Set<string>()
        const uniqueTiles = allTiles.filter((tile) => !seen.has(tile.postId) && Boolean(seen.add(tile.postId)))
        return {
          ...current,
          [id]: {
            ...emptyContent(),
            status: 'loaded',
            tiles: uniqueTiles,
            page: response.pagination?.page || page,
            hasMore: !preview && Boolean(response.pagination?.hasMore),
            total: response.pagination?.total,
            previewOnly: preview,
          },
        }
      })
    } catch (error) {
      if (!currentRequest()) return
      const denied = error instanceof ApiError && [401, 403, 404, 410].includes(error.status)
      if (denied) ownProfileCache.forget(profileContentKey(targetKey, id))
      setContent((current) => ({
        ...current,
        [id]: { ...(denied ? emptyContent() : current[id]), status: !denied && (current[id].status === 'loaded' || current[id].tiles.length || current[id].badges.length || current[id].prescriptions.length) ? 'loaded' : 'error', error: '内容暂时无法加载，请重试。', previewOnly: preview ? current[id].previewOnly : false },
      }))
    } finally {
      if (append && currentRequest()) setLoadingMore(false)
    }
  }, [isSelf, uid, targetKey])

  useEffect(() => subscribePostMutations((event) => {
    if (event.type === 'deleted') {
      const remove = (tile: ProfileWallTile) => tile.postId !== event.postId
      setContent((current) => Object.fromEntries(Object.entries(current).map(([key, value]) => [key, { ...value, tiles: value.tiles.filter(remove) }])) as Record<ProfileContentId, ContentState>)
      const clearGroupPreview = (group: GroupPreview) => ({ ...group, preview: group.preview?.postId === event.postId ? null : group.preview })
      setGroupLists((current) => ({ OWN_POSTS: current.OWN_POSTS.map(clearGroupPreview) }))
      setPublicGroupLists((current) => current.map(clearGroupPreview))
      setGroupContent((current) => Object.fromEntries(Object.entries(current).map(([key, value]) => [key, { ...value, tiles: value.tiles.filter(remove) }])))
      setSelectedPostCollection((current) => current ? { ...current, previewPostIds: current.previewPostIds.filter((id) => id !== event.postId) } : current)
      return
    }
    const updateTile = (tile: ProfileWallTile) => tile.postId === event.postId
      ? { ...tile, isPinned: event.patch.isPinned ?? tile.isPinned, isFeatured: event.patch.isFeatured ?? tile.isFeatured }
      : tile
    setContent((current) => Object.fromEntries(Object.entries(current).map(([key, value]) => [key, { ...value, tiles: value.tiles.map(updateTile) }])) as Record<ProfileContentId, ContentState>)
    const updateGroupPreview = (group: GroupPreview) => ({ ...group, preview: group.preview ? updateTile(group.preview) : null })
    setGroupLists((current) => ({ OWN_POSTS: current.OWN_POSTS.map(updateGroupPreview) }))
    setPublicGroupLists((current) => current.map(updateGroupPreview))
    setGroupContent((current) => Object.fromEntries(Object.entries(current).map(([key, value]) => [key, { ...value, tiles: value.tiles.map(updateTile) }])))
  }), [])

  const loadMuseumPreviews = useCallback((targetIsSelf: boolean) => {
    if (content.badges.status === 'idle' || content.badges.status === 'error') void loadContent('badges', 1, false, true)
    if (targetIsSelf && (content.prescriptions.status === 'idle' || content.prescriptions.status === 'error')) void loadContent('prescriptions', 1, false, true)
  }, [content.badges.status, content.prescriptions.status, loadContent])

  const loadGroups = useCallback(async (kind: ProfilePostCollectionKind, force = false) => {
    if (!isSelf) return
    if (!force && (groupListStatus[kind] === 'loaded' || groupListStatus[kind] === 'loading')) return
    const requestId = ++groupRequestRef.current[kind]
    setGroupListStatus((current) => ({ ...current, [kind]: 'loading' }))
    try {
      const result = await settleCollectionList(() => profileApi.postCollections(uid))
      if (requestId !== groupRequestRef.current[kind]) return
      if (result.status === 'error') {
        setGroupListStatus((current) => ({ ...current, [kind]: 'error' }))
        return
      }
      const previews = await Promise.all(result.items.map(async (group) => {
        const firstId = group.previewPostIds[0]
        const tile = firstId ? (await hydratePostIds([firstId]))[0] || null : null
        return { ...group, preview: tile }
      }))
      if (requestId !== groupRequestRef.current[kind]) return
      setGroupLists((current) => ({ ...current, [kind]: previews }))
      setGroupListStatus((current) => ({ ...current, [kind]: 'loaded' }))
    } catch {
      if (requestId !== groupRequestRef.current[kind]) return
      setGroupListStatus((current) => ({ ...current, [kind]: 'error' }))
    }
  }, [groupListStatus, isSelf, uid])

  const loadGroup = useCallback(async (groupId: string, page = 1, append = false, ownerUid: number | null = null) => {
    if (append) setGroupLoadingMore(true)
    else setGroupContent((current) => ({ ...current, [groupId]: { ...(current[groupId] || emptyContent()), status: 'loading', error: null } }))
    try {
      const response = ownerUid === null
        ? await profileApi.postCollection(uid, groupId, page)
        : await profileApi.publicPostCollection(ownerUid, groupId, page)
      const tiles = await hydratePostIds(response.items.map((item) => item.postId))
      setGroupContent((current) => {
        const previous = current[groupId] || emptyContent()
        const allTiles = append ? [...previous.tiles, ...tiles] : tiles
        const seen = new Set<string>()
        const uniqueTiles = allTiles.filter((tile) => !seen.has(tile.postId) && Boolean(seen.add(tile.postId)))
        return { ...current, [groupId]: { ...emptyContent(), status: 'loaded', tiles: uniqueTiles, page: response.pagination.page, hasMore: response.pagination.hasMore, total: response.pagination.total } }
      })
    } catch {
      setGroupContent((current) => ({
        ...current,
        [groupId]: { ...(current[groupId] || emptyContent()), status: 'error', error: '合集暂时无法加载，请重试。' },
      }))
    } finally {
      if (append) setGroupLoadingMore(false)
    }
  }, [uid])

  const loadPublicLibraries = useCallback(async () => {
    if (isSelf) return
    const requestId = ++publicLibrariesRequestRef.current
    setPublicGroupStatus('loading')
    const [groupsResult, favoritesResult] = await Promise.allSettled([
      profileApi.publicPostCollections(uid),
      profileApi.module(uid, 'favorites'),
    ])
    if (requestId !== publicLibrariesRequestRef.current) return
    if (groupsResult.status === 'fulfilled') {
      const previews = await Promise.all(groupsResult.value.groups.map(async (group) => {
        const firstId = group.previewPostIds[0]
        const tile = firstId ? (await hydratePostIds([firstId]))[0] || null : null
        return { ...group, preview: tile }
      }))
      if (requestId !== publicLibrariesRequestRef.current) return
      setPublicGroupLists(previews.filter((group) => group.itemCount > 0))
    }
    if (favoritesResult.status === 'fulfilled') {
      setPublicFavoritesCount(favoritesResult.value.pagination?.total || favoritesResult.value.items?.length || 0)
    } else {
      setPublicGroupStatus('error')
    }
    setPublicGroupStatus(groupsResult.status === 'rejected' || favoritesResult.status === 'rejected' ? 'error' : 'loaded')
  }, [isSelf, uid])

  const loadSocial = useCallback(async (targetProfile: ProfileUiData) => {
    const requestId = ++socialRequestRef.current
    setRelationshipError(null)
    if (!targetProfile.id) {
      if (__DEV__) console.warn('[ProfileRelationship]', { method: 'GET', endpoint: '/api/users/:userId/relationship', errorCategory: 'API_CONTRACT_ERROR', responseShape: 'missing internal user id' })
      setRelationshipError('关系信息暂时无法加载。')
      setRelationshipLoading(false)
      setProfile((current) => current && current.id === targetProfile.id
        ? isSelf ? { ...current, relationshipState: 'SELF', canMessage: false } : { ...current, relationshipState: undefined, followerCount: undefined, followingCount: undefined, canMessage: false }
        : current)
      return false
    }
    setRelationshipLoading(true)
    let response: Awaited<ReturnType<typeof profileApi.relationship>>
    try {
      response = await profileApi.relationship(targetProfile.id)
    } catch (error) {
      if (requestId !== socialRequestRef.current) return false
      if (__DEV__) {
        const apiError = error instanceof ApiError ? error : null
        console.warn('[ProfileRelationship]', {
          method: 'GET',
          endpoint: '/api/users/:userId/relationship',
          errorCategory: apiError?.category || 'NETWORK_ERROR',
          httpStatus: apiError?.status ?? null,
          errorCode: apiError?.code || 'UNCLASSIFIED',
          authRefreshAttempted: Boolean(apiError?.authRetryDiagnostic),
          authRetryStatus: apiError?.authRetryDiagnostic?.retryStatus ?? null,
        })
      }
      setRelationshipError('关系信息暂时无法加载。')
      setProfile((current) => current && current.id === targetProfile.id
        ? isSelf ? { ...current, relationshipState: 'SELF', canMessage: false } : { ...current, relationshipState: undefined, followerCount: undefined, followingCount: undefined, canMessage: false }
        : current)
      setRelationshipLoading(false)
      return false
    }
    if (requestId !== socialRequestRef.current) return false
    const nextState = profileRelationStateFromResponse(response)
    const ready = nextState !== null && (isSelf ? nextState === 'SELF' : nextState !== 'SELF')
    if (!ready && __DEV__) {
      console.warn('[ProfileRelationship]', {
        method: 'GET',
        endpoint: '/api/users/:userId/relationship',
        errorCategory: 'API_CONTRACT_ERROR',
        responseShape: {
          keys: Object.keys(response),
          relationshipKeys: response.relationship ? Object.keys(response.relationship) : [],
          countKeys: response.counts ? Object.keys(response.counts) : [],
        },
      })
    }
    setProfile((current) => {
      if (!current || current.id !== targetProfile.id) return current
      return {
        ...current,
        relationshipState: isSelf ? 'SELF' : ready ? nextState || undefined : undefined,
        canMessage: !isSelf && ready && response.relationship?.canMessage === true,
        followerCount: ready && typeof response.counts?.followers === 'number' ? response.counts.followers : undefined,
        followingCount: ready && typeof response.counts?.following === 'number' ? response.counts.following : undefined,
      }
    })
    if (!ready) setRelationshipError('关系信息暂时无法加载。')
    setRelationshipLoading(false)
    return ready
  }, [isSelf])


  const loadProfile = useCallback(async (asRefresh = false, silent = false) => {
    const requestId = ++profileRequestRef.current
    const generation = apiClient.getSessionGeneration()
    const warmMount = loadedTargetKeyRef.current === targetKey
    if (asRefresh && !silent) setRefreshing(true)
    else if (!warmMount) setProfileLoading(true)
    setProfileError(null)
    if (!asRefresh) setNotFound(false)
    if (isSelf && (!asRefresh || profileRefreshViewRef.current.activeTab === 'works')) void loadContent('published')
    try {
      const raw = isSelf ? (await profileApi.me()).profile : findPublicProfileByUid((await profileApi.lookup(uid)).results, uid)
      if (requestId !== profileRequestRef.current || generation !== apiClient.getSessionGeneration()) return
      if (!raw) {
        ownProfileCache.forget(profileHeaderKey(targetKey))
        ownProfileCache.forgetPrefix('posts:' + targetKey + ':')
        contentRequestRef.current.clear()
        setContent(initialContent())
        setProfile(null)
        setNotFound(true)
        return
      }
      const next = normalizeProfileRecord(raw, isSelf ? user?.id : null)
      if (!next.uid) throw new ApiError(0, 'INVALID_PROFILE', '个人资料暂时无法加载')
      if (!profileMatchesTarget(next, uid, isSelf, user?.id)) throw new ApiError(0, 'INVALID_PROFILE', '个人资料暂时无法加载')
      const previouslyLoadedTargetKey = loadedTargetKeyRef.current
      loadedTargetKeyRef.current = targetKey
      setLoadedTargetKey(targetKey)
      if (isSelf) {
        next.relationshipState = 'SELF'
        ownProfileCache.put(profileHeaderKey(targetKey), next, generation)
      }

      if (asRefresh || warmMount) {
        // Preserve last verified same-target relationship while refreshing, without
        // granting a new account or different profile the previous controls.
        setProfile(current => !isSelf && current?.id === next.id && previouslyLoadedTargetKey === targetKey
          ? { ...next, relationshipState: current.relationshipState, canMessage: current.canMessage, followerCount: current.followerCount, followingCount: current.followingCount }
          : next)
        void loadSocial(next)
        const currentView = profileRefreshViewRef.current
        if (currentView.activeTab === 'works') {
          if (!isSelf) void loadContent('published')
          if (isSelf && warmMount && !asRefresh) void loadContent('drafts')
        }
        if (currentView.activeTab === 'collections') {
          if (currentView.selectedMuseumCollection) {
            void loadContent(currentView.selectedMuseumCollection)
          } else {
            void loadContent('badges', 1, false, true)
            if (isSelf) void loadContent('prescriptions', 1, false, true)
          }
        }
        return
      }

      setProfile(next)
      if (!isSelf) setContent(initialContent())
      setGroupLists({ OWN_POSTS: [] })
      setGroupListStatus({ OWN_POSTS: 'idle' })
      setPublicGroupLists([])
      setPublicGroupStatus(isSelf ? 'loaded' : 'idle')
      setPublicFavoritesCount(0)
      setPublicFavoritesOpen(false)
      setPublicGroupOwnerUid(null)
      setGroupContent({})
      setPostSection('published')
      setWorkType('posts')
      setSelectedPostCollection(null)
      setSelectedMuseumCollection(null)
      pagerX.setValue(0)
      pagerRef.current?.scrollTo({ x: 0, animated: false })
      currentPageRef.current = 0
      setActiveTab('works')
      void loadSocial(next)
      if (!isSelf) void loadContent('published')
      if (isSelf) void loadContent('drafts')
      else void loadPublicLibraries()
    } catch (error) {
      if (requestId !== profileRequestRef.current || generation !== apiClient.getSessionGeneration()) return
      const failure = classifyProfileLoadFailure(error instanceof ApiError ? error.status : null, error instanceof ApiError ? error.code : null)
      setProfileError(failure === 'not-found' ? '用户不存在或不可见。' : '个人主页暂时无法加载，请重试。')
      const denied = error instanceof ApiError && [401,403,404,410].includes(error.status)
      if (denied) { ownProfileCache.forget(profileHeaderKey(targetKey)); ownProfileCache.forgetPrefix('posts:' + targetKey + ':'); contentRequestRef.current.clear(); setProfile(null); setContent(initialContent()) }
      else if (!asRefresh && !warmMount) setProfile(null)
    } finally {
      if (requestId === profileRequestRef.current && generation === apiClient.getSessionGeneration()) {
        setProfileLoading(false)
        setRefreshing(false)
      }
    }
  }, [isSelf, loadContent, loadPublicLibraries, loadSocial, pagerX, targetKey, uid, user])


  useEffect(() => {
    void loadProfile()
    const groupRequestCounters = groupRequestRef.current
    const contentRequests = contentRequestRef.current
    return () => {
      profileRequestRef.current += 1
      socialRequestRef.current += 1
      groupRequestCounters.OWN_POSTS += 1
      contentRequests.clear()
    }
  }, [loadProfile])

  const didFocusProfile = useRef(false)
  useFocusEffect(useCallback(() => {
    if (!didFocusProfile.current) {
      didFocusProfile.current = true
      return undefined
    }
    void loadProfile(true, true)
    return undefined
  }, [loadProfile]))

  useEffect(() => {
    if (selectedMuseumCollection) {
      const current = content[selectedMuseumCollection]
      if (current.status === 'loaded' && current.previewOnly) void loadContent(selectedMuseumCollection)
    }
  }, [content, loadContent, selectedMuseumCollection])

  useEffect(() => {
    if (!isSelf || postSection !== 'groups' || groupListStatus.OWN_POSTS !== 'idle') return
    void loadGroups('OWN_POSTS')
  }, [groupListStatus.OWN_POSTS, isSelf, loadGroups, postSection])

  useEffect(() => {
    if (postSection !== 'groups') return
    if (!selectedPostCollection) return
    const current = groupContent[selectedPostCollection.id]
    if (!current || current.status === 'idle') void loadGroup(selectedPostCollection.id)
  }, [groupContent, loadGroup, postSection, selectedPostCollection])

  const selectTopTab = useCallback((tab: ProfileTabId) => {
    if (!profile || !profileTabs(isSelf).includes(tab)) return
    const index = profilePagerIndex(tab)
    currentPageRef.current = index
    setActiveTab(tab)
    if (tab === 'works') {
      setSelectedMuseumCollection(null)
      setSelectedPostCollection(null)
      setPublicGroupOwnerUid(null)
      setPublicFavoritesOpen(false)
      setWorkType('posts')
      setPostSection('published')
      const published = content.published
      if (published.status === 'idle' || published.status === 'error') void loadContent('published')
      const draft = content.drafts
      if (isSelf && (draft.status === 'idle' || draft.status === 'error')) void loadContent('drafts')
    } else {
      setSelectedPostCollection(null)
      setSelectedMuseumCollection(null)
      loadMuseumPreviews(isSelf)
    }
    pagerRef.current?.scrollTo({ x: index * pagerWidth, animated: true })
  }, [content.drafts, content.published, isSelf, loadContent, loadMuseumPreviews, pagerWidth, profile])

  const onPagerSettled = useCallback((event: { nativeEvent: { contentOffset: { x: number } } }) => {
    const index = pagerWidth > 0 ? Math.max(0, Math.min(1, Math.round(event.nativeEvent.contentOffset.x / pagerWidth))) : 0
    currentPageRef.current = index
    setActiveTab(profilePagerTab(index))
  }, [pagerWidth])

  const selectPostSection = useCallback((section: 'groups' | 'favorites') => {
    if (!isSelf) return
    setSelectedPostCollection(null)
    setPostSection(section)
    if (section === 'groups') {
      const current = groupListStatus.OWN_POSTS
      if (current === 'idle') void loadGroups('OWN_POSTS')
    } else {
      const current = content.favorites
      if (current.status === 'idle' || current.status === 'error') void loadContent('favorites')
    }
  }, [content.favorites, groupListStatus.OWN_POSTS, isSelf, loadContent, loadGroups])

  const selectWorkType = useCallback((type: ProfileWorkTypeId) => {
    setWorkType(type)
    setSelectedPostCollection(null)
    // '帖子' is a navigation target, not just the selected work type. Re-selecting
    // it from a collection or favorites returns directly to the published wall.
    setPublicGroupOwnerUid(null)
    setPublicFavoritesOpen(false)
    if (type === 'posts') {
      setPostSection('published')
      if (content.published.status === 'idle' || content.published.status === 'error') void loadContent('published')
      if (isSelf && (content.drafts.status === 'idle' || content.drafts.status === 'error')) void loadContent('drafts')
    } else if (type === 'salon' && (content.salon.status === 'idle' || content.salon.status === 'error')) {
      void loadContent('salon')
    }
  }, [content.drafts, content.published, content.salon, isSelf, loadContent])

  const closeHistory = useCallback(() => {
    setRootOverlay(null)
  }, [setRootOverlay])
  const openHistory = useCallback((anchor: MenuAnchor | null) => {
    if (!isSelf) return
    setRootOverlay(<ProfileHistoryContent originOverride={anchor || undefined} onClose={closeHistory} fullScreenOverlay />)
  }, [closeHistory, isSelf, setRootOverlay])
  useEffect(() => () => setRootOverlay(null), [setRootOverlay])

  const openMuseumCollection = useCallback((id: ProfileCollectionId) => {
    setSelectedMuseumCollection(id)
    const current = content[id]
    if (current.status === 'idle' || current.status === 'error' || current.previewOnly) void loadContent(id, 1, false, false)
  }, [content, loadContent])

  const openPostCollection = useCallback((group: ProfilePostCollection) => {
    setPublicGroupOwnerUid(null)
    setPublicFavoritesOpen(false)
    setSelectedPostCollection(group)
    const current = groupContent[group.id]
    if (!current || current.status === 'idle' || current.status === 'error') void loadGroup(group.id)
  }, [groupContent, loadGroup])

  const openPublicPostCollection = useCallback((group: ProfilePostCollection) => {
    setPostSection('published')
    setPublicGroupOwnerUid(uid)
    setPublicFavoritesOpen(false)
    setSelectedPostCollection(group)
    const current = groupContent[group.id]
    if (!current || current.status === 'idle' || current.status === 'error') void loadGroup(group.id, 1, false, uid)
  }, [groupContent, loadGroup, uid])

  const openPublicFavorites = useCallback(() => {
    setPostSection('published')
    setSelectedPostCollection(null)
    setPublicGroupOwnerUid(null)
    setPublicFavoritesOpen(true)
    const current = content.favorites
    if (current.status === 'idle' || current.status === 'error') void loadContent('favorites')
  }, [content.favorites, loadContent])

  const mutateRelationship = useCallback(async (operation: 'follow' | 'unfollow') => {
    if (!profile?.id || relationMutationLock.current) return
    relationMutationLock.current = true
    setRelationshipLoading(true)
    setRelationshipError(null)
    try {
      if (operation === 'follow') await profileApi.follow(profile.id)
      else await profileApi.unfollow(profile.id)
      const updated = await loadSocial(profile)
      if (!updated) setRelationshipError('操作已提交，但关系信息暂时无法刷新。请重试。')
    } catch {
      setRelationshipError('关系操作暂时失败，请稍后重试。')
    } finally {
      relationMutationLock.current = false
      setRelationshipLoading(false)
    }
  }, [loadSocial, profile])

  const requestUnfollow = useCallback(() => {
    if (!profile) return
    Alert.alert('取消关注', `确定取消关注 ${profile.displayName || profile.nickname} 吗？`, [
      { text: '暂不', style: 'cancel' },
      { text: '取消关注', style: 'destructive', onPress: () => void mutateRelationship('unfollow') },
    ])
  }, [mutateRelationship, profile])

  const openPost = useCallback((postId: string) => router.push(postDetailRoute(postId, profile?.uid)), [profile?.uid, router])
  const openSalon = useCallback((postId: string) => { if (/^[a-zA-Z0-9_-]{1,191}$/.test(postId)) router.push({ pathname: '/salon/[postId]', params: { postId } } as never) }, [router])
  const openConnections = useCallback((kind: 'followers' | 'following') => {
    if (!profile?.id) return
    router.push({ pathname: '/user-connections', params: { uid: formatPublicUid(uid), kind } })
  }, [profile?.id, router, uid])

  const openCollectionEditor = useCallback((group?: ProfilePostCollection) => {
    setEditor({ group, initialName: group?.name || '' })
  }, [])

  const saveCollection = useCallback(async (name: string) => {
    const trimmed = name.trim()
    if (!editor || !trimmed) return
    try {
      if (editor.group) await profileApi.renamePostCollection(editor.group.id, trimmed)
      else await profileApi.createPostCollection(trimmed)
      setEditor(null)
      await loadGroups('OWN_POSTS', true)
      const renamedGroup = editor.group
      if (renamedGroup) setSelectedPostCollection((current) => current?.id === renamedGroup.id ? { ...renamedGroup, name: trimmed } : current)
    } catch (error) {
      Alert.alert('无法保存', getUserFacingErrorMessage(error, '合集暂时无法保存，请重试。'))
    }
  }, [editor, loadGroups])

  const deleteCollection = useCallback((group: ProfilePostCollection) => {
    Alert.alert('删除合集', `删除“${group.name}”？帖子和收藏状态不会被删除。`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => {
        void (async () => {
          try {
            await profileApi.deletePostCollection(group.id)
            setSelectedPostCollection((current) => current?.id === group.id ? null : current)
            await loadGroups('OWN_POSTS', true)
          } catch (error) {
            Alert.alert('无法删除', getUserFacingErrorMessage(error, '合集暂时无法删除，请重试。'))
          }
        })()
      } },
    ])
  }, [loadGroups])

  const removePostFromSelectedCollection = useCallback((postId: string) => {
    if (!selectedPostCollection) return
    Alert.alert('移出合集', '只移除此合集中的归类，不会删除帖子或取消收藏。', [
      { text: '取消', style: 'cancel' },
      { text: '移出', style: 'destructive', onPress: () => {
        void (async () => {
          try {
            await profileApi.removePostFromCollection(selectedPostCollection.id, postId)
            await Promise.all([loadGroup(selectedPostCollection.id), loadGroups('OWN_POSTS', true)])
          } catch {
            Alert.alert('操作失败', '暂时无法从合集移出这篇帖子。')
          }
        })()
      } },
    ])
  }, [loadGroup, loadGroups, selectedPostCollection])

  const openMenu = useCallback((anchor: MenuAnchor) => {
    setMenuAnchor(anchor)
    setMenuVisible(true)
  }, [])
  const profileQrUrl = useMemo(() => buildGlobalSharePayload({ kind: 'profile', uid, nickname: profile?.displayName || profile?.nickname, avatarUrl: profile?.avatarUrl, bio: profile?.bio }, 'web').canonicalUrl, [profile, uid])
  const closeQrOverlay = useCallback(() => setRootOverlay(null), [setRootOverlay])
  const openScanner = useCallback(() => {
    setRootOverlay(null)
    router.push('/scanner')
  }, [router, setRootOverlay])
  const openMyQr = useCallback(() => {
    if (!isSelf || !profile) return
    setRootOverlay(<ProfileMyQrOverlay profile={profile} profileUrl={profileQrUrl ?? undefined} onClose={closeQrOverlay} />)
  }, [closeQrOverlay, isSelf, profile, profileQrUrl, setRootOverlay])
  const openScanActions = useCallback(() => {
    setRootOverlay(<ProfileQrActionsOverlay isSelf={isSelf} onMyQr={openMyQr} onScan={openScanner} onClose={closeQrOverlay} />)
  }, [closeQrOverlay, isSelf, openMyQr, openScanner, setRootOverlay])
  const shareProfile = useCallback(() => {
    setMenuVisible(false)
    void shareGlobalTarget({ kind: 'profile', uid, nickname: profile?.displayName || profile?.nickname, avatarUrl: profile?.avatarUrl, bio: profile?.bio }).catch(() => Alert.alert('暂时无法分享', '请稍后重试。'))
  }, [profile, uid])
  const openProfileSettings = useCallback(() => {
    setMenuVisible(false)
    router.push('/profile-settings')
  }, [router])
  const openProfileEdit = useCallback(() => {
    setMenuVisible(false)
    router.push('/profile-edit')
  }, [router])
  const refreshAvatar = useCallback(() => { void loadProfile(true) }, [loadProfile])
  const presentAvatarActions = useCallback((actions: ProfileAvatarAction[]) => {
    setRootOverlay(<ProfileAvatarActionsOverlay actions={actions} onClose={closeQrOverlay} />)
  }, [closeQrOverlay, setRootOverlay])
  const openAvatarActions = useProfileAvatarActions(isSelf && profileMatchesCurrentTarget, openProfileEdit, refreshAvatar, presentAvatarActions)
  const openAccountSwitcher = useCallback(() => {
    setMenuVisible(false)
    setAccountSwitcherVisible(true)
  }, [])

  const openMessage = useCallback(async () => {
    if (!profile?.canMessage) return
    try {
      const conversationId = await directMessagesApi.openForUid(profile.uid)
      router.push({
        pathname: '/messages/[conversationId]',
        params: {
          conversationId,
          peerName: profile.displayName || profile.nickname,
          peerAvatar: profile.avatarUrl || '',
          peerUid: formatPublicUid(profile.uid),
        },
      })
    } catch (error) {
      const message = error instanceof ApiError && error.status === 403
        ? '当前关系暂不支持私信。'
        : '暂时无法打开私信，请稍后重试。'
      Alert.alert('无法打开私信', message)
    }
  }, [profile, router])

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (editor) { setEditor(null); return true }
      if (menuVisible) { setMenuVisible(false); return true }
      if (activeTab === 'collections' && selectedMuseumCollection) { setSelectedMuseumCollection(null); return true }
      if (activeTab === 'works' && selectedPostCollection) { setSelectedPostCollection(null); return true }
      if (activeTab === 'collections') { selectTopTab('works'); return true }
      if (postSection !== 'published') { setPostSection('published'); setSelectedPostCollection(null); return true }
      return false
    })
    return () => subscription.remove()
  }, [activeTab, editor, menuVisible, postSection, selectTopTab, selectedMuseumCollection, selectedPostCollection])

  const postContentId = useMemo<ProfileContentId | null>(() => {
    if (workType !== 'posts') return null
    if (postSection === 'published' || postSection === 'favorites') return postSection
    return null
  }, [postSection, workType])
  const postRows = useMemo<PaneRow[]>(() => {
    const rows: PaneRow[] = []
    rows.push({ key: 'work-menu' })
    if (workType === 'posts' && isSelf) rows.push({ key: 'secondary' })
    if (workType === 'posts' && !isSelf) {
      if (publicGroupOwnerUid === uid && selectedPostCollection) {
        rows.push({ key: 'group-title', group: selectedPostCollection, public: true })
        const current = groupContent[selectedPostCollection.id]
        if (!current || current.status === 'loading') rows.push({ key: 'inline-loading', message: '正在读取公开合集…' })
        else if (current.status === 'error') rows.push({ key: 'error', message: current.error || '公开合集暂时无法加载。', contentId: 'published', groupId: selectedPostCollection.id, groupOwnerUid: uid })
        else if (!current.tiles.length) rows.push({ key: 'empty', message: '这个公开合集暂时没有可见帖子' })
        else for (const row of profileGridRows(current.tiles, columns)) rows.push({ key: 'post-row', items: row, aspectRatio: profileWallRowAspectRatio(row) })
        if (current?.hasMore || groupLoadingMore) rows.push({ key: 'loading-more' })
        return rows
      }
      if (publicFavoritesOpen) {
        const current = content.favorites
        if (current.status === 'loading') rows.push({ key: 'inline-loading', message: '正在读取公开收藏…' })
        else if (current.status === 'error') rows.push({ key: 'error', message: current.error || '公开收藏暂时无法加载。', contentId: 'favorites' })
        else if (!current.tiles.length) rows.push({ key: 'empty', message: '没有可显示的公开收藏' })
        else for (const row of profileGridRows(current.tiles, columns)) rows.push({ key: 'post-row', items: row, aspectRatio: profileWallRowAspectRatio(row) })
        return rows
      }
      if (publicGroupStatus === 'loaded' && (publicGroupLists.length > 0 || publicFavoritesCount > 0)) rows.push({ key: 'public-libraries' })
    }
    if (workType === 'salon') {
      const current = content.salon
      if (current.status === 'loading') rows.push({ key: 'inline-loading', message: '正在读取沙龙作品…' })
      else if (current.status === 'error') rows.push({ key: 'error', message: current.error || '沙龙作品暂时无法加载。', contentId: 'salon' })
      else if (!current.tiles.length) rows.push({ key: 'empty', message: '还没有可公开显示的沙龙作品' })
      else {
        for (const row of profileGridRows(current.tiles, columns)) rows.push({ key: 'post-row', items: row, aspectRatio: profileWallRowAspectRatio(row) })
        if (current.hasMore || loadingMore) rows.push({ key: 'loading-more' })
      }
      return rows
    }
    if (workType === 'beethoven') {
      rows.push({ key: 'beethoven-works' })
      return rows
    }
    if (postSection === 'groups') {
      if (selectedPostCollection) rows.push({ key: 'group-title', group: selectedPostCollection })
      else rows.push({ key: 'group-list' })
      const current = selectedPostCollection ? groupContent[selectedPostCollection.id] : null
      if (!selectedPostCollection) return rows
      if (!current || current.status === 'loading') rows.push({ key: 'inline-loading', message: '正在读取合集…' })
      else if (current.status === 'error') rows.push({ key: 'error', message: current.error || '合集暂时无法加载，请重试。', contentId: 'published', groupId: selectedPostCollection.id })
      else if (!current.tiles.length) rows.push({ key: 'empty', message: '这个合集还没有帖子' })
      else for (const row of profileGridRows(current.tiles, columns)) rows.push({ key: 'post-row', items: row, aspectRatio: profileWallRowAspectRatio(row), removableGroupId: selectedPostCollection.id })
      if (current?.hasMore && !groupLoadingMore) rows.push({ key: 'loading-more' })
      if (groupLoadingMore) rows.push({ key: 'loading-more' })
      return rows
    }
    if (postSection === 'favorites') {
      // 收藏 is content-only: enter it to see all saved posts directly.
    }
    const id = postContentId
    if (!id) return rows
    const current = content[id]
    if (current.status === 'loading') rows.push({ key: 'inline-loading', message: id === 'published' ? '正在读取帖子…' : '正在读取内容…' })
    else if (current.status === 'error' && !current.tiles.length) rows.push({ key: 'error', message: current.error || '内容暂时无法加载，请重试。', contentId: id })
    else if (!current.tiles.length && current.status === 'loaded') {
      const draft = id === 'published' && isSelf && content.drafts.status === 'loaded' ? content.drafts.draft : null
      if (draft) rows.push({ key: 'post-row', items: [], aspectRatio: 0.88, draft })
      else rows.push({ key: 'empty', message: id === 'published' ? (isSelf ? '还没有已发布帖子' : '还没有公开帖子') : '还没有收藏帖子' })
    } else {
      let tiles = current.tiles
      const draft = id === 'published' && isSelf && content.drafts.status === 'loaded' ? content.drafts.draft : null
      if (draft) {
        const firstPostTiles = tiles.slice(0, columns - 1)
        rows.push({ key: 'post-row', items: firstPostTiles, aspectRatio: profileWallRowAspectRatio(firstPostTiles), draft })
        tiles = tiles.slice(columns - 1)
      }
      for (const row of profileGridRows(tiles, columns)) rows.push({ key: 'post-row', items: row, aspectRatio: profileWallRowAspectRatio(row) })
      if (current.error) rows.push({ key: 'error', message: current.error, contentId: id })
      if (current.hasMore || loadingMore) rows.push({ key: 'loading-more' })
    }
    return rows
  }, [columns, content, groupContent, groupLoadingMore, isSelf, loadingMore, postContentId, postSection, publicFavoritesCount, publicFavoritesOpen, publicGroupLists.length, publicGroupOwnerUid, publicGroupStatus, selectedPostCollection, uid, workType])

  const museumSections = useMemo(() => profileCollectionSections(isSelf, true), [isSelf])
  const museumRows = useMemo<PaneRow[]>(() => {
    if (!selectedMuseumCollection) return [{ key: 'museum' }]
    const current = content[selectedMuseumCollection]
    if (current.status === 'loading') return [{ key: 'inline-loading', message: '正在读取藏品…' }]
    if (current.status === 'error') return [{ key: 'error', message: current.error || '藏品暂时无法加载，请重试。', contentId: selectedMuseumCollection }]
    if (selectedMuseumCollection === 'badges') {
      if (!current.badges.length) return [{ key: 'empty', message: '还没有获得勋章' }]
      return profileGridRows(current.badges, columns).map((items) => ({ key: 'badge-row', items }))
    }
    if (!current.prescriptions.length) return [{ key: 'empty', message: '还没有处方记录' }]
    const rows: PaneRow[] = profileGridRows(current.prescriptions, columns).map((items) => ({ key: 'prescription-row', items }))
    if (current.hasMore || loadingMore) rows.push({ key: 'loading-more' })
    return rows
  }, [columns, content, loadingMore, selectedMuseumCollection])

  const handlePostEndReached = useCallback(() => {
    if (workType === 'salon') {
      const current = content.salon
      if (current.hasMore && current.status === 'loaded' && !loadingMore) void loadContent('salon', current.page + 1, true)
      return
    }
    if (!isSelf && publicGroupOwnerUid === uid && selectedPostCollection) {
      const current = groupContent[selectedPostCollection.id]
      if (current?.hasMore && current.status === 'loaded' && !groupLoadingMore) void loadGroup(selectedPostCollection.id, current.page + 1, true, uid)
      return
    }
    if (!isSelf && publicFavoritesOpen) {
      const current = content.favorites
      if (current.hasMore && current.status === 'loaded' && !loadingMore) void loadContent('favorites', current.page + 1, true)
      return
    }
    if (postSection === 'groups' && selectedPostCollection) {
      const current = groupContent[selectedPostCollection.id]
      if (current?.hasMore && current.status === 'loaded' && !groupLoadingMore) void loadGroup(selectedPostCollection.id, current.page + 1, true)
      return
    }
    const id = postContentId
    const current = id ? content[id] : null
    if (!id || !current?.hasMore || current.status !== 'loaded' || loadMoreLock.current) return
    loadMoreLock.current = true
    void loadContent(id, current.page + 1, true).finally(() => { loadMoreLock.current = false })
  }, [content, groupContent, groupLoadingMore, isSelf, loadContent, loadGroup, loadingMore, postContentId, postSection, publicFavoritesOpen, publicGroupOwnerUid, selectedPostCollection, uid, workType])

  const handleMuseumEndReached = useCallback(() => {
    if (selectedMuseumCollection !== 'prescriptions') return
    const current = content.prescriptions
    if (current.hasMore && current.status === 'loaded' && !loadingMore) void loadContent('prescriptions', current.page + 1, true)
  }, [content.prescriptions, loadContent, loadingMore, selectedMuseumCollection])

  const renderPostRow = useCallback(({ item }: { item: PaneRow }) => {
    if (item.key === 'work-menu') return <ProfileWorkMenu active={workType} onSelect={selectWorkType} />
    if (item.key === 'secondary') return <ProfilePostSecondaryMenu active={postSection === 'published' ? null : postSection} onSelect={selectPostSection} onHistory={openHistory} />
    if (item.key === 'public-libraries') return <ProfilePublicLibraries groups={publicGroupLists} favoritesCount={publicFavoritesCount} status={publicGroupStatus} onOpenGroup={openPublicPostCollection} onOpenFavorites={openPublicFavorites} onRetry={() => void loadPublicLibraries()} />
    if (item.key === 'beethoven-works') return <StudioAuthorWorks uid={uid} />
    if (item.key === 'group-list') {
      return <ProfilePostCollectionList groups={groupLists.OWN_POSTS} status={groupListStatus.OWN_POSTS} onOpen={openPostCollection} onCreate={() => openCollectionEditor()} onRename={(group) => openCollectionEditor(group)} onDelete={deleteCollection} onRetry={() => void loadGroups('OWN_POSTS', true)} />
    }
    if (item.key === 'group-title') {
      return (
        <View style={v7Styles.groupDetailHeader}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[v7Styles.groupDetailName, { color: theme.colors.text }]}>{item.group.name}</Text>
            <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{item.public ? '公开合集' : '长按帖子可从此合集中移除'}</Text>
          </View>
          {!item.public ? <Pressable accessibilityRole="button" accessibilityLabel="重命名合集" onPress={() => openCollectionEditor(item.group)} hitSlop={6} style={v7Styles.smallAction}><Text style={{ color: theme.colors.accent, fontSize: 12 }}>重命名</Text></Pressable> : null}
          {!item.public ? <Pressable accessibilityRole="button" accessibilityLabel="删除合集" onPress={() => deleteCollection(item.group)} hitSlop={6} style={v7Styles.smallAction}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>删除</Text></Pressable> : null}
        </View>
      )
    }
    if (item.key === 'post-row' && item.draft) {
      return <View style={sharedStyles.gridOuter}><View accessibilityLabel="作品档案墙，草稿在首位" style={sharedStyles.gridRow}><View style={sharedStyles.gridCell}><ProfileDraftGridTile draft={item.draft} aspectRatio={item.aspectRatio} onResume={() => router.push('/create-post')} /></View>{item.items.map((tile) => <View key={tile.postId} style={sharedStyles.gridCell}><ProfileWallTileView tile={tile} aspectRatio={item.aspectRatio} onPress={() => openPost(tile.postId)} /></View>)}{item.items.length + 1 < columns ? Array.from({ length: columns - item.items.length - 1 }, (_, index) => <View key={`draft-empty-${index}`} style={sharedStyles.gridCell} />) : null}</View></View>
    }
    if (item.key === 'post-row') return <View style={sharedStyles.gridOuter}><ProfilePostGridRow items={item.items} aspectRatio={item.aspectRatio} columns={columns} onOpen={workType === 'posts' ? openPost : openSalon} onRemove={item.removableGroupId ? removePostFromSelectedCollection : undefined} /></View>
    if (item.key === 'empty') return <View style={sharedStyles.compactEmpty}><EmptyView message={item.message} /></View>
    if (item.key === 'inline-loading' || item.key === 'loading-more') return <View style={sharedStyles.inlineLoader}>{item.key === 'loading-more' ? <ActivityIndicator color={theme.colors.accent} size="small" /> : null}<Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{item.key === 'loading-more' ? '继续加载' : item.message}</Text></View>
    if (item.key === 'error') return <View style={sharedStyles.compactError}><ErrorView title="内容加载失败" message={item.message} onRetry={() => void (item.groupId ? loadGroup(item.groupId, 1, false, item.groupOwnerUid ?? null) : loadContent(item.contentId))} /></View>
    return null
  }, [columns, deleteCollection, groupListStatus, groupLists, loadContent, loadGroup, loadGroups, loadPublicLibraries, openCollectionEditor, openHistory, openPost, openPostCollection, openPublicFavorites, openPublicPostCollection, openSalon, postSection, publicFavoritesCount, publicGroupLists, publicGroupStatus, removePostFromSelectedCollection, router, selectPostSection, selectWorkType, theme.colors.accent, theme.colors.text, theme.colors.textMuted, uid, workType])

  const renderMuseumRow = useCallback(({ item }: { item: PaneRow }) => {
    if (item.key === 'museum') return <CollectionMuseum sections={museumSections} content={content} onOpen={openMuseumCollection} />
    if (item.key === 'badge-row') return <View style={sharedStyles.gridOuter}><ProfileBadgeGridRow badges={item.items} columns={columns} /></View>
    if (item.key === 'prescription-row') return <View style={sharedStyles.gridOuter}><PrescriptionGridRow records={item.items} columns={columns} uid={profile?.uid} nickname={profile?.nickname} avatarUrl={profile?.avatarUrl} onOpen={(record) => router.push({ pathname: '/prescription-detail', params: { date: record.dateKey } })} /></View>
    if (item.key === 'empty') return <View style={sharedStyles.compactEmpty}><EmptyView message={item.message} /></View>
    if (item.key === 'inline-loading' || item.key === 'loading-more') return <View style={sharedStyles.inlineLoader}><ActivityIndicator color={theme.colors.accent} size="small" /><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{item.key === 'loading-more' ? '继续加载' : item.message}</Text></View>
    if (item.key === 'error') return <View style={sharedStyles.compactError}><ErrorView title="内容加载失败" message={item.message} onRetry={() => void loadContent(item.contentId)} /></View>
    return null
  }, [columns, content, loadContent, museumSections, openMuseumCollection, profile?.uid, profile?.nickname, profile?.avatarUrl, router, theme.colors.accent, theme.colors.textMuted])

  useEffect(() => {
    if (pagerWidth !== windowWidth) {
      setPagerWidth(windowWidth)
      pagerRef.current?.scrollTo({ x: currentPageRef.current * windowWidth, animated: false })
    }
  }, [pagerWidth, windowWidth])

  if (!profileMatchesCurrentTarget && (profileLoading || (!profileError && !notFound))) return <Screen edges={showBack ? ['top', 'bottom'] : ['top']}><ProfileSkeleton coverHeight={coverHeight} /></Screen>
  if (!profileMatchesCurrentTarget && profileError) return <Screen edges={showBack ? ['top', 'bottom'] : ['top']}><ErrorView title="加载失败" message={profileError} onRetry={() => void loadProfile()} /></Screen>
  if (notFound || !profileMatchesCurrentTarget || !profile) return <Screen edges={showBack ? ['top', 'bottom'] : ['top']}><ErrorView title="用户不存在" message="这个用户可能已注销或不再公开。" /></Screen>

  return (
    <Screen edges={showBack ? ['top', 'bottom'] : ['top']}>
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <ProfileHero profile={profile} showBack={showBack} onBack={() => router.back()} onMenu={openMenu} onAvatarPress={isSelf && profileMatchesCurrentTarget ? openAvatarActions : undefined} onScan={openScanActions} onFollowing={() => openConnections('following')} onFollowers={() => openConnections('followers')} relationActions={!isSelf && profile.relationshipState && profile.relationshipState !== 'BLOCKED' ? <ProfileRelationActions inHero state={profile.relationshipState} loading={relationshipLoading} canMessage={profile.canMessage} onMessage={() => void openMessage()} onFollow={() => void mutateRelationship('follow')} onUnfollow={requestUnfollow} remarkTarget={{uid:profile.uid,userId:profile.id}} /> : undefined} />
        <View>
          {relationshipError ? <View style={sharedStyles.relationshipError}><Text style={[sharedStyles.relationshipErrorText, { color: theme.colors.textMuted }]}>{relationshipError}</Text><Pressable accessibilityRole="button" accessibilityLabel="重试加载关系" hitSlop={6} onPress={() => void loadSocial(profile)}><Text style={[sharedStyles.relationshipRetry, { color: theme.colors.accent }]}>重试</Text></Pressable></View> : null}
        </View>
        <ProfileTabs isSelf={isSelf} activeTab={activeTab} progress={pagerX} pageWidth={pagerWidth} onSelect={selectTopTab} />
        <Animated.ScrollView
          ref={pagerRef as never}
          accessibilityLabel="个人主页页面切换"
          contentContainerStyle={{ flexGrow: 1 }}
          decelerationRate="fast"
          horizontal
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          onLayout={(event) => {
            const width = event.nativeEvent.layout.width
            if (width > 0 && width !== pagerWidth) setPagerWidth(width)
          }}
          onMomentumScrollEnd={onPagerSettled}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: pagerX } } }], { useNativeDriver: true })}
          onScrollBeginDrag={stopLiveMedia}
          pagingEnabled
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          testID="profile-top-pager"
        >
          <View style={{ width: pagerWidth, flex: 1 }} testID="profile-posts-page">
            <FlatList
              onScrollBeginDrag={stopLiveMedia}
              data={postRows}
              keyExtractor={(item, index) => `${item.key}-${'group' in item ? item.group.id : index}-${index}`}
              nestedScrollEnabled
              onEndReached={handlePostEndReached}
              onEndReachedThreshold={0.45}
              onRefresh={() => void loadProfile(true)}
              refreshing={refreshing}
              renderItem={renderPostRow}
              showsVerticalScrollIndicator={false}
              testID="profile-posts-list"
              windowSize={7}
            />
          </View>
          <View style={{ width: pagerWidth, flex: 1 }} testID="profile-museum-page">
            <FlatList
              onScrollBeginDrag={stopLiveMedia}
              data={museumRows}
              keyExtractor={(item, index) => `${item.key}-${'collection' in item ? item.collection : index}-${index}`}
              nestedScrollEnabled
              onEndReached={handleMuseumEndReached}
              onEndReachedThreshold={0.5}
              onRefresh={() => void loadProfile(true)}
              refreshing={refreshing}
              renderItem={renderMuseumRow}
              showsVerticalScrollIndicator={false}
              testID="profile-museum-list"
              windowSize={7}
            />
          </View>
        </Animated.ScrollView>
      </View>
      <ProfilePopover visible={menuVisible} anchor={menuAnchor} onClose={() => setMenuVisible(false)} onShare={shareProfile} onEditProfile={isSelf ? openProfileEdit : undefined} onSettings={isSelf ? openProfileSettings : undefined} onSwitchAccount={isSelf ? openAccountSwitcher : undefined} />
      {isSelf ? <AccountSwitcherSheet visible={accountSwitcherVisible} onClose={() => setAccountSwitcherVisible(false)} /> : null}
      <ProfilePostCollectionEditor editor={editor} onClose={() => setEditor(null)} onSave={(name) => void saveCollection(name)} />
    </Screen>
  )
}

const sharedStyles = {
  gridOuter: { paddingHorizontal: 8 },
  gridRow: { flexDirection: 'row' as const, gap: 4 },
  gridCell: { flex: 1, minWidth: 0 },
  compactEmpty: { minHeight: 112, justifyContent: 'center' as const, paddingHorizontal: 8 },
  compactError: { paddingHorizontal: 12, paddingVertical: 8 },
  inlineLoader: { minHeight: 64, flexDirection: 'row' as const, justifyContent: 'center' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 16 },
  bio: { marginTop: 14, marginBottom: 12, fontSize: 15, lineHeight: 23 },
  relationshipError: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, paddingHorizontal: 16, paddingBottom: 6, minHeight: 28 },
  relationshipErrorText: { fontSize: 12 },
  relationshipRetry: { fontSize: 12, fontWeight: '700' as const, paddingVertical: 4 },
}

const v7Styles = {
  qrScrim: { flex: 1, justifyContent: 'center' as const, paddingHorizontal: 24, paddingVertical: 24 },
  avatarActionSheet: { alignSelf: 'center' as const, width: '78%' as const, maxWidth: 280, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, overflow: 'hidden' as const },
  avatarAction: { minHeight: 46, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 12, paddingVertical: 8 },
  avatarActionTitle: { fontSize: 15, lineHeight: 21, fontWeight: '600' as const, textAlign: 'center' as const },
  qrActionSheet: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 18, paddingTop: 18, overflow: 'hidden' as const },
  qrSheetTitle: { textAlign: 'center' as const, fontSize: 17, fontWeight: '700' as const, paddingBottom: 16 },
  qrAction: { minHeight: 64, justifyContent: 'center' as const, gap: 4, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  qrActionTitle: { fontSize: 15, fontWeight: '600' as const },
  qrActionDescription: { fontSize: 12 },
  qrCancel: { minHeight: 50, alignItems: 'center' as const, justifyContent: 'center' as const, borderTopWidth: StyleSheet.hairlineWidth },
  myQrCard: { alignItems: 'center' as const, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingHorizontal: 22, paddingTop: 30, paddingBottom: 26 },
  myQrClose: { position: 'absolute' as const, top: 8, right: 12, width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const, zIndex: 1 },
  myQrName: { maxWidth: '100%' as const, fontSize: 18, fontWeight: '700' as const },
  myQrUid: { fontSize: 13, marginBottom: 8 },
  myQrCaption: { fontSize: 13, marginTop: 4 },
  favoritePrivacy: { minHeight: 40, paddingHorizontal: 14, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent' },
  groupDetailHeader: { minHeight: 54, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: 12 },
  groupDetailName: { fontSize: 14, lineHeight: 19, fontWeight: '700' as const },
  smallAction: { minHeight: 40, justifyContent: 'center' as const, paddingHorizontal: 5 },
}
