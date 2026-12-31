import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Image,
  LayoutAnimation,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import Svg, { Circle, Path } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError, apiClient } from '@/src/api/client'
import { badgesApi } from '@/src/api/badges'
import { profileApi, type ProfilePostCollection } from '@/src/api/profile'
import { phase4Api, profileFromRecord } from '@/src/api/phase4'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { ProfileFriendRemarkAction } from '@/src/components/ProfileFriendRemarkAction'
import { BadgeImage } from '@/src/components/BadgeImage'
import { LiveMedia, stopLiveMedia } from '@/src/components/LiveMedia'
import { livePhotoId } from '@/src/lib/live-media'
import { scopedPostCoverSource } from '@/src/lib/post-cover'
import { ScopedPostCoverImage } from '@/src/components/ScopedPostCoverImage'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { formatPublicUid } from '@/src/lib/user-identity'
import { shareGlobalTarget } from '@/src/lib/global-share-native'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { logQaDiagnostic } from '@/src/lib/qa-diagnostics'
import {
  classifyProfileLoadFailure,
  profileCollectionSections,
  profileBadgesFromCollection,
  profileHeroHeight,
  profileGridRows,
  profileRelationPresentation,
  profileRelationStateFromResponse,
  profileTabs,
  profileWallColumnCount,
  profileWallRowAspectRatio,
  profileTileFromModuleItem,
  profileTileFromPost,
  PROFILE_COLLECTION_REGISTRY,
  PROFILE_POST_SECTIONS,
  resolveProfileInternalId,
  type ProfileCollectionId,
  type ProfileContentId,
  type ProfilePostSectionId,
  type ProfileBadgeTile,
  type ProfileCollectionDefinition,
  type ProfileRelationState,
  type ProfileTabId,
  type ProfileWallTile,
} from '@/src/lib/profile-view-model'
import type { CloudDraft, MobileProfile } from '@/src/types/phase4'
import type { PrescriptionHistoryRecord } from '@/src/types/phase5'
import { PrescriptionThumbnail } from '@/src/components/PrescriptionSleeve'
import { PRESCRIPTION_DESIGN_CANVAS } from '@/src/lib/prescription-design'
import { prescriptionHistoryRecordToDraw } from '@/src/lib/prescription-history-draw'
import { useAppTheme } from '@/src/theme'

export type ProfileUiData = MobileProfile & {
  followerCount?: number
  followingCount?: number
  relationshipState?: ProfileRelationState
}

export type TabContent = {
  status: 'idle' | 'loading' | 'loaded' | 'error'
  tiles: ProfileWallTile[]
  badges: ProfileBadgeTile[]
  prescriptions: PrescriptionHistoryRecord[]
  draft: CloudDraft | null
  total?: number
  previewOnly?: boolean
  page: number
  hasMore: boolean
  error: string | null
}

type ProfileSection =
  | { key: 'hero' | 'relationship' | 'tabs' | 'secondary' | 'museum' | 'loading' | 'inline-loading' }
  | { key: 'collection-title'; title: string; collection: ProfileCollectionId }
  | { key: 'group-title'; group: ProfilePostCollection }
  | { key: 'group-list' }
  | { key: 'post-row'; items: ProfileWallTile[]; aspectRatio: number }
  | { key: 'badge-row'; items: ProfileBadgeTile[] }
  | { key: 'prescription-row'; items: PrescriptionHistoryRecord[] }
  | { key: 'draft'; draft: CloudDraft | null }
  | { key: 'empty'; message: string }
  | { key: 'error'; message: string; contentId: ProfileContentId }
  | { key: 'loading-more' }
export type ProfileMenuAnchor = { x: number; y: number; width: number; height: number }
export type ProfilePostCollectionPreview = ProfilePostCollection & { preview: ProfileWallTile | null }
export type ProfileCollectionEditor = { group?: ProfilePostCollection; initialName: string }

export const TAB_LABELS: Record<ProfileTabId, string> = {
  works: '作品',
  collections: '收藏馆',
}

export type ProfileIcon = { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }

export const ICON: Record<'back' | 'video' | 'share' | 'settings' | 'edit', ProfileIcon> = {
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  video: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
}

function emptyTab(): TabContent {
  return { status: 'idle', tiles: [], badges: [], prescriptions: [], draft: null, page: 0, hasMore: false, error: null }
}

function emptyTabContent(): Record<ProfileContentId, TabContent> {
  return {
    published: emptyTab(),
    history: { ...emptyTab(), status: 'loaded' },
    favorites: emptyTab(),
    drafts: emptyTab(),
    badges: emptyTab(),
    prescriptions: emptyTab(),
    salon: emptyTab(),
    beethoven: emptyTab(),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function countOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

export function normalizeProfileRecord(record: Record<string, unknown>, fallbackInternalId?: string | null): ProfileUiData {
  const nested = isRecord(record.profile) ? record.profile : isRecord(record.Profile) ? record.Profile : {}
  const counts = isRecord(record._count) ? record._count : isRecord(nested._count) ? nested._count : {}
  const profile = profileFromRecord(record)
  return {
    ...profile,
    id: resolveProfileInternalId(record, fallbackInternalId),
    backgroundUrl: textOrNull(record.backgroundUrl) || textOrNull(nested.backgroundUrl),
    bio: textOrNull(record.bio) || textOrNull(nested.bio) || profile.bio || null,
    displayName: textOrNull(record.displayName) || textOrNull(nested.displayName) || profile.displayName || null,
    followerCount: countOrUndefined(counts.followers),
    followingCount: countOrUndefined(counts.following),
  }
}

export function responseTotal(response: unknown): number | undefined {
  if (!isRecord(response)) return undefined
  if (typeof response.total === 'number' && Number.isFinite(response.total) && response.total >= 0) return response.total
  const pagination = isRecord(response.pagination) ? response.pagination : null
  return pagination && typeof pagination.total === 'number' && Number.isFinite(pagination.total) && pagination.total >= 0
    ? pagination.total
    : undefined
}

async function hydrateWallTiles(records: Record<string, unknown>[], tab: 'posts' | 'favorites', limit?: number): Promise<ProfileWallTile[]> {
  const targets = records.flatMap((record) => {
    const target = profileTileFromModuleItem(record, tab)
    return target ? [target] : []
  })
  const limitedTargets = limit === undefined ? targets : targets.slice(0, limit)
  const resolved: (ProfileWallTile | null)[] = Array.from({ length: limitedTargets.length }, () => null)
  let nextIndex = 0
  const worker = async () => {
    while (nextIndex < limitedTargets.length) {
      const index = nextIndex
      nextIndex += 1
      const target = limitedTargets[index]
      try {
        const response = await profileApi.postDetail(target.postId)
        resolved[index] = profileTileFromPost(target.postId, response.post)
      } catch {
        // Expired/private posts do not prevent other tiles from rendering.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, limitedTargets.length) }, () => worker()))
  return resolved.filter((tile): tile is ProfileWallTile => tile !== null)
}

export function ProfileSkeleton({ coverHeight }: { coverHeight: number }) {
  const theme = useAppTheme()
  return (
    <View accessibilityLabel="正在加载个人主页" style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={{ height: coverHeight, backgroundColor: theme.colors.surfaceMuted, justifyContent: 'flex-end', padding: theme.spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: theme.colors.border }} />
          <View style={{ gap: theme.spacing.sm }}>
            <View style={{ width: 126, height: 16, backgroundColor: theme.colors.border, borderRadius: theme.radius.small }} />
            <View style={{ width: 72, height: 12, backgroundColor: theme.colors.border, borderRadius: theme.radius.small }} />
          </View>
        </View>
      </View>
      <View style={{ height: 64, justifyContent: 'center', paddingHorizontal: theme.spacing.lg, gap: theme.spacing.sm }}>
        <View style={{ width: 150, height: 15, backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.small }} />
        <View style={{ width: 220, height: 11, backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.small }} />
      </View>
      <View style={{ height: 48, flexDirection: 'row', gap: theme.spacing.md, paddingHorizontal: theme.spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border }}>
        {[0, 1].map((item) => <View key={item} style={{ flex: 1, maxWidth: 148, height: 18, marginTop: 14, backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.small }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, padding: theme.spacing.md }}>
        <View style={{ flex: 1, height: 156, backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.image }} />
        <View style={{ flex: 1, height: 112, backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.image }} />
      </View>
    </View>
  )
}

export function ProfileHero({
  profile,
  showBack,
  onBack,
  onMenu,
  onScan,
  onFollowing,
  onFollowers,
  onAvatarPress,
  relationActions,
}: {
  profile: ProfileUiData
  showBack: boolean
  onBack: () => void
  onMenu: (anchor: ProfileMenuAnchor) => void
  onScan: () => void
  onFollowing: () => void
  onFollowers: () => void
  onAvatarPress?: () => void
  relationActions?: ReactNode
}) {
  const theme = useAppTheme()
  const [backgroundFailed, setBackgroundFailed] = useState(false)
  const [bioMeasuredHeight, setBioMeasuredHeight] = useState(0)
  const menuButtonRef = useRef<View>(null)
  const { width } = useWindowDimensions()
  const backgroundUri = backgroundFailed ? null : resolveMediaUrl(profile.backgroundUrl)
  const displayName = profile.displayName || profile.nickname
  const hasCover = Boolean(backgroundUri)
  const nameColor = hasCover ? theme.colors.mediaOverlayText : theme.colors.text
  const uidColor = hasCover ? theme.colors.mediaOverlayMuted : theme.colors.textMuted
  const textShadow = hasCover ? styles.coverTextShadow : undefined
  const bio = profile.bio?.trim() || ''
  const heroHeight = profileHeroHeight(width, hasCover) + (bio ? 16 + bioMeasuredHeight : 0) + (!hasCover && relationActions ? 38 : 0)

  useEffect(() => setBackgroundFailed(false), [profile.backgroundUrl])

  return (
    <View style={[styles.hero, { height: heroHeight, backgroundColor: theme.colors.surfaceMuted }]}>
      {backgroundUri ? (
        <Image
          accessibilityLabel={`${displayName}的个人背景`}
          onError={() => setBackgroundFailed(true)}
          resizeMode="cover"
          source={{ uri: backgroundUri }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {hasCover ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.heroScrim]} /> : null}
      <View style={styles.heroTopBar}>
        {showBack ? (
          <Pressable accessibilityLabel="返回" accessibilityRole="button" hitSlop={8} onPress={onBack} style={[styles.heroIconButton, { borderRadius: theme.radius.control, backgroundColor: hasCover ? 'rgba(0, 0, 0, 0.34)' : theme.colors.surface, borderColor: hasCover ? 'transparent' : theme.colors.border }]}>
            <View style={styles.heroIconSlot}><SymbolView name={ICON.back} tintColor={nameColor} size={20} /></View>
          </Pressable>
        ) : <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.heroIconSpacer} />}
        <View style={{ flex: 1 }} />
        <View style={styles.heroActions}>
          <Pressable accessibilityLabel="二维码与扫一扫" accessibilityRole="button" hitSlop={0} onPress={onScan} style={styles.heroActionHitbox} testID="profile-scan-button">
            <Svg accessibilityElementsHidden width={24} height={24} viewBox="0 0 24 24">
              <Path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4M8 8h3v3H8zM13 8h3M13 11h3M8 13h3v3H8zM13 14v2" fill="none" stroke={nameColor} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} />
            </Svg>
          </Pressable>
          <Pressable
            ref={menuButtonRef}
            accessibilityLabel="个人主页菜单"
            accessibilityRole="button"
            hitSlop={0}
            onPress={() => menuButtonRef.current?.measureInWindow((x, y, width, height) => onMenu({ x, y, width, height }))}
            style={styles.heroMenuHitbox}
            testID="profile-menu-hitbox"
          >
            <View testID="profile-menu-icon-slot" style={styles.heroIconSlot}>
              <Svg accessibilityElementsHidden width={24} height={24} viewBox="0 0 24 24">
                {[5, 12, 19].map((x) => <Circle key={x} cx={x} cy={12} r={1.65} fill={nameColor} stroke={hasCover ? 'rgba(0, 0, 0, 0.48)' : 'transparent'} strokeWidth={hasCover ? 0.65 : 0} />)}
              </Svg>
            </View>
          </Pressable>
        </View>
      </View>
      <View style={styles.heroIdentityBlock}>
        <View style={styles.identityRow}>
          {onAvatarPress ? <Pressable accessibilityRole="button" accessibilityLabel="头像操作" onPress={onAvatarPress}
            style={[styles.avatarFrame, { borderColor: hasCover ? theme.colors.mediaOverlayMuted : theme.colors.border }]} testID="profile-avatar-actions">
            <Avatar uid={profile.uid} uri={profile.avatarUrl} label={displayName} size={58} />
          </Pressable> : <View style={[styles.avatarFrame, { borderColor: hasCover ? theme.colors.mediaOverlayMuted : theme.colors.border }]}>
            <Avatar uid={profile.uid} uri={profile.avatarUrl} label={displayName} size={58} />
          </View>}
          <View style={[styles.identityText, styles.identityTextLowered]} testID="profile-identity-text">
            <Text accessibilityRole="header" numberOfLines={1} style={[styles.identityName, textShadow, { color: nameColor }]}>{displayName}</Text>
            <Text style={[styles.identityUid, textShadow, { color: uidColor }]}>UID {formatPublicUid(profile.uid)}</Text>
            {profile.ipRegion ? <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.identityIp, textShadow, { color: uidColor }]} testID="profile-hero-ip-region">IP属地 · {profile.ipRegion}</Text> : null}
            {profile.followingCount !== undefined || profile.followerCount !== undefined ? (
              <View style={styles.heroMetrics} testID="profile-hero-metrics">
                {profile.followingCount !== undefined ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`关注 ${profile.followingCount}`} hitSlop={4} onPress={onFollowing} style={styles.heroMetricItem} testID="profile-following-count">
                    <Text style={[styles.heroMetricValue, textShadow, { color: nameColor }]}>{profile.followingCount}</Text>
                    <Text style={[styles.heroMetricLabel, textShadow, { color: uidColor }]}>关注</Text>
                  </Pressable>
                ) : null}
                {profile.followingCount !== undefined && profile.followerCount !== undefined ? <View style={[styles.heroMetricDivider, { backgroundColor: hasCover ? theme.colors.mediaOverlayMuted : theme.colors.border }]} /> : null}
                {profile.followerCount !== undefined ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`粉丝 ${profile.followerCount}`} hitSlop={4} onPress={onFollowers} style={styles.heroMetricItem} testID="profile-follower-count">
                    <Text style={[styles.heroMetricValue, textShadow, { color: nameColor }]}>{profile.followerCount}</Text>
                    <Text style={[styles.heroMetricLabel, textShadow, { color: uidColor }]}>粉丝</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
        {bio ? <Text accessibilityLabel="个人简介" numberOfLines={3} ellipsizeMode="tail" onLayout={(event) => {
          const nextHeight = event.nativeEvent.layout.height
          setBioMeasuredHeight((current) => Math.abs(current - nextHeight) > 0.5 ? nextHeight : current)
        }} style={[styles.heroBio, textShadow, { color: nameColor }]} testID="profile-hero-bio">{bio}</Text> : null}
        {relationActions ? <View style={styles.heroRelationSlot} testID="profile-hero-relation-slot">{relationActions}</View> : null}
      </View>
    </View>
  )
}

export function ProfileRelationActions({
  state,
  loading,
  canMessage,
  onFollow,
  onUnfollow,
  onMessage,
  remarkTarget,
  inHero = false,
}: {
  state: ProfileRelationState | undefined
  loading: boolean
  canMessage?: boolean
  onFollow: () => void
  onUnfollow: () => void
  onMessage?: () => void
  remarkTarget?: { uid:number; userId:string }
  inHero?: boolean
}) {
  const theme = useAppTheme()
  if (!state || state === 'SELF' || state === 'BLOCKED') return null
  const presentation = profileRelationPresentation(state)
  const action = state === 'NONE' || state === 'FOLLOWED_BY' ? onFollow : onUnfollow
  const label = presentation.primaryLabel
  const compact = state === 'MUTUAL' && Boolean(remarkTarget)
  const heroColors = inHero ? { color: theme.colors.mediaOverlayText, borderColor: 'rgba(255,255,255,0.64)', backgroundColor: 'rgba(0,0,0,0.46)' } : null
  if (!label) return null

  return (
    <View style={[styles.relationActions, inHero && styles.heroRelationActions]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={state === 'FOLLOWING' || state === 'MUTUAL' ? '取消关注' : label}
        accessibilityHint={state === 'FOLLOWING' || state === 'MUTUAL' ? '将取消对该用户的关注' : undefined}
        disabled={loading}
        hitSlop={6}
        onPress={action}
        style={[styles.relationButton, compact && styles.relationButtonCompact, { borderColor: state === 'NONE' || state === 'FOLLOWED_BY' ? theme.colors.accent : theme.colors.border, opacity: loading ? 0.55 : 1 }, inHero && styles.heroRelationButton, heroColors && { borderColor: heroColors.borderColor, backgroundColor: heroColors.backgroundColor }]}
      >
        {loading && !inHero ? <ActivityIndicator color={theme.colors.accent} size="small" /> : <Text style={{ color: heroColors?.color || (state === 'NONE' || state === 'FOLLOWED_BY' ? theme.colors.accent : theme.colors.text), fontSize: inHero ? 12 : undefined }}>{label}</Text>}
      </Pressable>
      {canMessage && onMessage ? (
        <Pressable accessibilityRole="button" accessibilityLabel="发送私信" disabled={loading} onPress={onMessage} style={[styles.relationButton, compact && styles.relationButtonCompact, { borderColor: theme.colors.border, opacity: loading ? 0.55 : 1 }, inHero && styles.heroRelationButton, heroColors && { borderColor: heroColors.borderColor, backgroundColor: heroColors.backgroundColor }]} testID="profile-open-message">
          <Text style={{ color: heroColors?.color || theme.colors.text, fontSize: inHero ? 12 : undefined }}>私信</Text>
        </Pressable>
      ) : null}
      {state === 'MUTUAL' && remarkTarget ? <ProfileFriendRemarkAction {...remarkTarget} disabled={loading} inHero={inHero}/> : null}
    </View>
  )
}

export function ProfileTabs({ isSelf, activeTab, progress, pageWidth, onSelect }: { isSelf: boolean; activeTab: ProfileTabId; progress?: Animated.Value; pageWidth?: number; onSelect: (tab: ProfileTabId) => void }) {
  const theme = useAppTheme()
  const { width } = useWindowDimensions()
  const indicatorWidth = Math.min(128, width * 0.32)
  const indicatorLeft = (width / 2 - indicatorWidth) / 2
  const indicatorX = progress?.interpolate({ inputRange: [0, pageWidth || width], outputRange: [0, width / 2], extrapolate: 'clamp' }) || 0
  return (
    <View style={[styles.tabs, { backgroundColor: theme.colors.background, borderBottomColor: theme.colors.border }]} testID="profile-main-tabs">
      {profileTabs(isSelf).map((tab) => {
        const selected = activeTab === tab
        return (
          <Pressable
            key={tab}
            accessibilityLabel={TAB_LABELS[tab]}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            hitSlop={4}
            onPress={() => onSelect(tab)}
            style={styles.tab}
          >
            <Text numberOfLines={1} style={[styles.tabLabel, { color: selected ? theme.colors.accent : theme.colors.textMuted }]}>{TAB_LABELS[tab]}</Text>
          </Pressable>
        )
      })}
      <Animated.View style={[styles.tabIndicator, { left: indicatorLeft, width: indicatorWidth, backgroundColor: theme.colors.accent, transform: [{ translateX: indicatorX }] }]} testID="profile-pager-indicator" />
    </View>
  )
}

export function ProfilePostSecondaryMenu({ active, onSelect, onHistory = () => undefined }: { active: ProfilePostSectionId | null; onSelect: (section: 'groups' | 'favorites') => void; onHistory?: (anchor: ProfileMenuAnchor | null) => void }) {
  const theme = useAppTheme()
  const historyAnchor = useRef<View>(null)
  const measuredHistoryAnchor = useRef<ProfileMenuAnchor | null>(null)
  const measureHistoryAnchor = () => historyAnchor.current?.measureInWindow((x, y, width, height) => {
    if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
      measuredHistoryAnchor.current = { x, y, width, height }
      logQaDiagnostic('SOURCE_RECT_MEASURED', measuredHistoryAnchor.current)
      logQaDiagnostic('HISTORY_SOURCE_RECT_MEASURED', measuredHistoryAnchor.current)
    }
  })
  return (
    <View accessibilityLabel="作品操作" style={[styles.secondaryMenu, { borderBottomColor: theme.colors.border }]} testID="profile-post-actions">
      {PROFILE_POST_SECTIONS.map((section) => {
        const selected = active === section.id
        return (
          section.id === 'history' ? (
            <Pressable key={section.id} ref={historyAnchor} collapsable={false} accessibilityRole="button" accessibilityLabel="浏览历史" hitSlop={7} onLayout={measureHistoryAnchor} onPressIn={measureHistoryAnchor} onPress={() => {
              logQaDiagnostic('HISTORY_PRESS', { sourceRectAvailable: Boolean(measuredHistoryAnchor.current), sourceRect: measuredHistoryAnchor.current })
              onHistory(measuredHistoryAnchor.current)
            }} style={({ pressed }) => [styles.secondaryAction, styles.secondaryActionInner, { opacity: pressed ? 0.7 : 1 }]}>
              <Text style={{ color: theme.colors.textMuted, fontSize: 13, fontWeight: '500' }}>{section.label}</Text>
            </Pressable>
          ) : (
              <Pressable key={section.id} accessibilityRole="button" accessibilityLabel={section.label} accessibilityState={{ selected }} hitSlop={7} onPress={() => onSelect(section.id as 'groups' | 'favorites')} style={styles.secondaryAction}>
              <Text style={{ color: selected ? theme.colors.accent : theme.colors.textMuted, fontSize: 13, fontWeight: selected ? '700' : '500' }}>{section.label}</Text>
              {selected ? <View style={[styles.secondaryIndicator, { backgroundColor: theme.colors.accent }]} /> : null}
            </Pressable>
          )
        )
      })}
    </View>
  )
}

export function ProfileWallTileView({ tile, aspectRatio, onPress, onLongPress }: { tile: ProfileWallTile; aspectRatio: number; onPress: () => void; onLongPress?: () => void }) {
  const theme = useAppTheme()
  const { sessionGeneration } = useAuth()
  const [index, setIndex] = useState(0)
  const [opacity] = useState(() => new Animated.Value(0))
  const candidates = tile.coverCandidates || [tile.uri]
  const raw = candidates[index]
  const source = scopedPostCoverSource(raw ?? null, sessionGeneration, apiClient.getAccessToken(), apiClient.getProtectedMediaHeaders())
  const uri = source?.uri

  useEffect(() => {
    setIndex(0)
    opacity.setValue(0)
  }, [opacity, tile.uri, sessionGeneration])

  return (
    <View style={[styles.mediaTile, { aspectRatio, backgroundColor: theme.colors.surfaceMuted, borderRadius: 5 }]}>
      <Pressable accessibilityLabel={onLongPress ? '打开帖子，长按可从合集移除' : '打开作品'} accessibilityRole="button" hitSlop={3} onLongPress={onLongPress} delayLongPress={480} onPress={onPress} style={StyleSheet.absoluteFill}>
      {raw && livePhotoId(raw) ? <LiveMedia key={sessionGeneration + ':' + raw} cover={raw} onOpen={onPress} onLongPress={onLongPress} onCoverError={() => setIndex(current => current === index ? current + 1 : current)} style={StyleSheet.absoluteFill} /> : source ? (
        <Animated.Image
          key={sessionGeneration + ':' + uri}
          onError={() => setIndex(current => current === index ? current + 1 : current)}
          onLoad={() => Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start()}
          resizeMethod="resize"
          resizeMode="cover"
          source={[source]}
          style={[StyleSheet.absoluteFill, { opacity }]}
        />
      ) : <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.surfaceMuted }]} />}
      {tile.isMultiImage ? (
        <View accessibilityLabel="多图帖子" style={styles.multiImageMark}>
          <View style={[styles.multiImageBack, { borderColor: theme.colors.surface }]} />
          <View style={[styles.multiImageFront, { borderColor: theme.colors.surface }]} />
        </View>
      ) : null}
      {tile.isVideo ? <View style={[styles.videoMark, { backgroundColor: theme.colors.overlay }]}><SymbolView name={ICON.video} tintColor={theme.colors.surface} size={19} /></View> : null}
      {tile.isPinned || tile.isFeatured ? <View style={{ position: 'absolute', top: 5, left: 5, flexDirection: 'row', gap: 3 }}>{tile.isPinned ? <Text style={{ color: theme.colors.accent, backgroundColor: theme.colors.accentSoft, paddingHorizontal: 4, paddingVertical: 2, fontSize: 9 }}>置顶</Text> : null}{tile.isFeatured ? <Text style={{ color: theme.colors.accent, backgroundColor: theme.colors.accentSoft, paddingHorizontal: 4, paddingVertical: 2, fontSize: 9 }}>精华</Text> : null}</View> : null}
      </Pressable>
    </View>
  )
}

export function ProfilePostGridRow({ items, aspectRatio, columns, onOpen, onRemove }: { items: ProfileWallTile[]; aspectRatio: number; columns: 3 | 4; onOpen: (postId: string) => void; onRemove?: (postId: string) => void }) {
  return (
    <View accessibilityLabel="帖子档案墙" style={styles.gridRow}>
      {items.map((tile) => <View key={tile.postId} style={styles.gridCell}><ProfileWallTileView tile={tile} aspectRatio={aspectRatio} onPress={() => onOpen(tile.postId)} onLongPress={onRemove ? () => onRemove(tile.postId) : undefined} /></View>)}
      {items.length < columns ? Array.from({ length: columns - items.length }, (_, index) => <View key={`empty-${index}`} style={styles.gridCell} />) : null}
    </View>
  )
}

export function ProfilePostCollectionList({
  groups,
  status,
  onOpen,
  onCreate,
  onRename,
  onDelete,
  onRetry,
}: {
  groups: ProfilePostCollectionPreview[]
  status: 'idle' | 'loading' | 'loaded' | 'error'
  onOpen: (group: ProfilePostCollection) => void
  onCreate: () => void
  onRename: (group: ProfilePostCollection) => void
  onDelete: (group: ProfilePostCollection) => void
  onRetry: () => void
}) {
  const theme = useAppTheme()
  const noun = '合集'
  return (
    <View accessibilityLabel={`${noun}列表`} style={styles.collectionList} testID="own-post-collections">
      <Pressable accessibilityRole="button" accessibilityLabel={`新建${noun}`} onPress={onCreate} style={styles.createCollectionAction}>
        <Text style={{ color: theme.colors.accent, fontSize: 13, fontWeight: '700' }}>＋ 新建{noun}</Text>
      </Pressable>
      {status === 'loading' ? <View style={styles.inlineLoader}><ActivityIndicator color={theme.colors.accent} size="small" /><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>正在读取</Text></View> : null}
      {status === 'error' ? <View style={styles.compactEmpty}><ErrorView title={`${noun}暂时无法加载`} message="服务暂时不可用，请稍后重试。" onRetry={onRetry} /></View> : null}
      {status === 'loaded' && !groups.length ? <View style={styles.compactEmpty}><EmptyView message="还没有合集" /></View> : null}
      {groups.map((group) => (
        <View key={group.id} style={[styles.collectionRow, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`打开${group.name}，${group.itemCount} 个帖子`} onPress={() => onOpen(group)} style={styles.collectionRowMain}>
            {group.preview ? <ScopedPostCoverImage uri={group.preview.uri} resizeMode="cover" resizeMethod="resize" style={[styles.collectionPreview, { backgroundColor: theme.colors.surfaceMuted }]} /> : <View style={[styles.collectionPreview, { backgroundColor: theme.colors.surfaceMuted }]} />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[styles.collectionName, { color: theme.colors.text }]}>{group.name}</Text>
              <Text style={[styles.collectionCount, { color: theme.colors.textMuted }]}>{group.itemCount} 个帖子</Text>
            </View>
            <Text style={{ color: theme.colors.textMuted, fontSize: 20 }}>›</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`重命名${group.name}`} hitSlop={5} onPress={() => onRename(group)} style={styles.collectionManageAction}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>重命名</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`删除${group.name}`} hitSlop={5} onPress={() => onDelete(group)} style={styles.collectionManageAction}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>删除</Text></Pressable>
        </View>
      ))}
    </View>
  )
}

export function ProfilePublicLibraries({
  groups,
  favoritesCount,
  status,
  onOpenGroup,
  onOpenFavorites,
  onRetry,
}: {
  groups: ProfilePostCollectionPreview[]
  favoritesCount: number
  status: 'idle' | 'loading' | 'loaded' | 'error'
  onOpenGroup: (group: ProfilePostCollection) => void
  onOpenFavorites: () => void
  onRetry: () => void
}) {
  const theme = useAppTheme()
  const visibleGroups = groups.filter((group) => group.itemCount > 0)
  if (status === 'idle' || status === 'loading') return null
  if (status === 'error' && !visibleGroups.length && favoritesCount <= 0) {
    return <View style={styles.compactEmpty}><ErrorView title="公开内容暂时无法加载" message="服务暂时不可用，请稍后重试。" onRetry={onRetry} /></View>
  }
  if (status === 'loaded' && !visibleGroups.length && favoritesCount <= 0) return null
  return (
    <View accessibilityLabel="公开作品集" style={styles.publicLibraries} testID="profile-public-libraries">
      {status === 'error' ? <View style={styles.inlineLoader}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>部分公开内容暂时无法加载</Text><Pressable accessibilityRole="button" onPress={onRetry}><Text style={{ color: theme.colors.accent, fontSize: 12 }}>重试</Text></Pressable></View> : null}
      {visibleGroups.map((group) => (
        <Pressable key={group.id} accessibilityRole="button" accessibilityLabel={`打开公开合集：${group.name}`} onPress={() => onOpenGroup(group)} style={[styles.publicLibraryRow, { borderBottomColor: theme.colors.border }]}>
          {group.preview ? <ScopedPostCoverImage uri={group.preview.uri} resizeMode="cover" resizeMethod="resize" style={[styles.collectionPreview, { backgroundColor: theme.colors.surfaceMuted }]} /> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[styles.collectionName, { color: theme.colors.text }]}>{group.name}</Text>
            <Text style={[styles.collectionCount, { color: theme.colors.textMuted }]}>{group.itemCount} 个帖子 · 公开</Text>
          </View>
          <Text style={{ color: theme.colors.textMuted, fontSize: 20 }}>›</Text>
        </Pressable>
      ))}
      {favoritesCount > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`打开公开收藏，${favoritesCount} 个帖子`} onPress={onOpenFavorites} style={[styles.publicLibraryRow, { borderBottomColor: theme.colors.border }]}>
          <View style={[styles.publicFavoritesGlyph, { backgroundColor: theme.colors.surfaceMuted }]}><SymbolView name={{ ios: 'heart', android: 'favorite_border', web: 'favorite_border' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.accent} size={18} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[styles.collectionName, { color: theme.colors.text }]}>公开收藏</Text>
            <Text style={[styles.collectionCount, { color: theme.colors.textMuted }]}>{favoritesCount} 个帖子</Text>
          </View>
          <Text style={{ color: theme.colors.textMuted, fontSize: 20 }}>›</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

export function ProfilePostCollectionEditor({ editor, onClose, onSave }: { editor: ProfileCollectionEditor | null; onClose: () => void; onSave: (name: string) => void }) {
  const theme = useAppTheme()
  const [name, setName] = useState('')
  useEffect(() => { setName(editor?.initialName || '') }, [editor])
  if (!editor) return null
  const isRename = Boolean(editor.group)
  const label = '合集'
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible>
      <View style={styles.editorBackdrop}>
        <View style={[styles.editorPanel, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: '700' }}>{isRename ? `重命名${label}` : `新建${label}`}</Text>
          <TextInput
            accessibilityLabel={`${label}名称`}
            autoFocus
            maxLength={20}
            onChangeText={setName}
            onSubmitEditing={() => onSave(name)}
            placeholder="输入名称"
            placeholderTextColor={theme.colors.textMuted}
            returnKeyType="done"
            style={[styles.editorInput, { color: theme.colors.text, borderColor: theme.colors.border }]}
            value={name}
          />
          <View style={styles.editorActions}>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.editorAction}><Text style={{ color: theme.colors.textMuted }}>取消</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="保存合集名称" onPress={() => onSave(name)} style={styles.editorAction}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>{isRename ? '保存' : '创建'}</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

export function ProfileBadgeGridRow({ badges, columns }: { badges: ProfileBadgeTile[]; columns: 3 | 4 }) {
  const theme = useAppTheme()
  return (
    <View accessibilityLabel="勋章收藏" style={styles.badgeGridRow}>
      {badges.map((badge) => (
        <View key={badge.id} accessibilityLabel={badge.name} style={[styles.badgeItem, { flex: 1 }]}>
          <BadgeImage badge={{ name: badge.name, imageUrl: badge.imageUrl }} size={42} />
          <Text numberOfLines={2} style={[styles.badgeName, { color: theme.colors.text }]}>{badge.name}</Text>
        </View>
      ))}
      {badges.length < columns ? Array.from({ length: columns - badges.length }, (_, index) => <View key={`empty-${index}`} style={{ flex: 1 }} />) : null}
    </View>
  )
}

function PrescriptionArtworkGridItem({ record, uid, nickname, avatarUrl, onOpen }: { record: PrescriptionHistoryRecord; uid?: number | null; nickname?: string | null; avatarUrl?: string | null; onOpen: (record: PrescriptionHistoryRecord) => void }) {
  const theme = useAppTheme()
  const [width, setWidth] = useState(0)
  const draw = prescriptionHistoryRecordToDraw(record)
  const height = width / PRESCRIPTION_DESIGN_CANVAS.aspectRatio
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`打开每日处方：${record.lyric?.songTitle || record.dateKey}`} onPress={() => onOpen(record)} style={[styles.gridCell, { aspectRatio: PRESCRIPTION_DESIGN_CANVAS.aspectRatio, overflow: 'hidden', backgroundColor: theme.colors.surfaceMuted }]}>
      <View
        onLayout={(event) => {
          const nextWidth = event.nativeEvent.layout.width
          setWidth((current) => current === nextWidth ? current : nextWidth)
        }}
        style={{ width: '100%', aspectRatio: PRESCRIPTION_DESIGN_CANVAS.aspectRatio, overflow: 'hidden' }}
      >
        {width > 0 && record.lyric?.songTitle && record.lyric.text
          ? <PrescriptionThumbnail draw={draw} width={width} height={height} uid={uid} nickname={nickname} avatarUrl={avatarUrl} />
          : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8 }}><Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>处方图片暂不可用</Text></View>}
      </View>
    </Pressable>
  )
}

export function PrescriptionGridRow({ records, columns, uid, nickname, avatarUrl, onOpen }: { records: PrescriptionHistoryRecord[]; columns: 3 | 4; uid?: number | null; nickname?: string | null; avatarUrl?: string | null; onOpen: (record: PrescriptionHistoryRecord) => void }) {
  return (
    <View accessibilityLabel="处方收藏" style={styles.gridRow}>
      {records.map((record) => <PrescriptionArtworkGridItem key={record.id} record={record} uid={uid} nickname={nickname} avatarUrl={avatarUrl} onOpen={onOpen} />)}
      {records.length < columns ? Array.from({ length: columns - records.length }, (_, index) => <View key={'empty-' + index} style={[styles.gridCell, { aspectRatio: PRESCRIPTION_DESIGN_CANVAS.aspectRatio }]} />) : null}
    </View>
  )
}

function ProfileGridSkeleton({ columns }: { columns: 3 | 4 }) {
  const theme = useAppTheme()
  return <View style={styles.gridRow}>{Array.from({ length: columns }, (_, index) => <View key={index} style={[styles.gridCell, { aspectRatio: PRESCRIPTION_DESIGN_CANVAS.aspectRatio, backgroundColor: theme.colors.surfaceMuted, borderRadius: 5 }]} />)}</View>
}

export function ProfileDraftPreview({ draft, onResume }: { draft: CloudDraft | null; onResume: () => void }) {
  const theme = useAppTheme()
  if (!draft) return null
  const preview = draft.content.trim() || draft.title.trim() || '还没有正文'
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="继续编辑云端草稿" onPress={onResume} style={[styles.draftPreview, { borderBottomColor: theme.colors.border }]}>
      {draft.imageUrls[0] ? <Image resizeMethod="resize" resizeMode="cover" source={{ uri: resolveMediaUrl(draft.imageUrls[0]) || draft.imageUrls[0] }} style={[styles.draftImage, { backgroundColor: theme.colors.surfaceMuted }]} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[styles.draftTitle, { color: theme.colors.text }]}>{draft.title || '未命名草稿'}</Text>
        <Text numberOfLines={2} style={[styles.draftText, { color: theme.colors.textMuted }]}>{preview}</Text>
        <Text style={[styles.draftMeta, { color: theme.colors.textMuted }]}>{new Date(draft.updatedAt).toLocaleString('zh-CN')}</Text>
      </View>
      <Text style={{ color: theme.colors.accent, fontSize: 13 }}>继续编辑</Text>
    </Pressable>
  )
}

export function CollectionMuseum({
  sections,
  content,
  onOpen,
}: {
  sections: readonly ProfileCollectionDefinition[]
  content: Record<ProfileContentId, TabContent>
  onOpen: (id: ProfileCollectionId) => void
}) {
  const theme = useAppTheme()
  if (!sections.length) return null
  return (
    <View accessibilityLabel="收藏馆藏品分类" style={styles.museum}>
      {sections.map((section) => {
        const item = content[section.id]
        const count = item.total
        return (
          <Pressable key={section.id} accessibilityRole="button" accessibilityLabel={`打开${section.label}`} onPress={() => onOpen(section.id)} style={[styles.museumSection, { borderBottomColor: theme.colors.border }]}>
            <View style={styles.museumHeading}>
              <Text style={[styles.museumLabel, { color: theme.colors.text }]}>{section.label}</Text>
              {typeof count === 'number' ? <Text style={[styles.museumCount, { color: theme.colors.textMuted }]}>{count}</Text> : null}
              <Text style={{ color: theme.colors.textMuted, marginLeft: 'auto' }}>›</Text>
            </View>
            {item.status === 'loading' ? <Text style={[styles.museumHint, { color: theme.colors.textMuted }]}>正在读取藏品…</Text> : null}
            {item.status === 'error' ? <Text style={[styles.museumHint, { color: theme.colors.textMuted }]}>暂时无法读取</Text> : null}
            {section.id === 'badges' && item.status === 'loaded' && item.badges.length ? (
              <View style={styles.museumPreviewRow}>{item.badges.slice(0, 4).map((badge) => <BadgeImage key={badge.id} badge={{ name: badge.name, imageUrl: badge.imageUrl }} size={34} />)}</View>
            ) : null}
            {section.id === 'prescriptions' && item.status === 'loaded' && item.prescriptions.length ? (
              <View style={styles.museumPrescriptionPreview}>{item.prescriptions.slice(0, 2).map((record) => <Text key={record.id} numberOfLines={1} style={[styles.museumHint, { color: theme.colors.textMuted }]}>{record.dateKey} · {record.lyric?.songTitle || record.prescriptionCode || '处方记录'}</Text>)}</View>
            ) : null}
            {item.status === 'loaded' && section.id === 'badges' && !item.badges.length ? <Text style={[styles.museumHint, { color: theme.colors.textMuted }]}>还没有获得勋章</Text> : null}
            {item.status === 'loaded' && section.id === 'prescriptions' && !item.prescriptions.length ? <Text style={[styles.museumHint, { color: theme.colors.textMuted }]}>还没有处方记录</Text> : null}
          </Pressable>
        )
      })}
    </View>
  )
}

export function ProfilePopover({ visible, anchor, onClose, onShare, onSettings, onEditProfile, onSwitchAccount }: { visible: boolean; anchor: ProfileMenuAnchor | null; onClose: () => void; onShare: () => void; onSettings?: () => void; onEditProfile?: () => void; onSwitchAccount?: () => void }) {
  const theme = useAppTheme()
  const insets = useSafeAreaInsets()
  const { width: windowWidth } = useWindowDimensions()
  const [mounted, setMounted] = useState(false)
  const mountedRef = useRef(false)
  const [progress] = useState(() => new Animated.Value(0))

  useEffect(() => {
    let animation: Animated.CompositeAnimation | undefined
    let frame: number | undefined
    if (visible) {
      mountedRef.current = true
      setMounted(true)
      progress.setValue(0)
      frame = requestAnimationFrame(() => {
        animation = Animated.timing(progress, { toValue: 1, duration: 210, useNativeDriver: true })
        animation.start()
      })
    } else if (mountedRef.current) {
      animation = Animated.timing(progress, { toValue: 0, duration: 150, useNativeDriver: true })
      animation.start(({ finished }) => {
        if (finished) {
          mountedRef.current = false
          setMounted(false)
        }
      })
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      animation?.stop()
    }
  }, [progress, visible])

  if (!mounted) return null

  const menuWidth = Math.min(164, Math.max(0, windowWidth - 24))
  const preferredLeft = anchor ? anchor.x + anchor.width - menuWidth : windowWidth - 12 - menuWidth
  const left = Math.max(12, Math.min(preferredLeft, windowWidth - menuWidth - 12))
  const top = Math.max(insets.top + 6, (anchor?.y ?? insets.top + 44) + (anchor?.height ?? 0) + 6)
  const animatedStyle = {
    opacity: progress,
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-4, 0] }) },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
    ],
  }

  return (
    <Modal animationType="none" onRequestClose={onClose} statusBarTranslucent transparent visible={mounted}>
      <View pointerEvents="box-none" style={styles.popoverRoot} testID="profile-popover-root">
        <Pressable accessibilityLabel="关闭菜单" accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} testID="profile-popover-outside" />
        <Animated.View style={[styles.popoverPanel, { left, top, width: menuWidth, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }, animatedStyle]} testID="profile-popover-panel">
          {onEditProfile ? <ProfilePopoverAction icon={ICON.edit} label="编辑资料" onPress={onEditProfile} /> : null}
          {onSettings ? <ProfilePopoverAction icon={ICON.settings} label="设置" onPress={onSettings} /> : null}
          {onSwitchAccount ? <ProfilePopoverAction icon={ICON.settings} label="切换账号" onPress={onSwitchAccount} /> : null}
          <ProfilePopoverAction icon={ICON.share} label="分享主页" onPress={onShare} />
        </Animated.View>
      </View>
    </Modal>
  )
}

function ProfilePopoverAction({
  icon,
  label,
  onPress,
}: {
  icon: ProfileIcon
  label: string
  onPress: () => void
}) {
  const theme = useAppTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={onPress} style={styles.popoverAction}>
      <SymbolView name={icon} tintColor={theme.colors.text} size={20} />
      <Text style={[styles.popoverActionLabel, { color: theme.colors.text }]}>{label}</Text>
    </Pressable>
  )
}

export function FullProfileView({ uid, showBack = false }: { uid: number; showBack?: boolean }) {
  const theme = useAppTheme()
  const router = useRouter()
  const { user } = useAuth()
  const { width: windowWidth } = useWindowDimensions()
  const isSelf = user?.uid === uid
  const [profile, setProfile] = useState<ProfileUiData | null>(null)
  const coverHeight = profileHeroHeight(windowWidth, Boolean(profile?.backgroundUrl))
  const [profileLoading, setProfileLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [activeTab, setActiveTab] = useState<ProfileTabId>('works')
  const [postSection, setPostSection] = useState<'published' | 'drafts' | 'favorites' | 'history'>('published')
  const [selectedCollection, setSelectedCollection] = useState<ProfileCollectionId | null>(null)
  const [content, setContent] = useState<Record<ProfileContentId, TabContent>>(emptyTabContent)
  const [loadingMore, setLoadingMore] = useState(false)
  const [relationshipLoading, setRelationshipLoading] = useState(false)
  const [relationshipError, setRelationshipError] = useState<string | null>(null)
  const [menuVisible, setMenuVisible] = useState(false)
  const [menuAnchor, setMenuAnchor] = useState<ProfileMenuAnchor | null>(null)
  const activeTabRef = useRef<ProfileTabId>('works')
  const profileRequestRef = useRef(0)
  const socialRequestRef = useRef(0)
  const relationMutationLock = useRef(false)

  const loadContent = useCallback(async (id: ProfileContentId, page = 1, append = false, preview = false) => {
    if ((id === 'drafts' || id === 'favorites' || id === 'history' || id === 'prescriptions') && !isSelf) return
    if (id === 'history') {
      setContent((current) => ({ ...current, history: { ...emptyTab(), status: 'loaded' } }))
      return
    }
    if (append) setLoadingMore(true)
    else setContent((current) => ({ ...current, [id]: { ...current[id], status: 'loading', error: null } }))
    try {
      if (id === 'drafts') {
        const response = await phase4Api.draft()
        setContent((current) => ({ ...current, drafts: { ...emptyTab(), status: 'loaded', draft: response.draft, total: response.draft ? 1 : 0 } }))
        return
      }

      if (id === 'badges') {
        const collection = isSelf ? await badgesApi.collection({ preview }) : await badgesApi.publicCollection(uid, { preview })
        const badges = profileBadgesFromCollection(collection.items || [], isSelf)
        setContent((current) => ({
          ...current,
          badges: { ...emptyTab(), status: 'loaded', badges, total: isSelf ? collection.obtainedCount : collection.publicObtainedCount, previewOnly: preview },
        }))
        return
      }

      if (id === 'prescriptions') {
        const response = await prescriptionApi.history(page, { limit: preview ? 3 : 20 })
        setContent((current) => {
          const previous = current.prescriptions
          const records = append ? [...previous.prescriptions, ...response.records] : response.records
          const seen = new Set<string>()
          const unique = records.filter((record) => {
            if (seen.has(record.id)) return false
            seen.add(record.id)
            return true
          })
          return {
            ...current,
            prescriptions: { ...emptyTab(), status: 'loaded', prescriptions: unique, total: response.pagination.total, page: response.pagination.page, hasMore: preview ? false : response.pagination.hasNext },
          }
        })
        return
      }

      const module = id === 'favorites' ? 'favorites' : 'posts'
      const response = await profileApi.module(uid, module, page)
      const tiles = await hydrateWallTiles(response.items || [], module, preview ? 3 : undefined)
      setContent((current) => {
        const previous = current[id]
        const nextTiles = append ? [...previous.tiles, ...tiles] : tiles
        const seen = new Set<string>()
        const uniqueTiles = nextTiles.filter((tile) => {
          if (seen.has(tile.postId)) return false
          seen.add(tile.postId)
          return true
        })
        return {
          ...current,
          [id]: {
            ...emptyTab(),
            status: 'loaded',
            tiles: uniqueTiles,
            page: response.pagination?.page || page,
            hasMore: !preview && Boolean(response.pagination?.hasMore),
            total: id === 'published' ? response.pagination?.total : id === 'favorites' ? response.items?.length : undefined,
            previewOnly: preview,
          },
        }
      })
    } catch {
      setContent((current) => ({
        ...current,
        [id]: { ...current[id], status: current[id].tiles.length || current[id].badges.length || current[id].prescriptions.length ? 'loaded' : 'error', previewOnly: preview ? current[id].previewOnly : false, error: '内容暂时无法加载，请重试。' },
      }))
    } finally {
      if (append) setLoadingMore(false)
    }
  }, [isSelf, uid])

  const loadMuseumPreviews = useCallback((targetIsSelf: boolean) => {
    void loadContent('badges', 1, false, true)
    if (targetIsSelf) void loadContent('prescriptions', 1, false, true)
  }, [loadContent])

  useEffect(() => {
    if (activeTab !== 'collections' || !selectedCollection) return
    const current = content[selectedCollection]
    if (current.status === 'loaded' && current.previewOnly) void loadContent(selectedCollection)
  }, [activeTab, content, loadContent, selectedCollection])

  const loadSocial = useCallback(async (targetProfile: ProfileUiData, invalidateOnRelationshipError = false) => {
    const requestId = ++socialRequestRef.current
    const needFollowerCount = targetProfile.followerCount === undefined
    const needFollowingCount = targetProfile.followingCount === undefined
    if (!targetProfile.id) {
      setRelationshipError('关系信息暂时无法加载。')
      return
    }
    if (!isSelf) setRelationshipLoading(true)
    setRelationshipError(null)

    const [relationResult, followersResult, followingResult] = await Promise.allSettled([
      isSelf ? Promise.resolve(null) : profileApi.relationship(targetProfile.id),
      needFollowerCount ? profileApi.followers(targetProfile.id, 1, 1) : Promise.resolve(null),
      needFollowingCount ? profileApi.following(targetProfile.id, 1, 1) : Promise.resolve(null),
    ])
    if (requestId !== socialRequestRef.current) return false

    const authoritativeRelationship = relationResult.status === 'fulfilled'
      ? profileRelationStateFromResponse(relationResult.value)
      : null
    const relationshipReady = isSelf || authoritativeRelationship !== null

    setProfile((current) => {
      if (!current || current.id !== targetProfile.id) return current
      const next = { ...current }
      if (isSelf) next.relationshipState = 'SELF'
      else if (relationshipReady) next.relationshipState = authoritativeRelationship || undefined
      else if (invalidateOnRelationshipError) next.relationshipState = undefined
      if (followersResult.status === 'fulfilled' && followersResult.value) {
        next.followerCount = responseTotal(followersResult.value) ?? next.followerCount
      }
      if (followingResult.status === 'fulfilled' && followingResult.value) {
        next.followingCount = responseTotal(followingResult.value) ?? next.followingCount
      }
      return next
    })

    if (!relationshipReady) setRelationshipError('关系信息暂时无法加载。')
    setRelationshipLoading(false)
    return relationshipReady
  }, [isSelf])

  const loadProfile = useCallback(async (asRefresh = false) => {
    const requestId = ++profileRequestRef.current
    if (asRefresh) setRefreshing(true)
    else setProfileLoading(true)
    setProfileError(null)
    setNotFound(false)
    try {
      let raw: Record<string, unknown> | null = null
      if (isSelf) {
        const result = await profileApi.me()
        raw = result.profile
      } else {
        const result = await profileApi.lookup(uid)
        raw = result.results[0] || null
      }
      if (requestId !== profileRequestRef.current) return
      if (!raw) {
        setNotFound(true)
        setProfile(null)
        return
      }
      const nextProfile = normalizeProfileRecord(raw, isSelf ? user?.id : null)
      if (!nextProfile.uid) throw new ApiError(0, 'INVALID_PROFILE', '个人资料暂时无法加载')
      if (isSelf) nextProfile.relationshipState = 'SELF'
      setProfile(nextProfile)
      setContent(emptyTabContent())
      activeTabRef.current = 'works'
      setActiveTab('works')
      setPostSection('published')
      setSelectedCollection(null)
      void loadSocial(nextProfile)
      void loadContent('published')
    } catch (error) {
      if (requestId !== profileRequestRef.current) return
      const failure = classifyProfileLoadFailure(error instanceof ApiError ? error.status : null, error instanceof ApiError ? error.code : null)
      setProfileError(failure === 'not-found' ? '用户不存在或不可见。' : '个人主页暂时无法加载，请重试。')
      setProfile(null)
    } finally {
      if (requestId === profileRequestRef.current) {
        setProfileLoading(false)
        setRefreshing(false)
      }
    }
  }, [isSelf, loadContent, loadSocial, uid, user])

  useEffect(() => {
    void loadProfile()
    return () => {
      profileRequestRef.current += 1
      socialRequestRef.current += 1
    }
  }, [loadProfile])

  const selectTab = useCallback((tab: ProfileTabId) => {
    if (!profile || !profileTabs(isSelf).includes(tab)) return
    activeTabRef.current = tab
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
    setActiveTab(tab)
    if (tab === 'works') {
      setSelectedCollection(null)
      setPostSection('published')
      const current = content.published
      if (current.status === 'idle' || current.status === 'error') void loadContent('published')
    } else {
      setSelectedCollection(null)
      loadMuseumPreviews(isSelf)
    }
  }, [content.published, isSelf, loadContent, loadMuseumPreviews, profile])

  const selectPostSection = useCallback((section: ProfilePostSectionId) => {
    if (section === 'groups') return
    if (!profile || !isSelf || section === 'published') return
    setPostSection(section)
    const current = content[section]
    if (current.status === 'idle' || current.status === 'error') void loadContent(section)
  }, [content, isSelf, loadContent, profile])

  const openCollection = useCallback((id: ProfileCollectionId) => {
    setSelectedCollection(id)
    const current = content[id]
    if (current.status === 'idle' || current.status === 'error' || current.previewOnly) void loadContent(id)
  }, [content, loadContent])

  const closeCollection = useCallback(() => setSelectedCollection(null), [])

  const mutateRelationship = useCallback(async (operation: 'follow' | 'unfollow') => {
    if (!profile?.id || relationMutationLock.current) return
    relationMutationLock.current = true
    setRelationshipLoading(true)
    setRelationshipError(null)
    try {
      if (operation === 'follow') await profileApi.follow(profile.id)
      else await profileApi.unfollow(profile.id)
      // Always reload the server relationship; the mutation response is not used as optimistic UI state.
      const refreshed = await loadSocial(profile, true)
      if (!refreshed) setRelationshipError('操作已提交，但关系信息暂时无法刷新。请重试。')
    } catch {
      setRelationshipError('关系操作暂时失败，请稍后重试。')
    } finally {
      relationMutationLock.current = false
      setRelationshipLoading(false)
    }
  }, [loadSocial, profile])

  const requestUnfollow = useCallback(() => {
    if (!profile) return
    const name = profile.displayName || profile.nickname
    Alert.alert('取消关注', `确定取消关注 ${name} 吗？`, [
      { text: '暂不', style: 'cancel' },
      { text: '取消关注', style: 'destructive', onPress: () => { void mutateRelationship('unfollow') } },
    ])
  }, [mutateRelationship, profile])

  const showMenu = useCallback((anchor: ProfileMenuAnchor) => {
    setMenuAnchor(anchor)
    setMenuVisible(true)
  }, [])

  const shareProfile = useCallback(() => {
    setMenuVisible(false)
    void shareGlobalTarget({ kind: 'profile', uid, nickname: profile?.displayName || profile?.nickname, avatarUrl: profile?.avatarUrl, bio: profile?.bio }).catch(() => Alert.alert('暂时无法分享', '请稍后重试。'))
  }, [profile, uid])

  const openPost = useCallback((postId: string) => {
    router.push(postDetailRoute(postId, profile?.uid))
  }, [profile?.uid, router])

  const openConnections = useCallback((kind: 'followers' | 'following') => {
    if (!profile?.id) return
    router.push({ pathname: '/user-connections', params: { uid: formatPublicUid(uid), kind } })
  }, [profile, router, uid])

  const selectedContentId: ProfileContentId | null = activeTab === 'works' ? postSection : selectedCollection
  const selectedContent = selectedContentId ? content[selectedContentId] : null
  const columns = profileWallColumnCount(windowWidth)
  const visibleMuseumSections = profileCollectionSections(isSelf, content.badges.status === 'loaded')

  const sections = useMemo<ProfileSection[]>(() => {
    const rows: ProfileSection[] = [{ key: 'hero' }, { key: 'relationship' }, { key: 'tabs' }]
    if (activeTab === 'works') {
      if (isSelf) rows.push({ key: 'secondary' })
      const current = content[postSection]
      if (postSection === 'history') {
        rows.push({ key: 'empty', message: '浏览历史暂未开放' })
      } else if (current.status === 'loading') {
        rows.push({ key: 'loading' })
      } else if (current.status === 'error' && !current.tiles.length && !current.draft) {
        rows.push({ key: 'error', message: current.error || '内容暂时无法加载，请重试。', contentId: postSection })
      } else if (postSection === 'drafts') {
        rows.push({ key: 'draft', draft: current.draft })
        if (!current.draft && current.status === 'loaded') rows.push({ key: 'empty', message: '还没有草稿' })
      } else if (!current.tiles.length && current.status === 'loaded') {
        const message = current.total && current.total > 0
          ? postSection === 'favorites' ? '收藏内容暂时没有可展示的图片' : '暂时没有可展示的帖子图片'
          : postSection === 'favorites' ? '还没有收藏帖子' : '还没有公开帖子'
        rows.push({ key: 'empty', message })
      } else {
        for (const row of profileGridRows(current.tiles, columns)) rows.push({ key: 'post-row', items: row, aspectRatio: profileWallRowAspectRatio(row) })
        if (current.error) rows.push({ key: 'error', message: current.error, contentId: postSection })
        if (loadingMore) rows.push({ key: 'loading-more' })
      }
    } else if (!selectedCollection) {
      if (content.badges.status === 'loading') rows.push({ key: 'loading' })
      else if (isSelf && content.prescriptions.status === 'loading' && content.badges.status !== 'error') rows.push({ key: 'loading' })
      rows.push({ key: 'museum' })
      if (!isSelf && content.badges.status === 'error') rows.push({ key: 'empty', message: '暂无可公开展示的收藏' })
    } else {
      const current = content[selectedCollection]
      const title = PROFILE_COLLECTION_REGISTRY.find((section) => section.id === selectedCollection)?.label || '收藏'
      rows.push({ key: 'collection-title', title, collection: selectedCollection })
      if (current.status === 'loading') rows.push({ key: 'loading' })
      else if (current.status === 'error') rows.push({ key: 'error', message: current.error || '内容暂时无法加载，请重试。', contentId: selectedCollection })
        else if (selectedCollection === 'badges') {
          if (!current.badges.length) rows.push({ key: 'empty', message: '还没有获得勋章' })
          else for (const row of profileGridRows(current.badges, columns)) rows.push({ key: 'badge-row', items: row })
        } else {
          if (!current.prescriptions.length) rows.push({ key: 'empty', message: '还没有处方记录' })
          else for (const row of profileGridRows(current.prescriptions, columns)) rows.push({ key: 'prescription-row', items: row })
          if (current.error) rows.push({ key: 'error', message: current.error, contentId: selectedCollection })
          if (loadingMore) rows.push({ key: 'loading-more' })
        }
    }
    return rows
  }, [activeTab, columns, content, isSelf, loadingMore, postSection, selectedCollection])

  if (profileLoading && !profile) return <Screen edges={showBack ? ['top', 'bottom'] : ['top']}><ProfileSkeleton coverHeight={coverHeight} /></Screen>
  if (profileError && !profile) return <Screen edges={showBack ? ['top', 'bottom'] : ['top']}><ErrorView title="加载失败" message={profileError} onRetry={() => void loadProfile()} /></Screen>
  if (notFound || !profile) return <Screen edges={showBack ? ['top', 'bottom'] : ['top']}><ErrorView title="用户不存在" message="这个用户可能已注销或不再公开。" /></Screen>

  return (
    <Screen edges={showBack ? ['top', 'bottom'] : ['top']}>
      <FlatList
        onScrollBeginDrag={stopLiveMedia}
        accessibilityLabel="个人主页内容"
        contentContainerStyle={[styles.listContent, { paddingBottom: theme.spacing.xl }]}
        data={sections}
        keyExtractor={(item, index) => `${item.key}-${index}`}
        onEndReached={() => {
          if (selectedContentId && selectedContent?.hasMore && selectedContent.status === 'loaded' && !loadingMore) {
            void loadContent(selectedContentId, selectedContent.page + 1, true)
          }
        }}
        onEndReachedThreshold={0.55}
        onRefresh={() => void loadProfile(true)}
        refreshing={refreshing}
        renderItem={({ item }) => {
          if (item.key === 'hero') return <ProfileHero profile={profile} showBack={showBack} onBack={() => router.back()} onMenu={showMenu} onScan={() => router.push('/scanner')} onFollowing={() => openConnections('following')} onFollowers={() => openConnections('followers')} />
          if (item.key === 'relationship') {
            return (
              <View>
                <ProfileRelationActions state={profile.relationshipState} loading={relationshipLoading} onFollow={() => void mutateRelationship('follow')} onUnfollow={requestUnfollow} />
                {relationshipError ? (
                  <View style={styles.relationshipError}>
                    <Text style={[styles.relationshipErrorText, { color: theme.colors.textMuted }]}>{relationshipError}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="重试加载关系" hitSlop={6} onPress={() => void loadSocial(profile)}>
                      <Text style={[styles.relationshipRetry, { color: theme.colors.accent }]}>重试</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            )
          }
          if (item.key === 'tabs') return <ProfileTabs isSelf={isSelf} activeTab={activeTab} onSelect={selectTab} />
          if (item.key === 'secondary') return <ProfilePostSecondaryMenu active={postSection === 'favorites' ? 'favorites' : null} onSelect={(section) => { if (section !== 'groups') selectPostSection(section) }} />
          if (item.key === 'museum') return <CollectionMuseum sections={visibleMuseumSections} content={content} onOpen={openCollection} />
          if (item.key === 'collection-title') {
            return (
              <Pressable accessibilityRole="button" accessibilityLabel="返回收藏馆" hitSlop={6} onPress={closeCollection} style={styles.collectionTitle}>
                <Text style={{ color: theme.colors.accent, fontSize: 13 }}>‹ 收藏馆</Text>
                <Text style={{ color: theme.colors.text, fontSize: 15, fontWeight: '700' }}>{item.title}</Text>
              </Pressable>
            )
          }
          if (item.key === 'loading') return <ProfileGridSkeleton columns={columns} />
          if (item.key === 'empty') return <View style={styles.compactEmpty}><EmptyView message={item.message} /></View>
          if (item.key === 'error') return <View style={styles.compactError}><ErrorView title="内容加载失败" message={item.message} onRetry={() => void loadContent(item.contentId)} /></View>
          if (item.key === 'post-row') return <View style={styles.gridOuter}><ProfilePostGridRow items={item.items} aspectRatio={item.aspectRatio} columns={columns} onOpen={openPost} /></View>
          if (item.key === 'badge-row') return <View style={styles.gridOuter}><ProfileBadgeGridRow badges={item.items} columns={columns} /></View>
          if (item.key === 'prescription-row') return <View style={styles.gridOuter}><PrescriptionGridRow records={item.items} columns={columns} uid={profile?.uid} nickname={profile?.nickname} avatarUrl={profile?.avatarUrl} onOpen={(record) => router.push({ pathname: '/prescription-detail', params: { date: record.dateKey } })} /></View>
          if (item.key === 'draft') return <ProfileDraftPreview draft={item.draft} onResume={() => router.push('/create-post')} />
          if (item.key === 'loading-more') return <View style={styles.loadingMore}><ActivityIndicator color={theme.colors.accent} size="small" /><Text style={{ color: theme.colors.textMuted }}>继续加载</Text></View>
          return null
        }}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[3]}
      />
      <ProfilePopover visible={menuVisible} anchor={menuAnchor} onClose={() => setMenuVisible(false)} onShare={shareProfile} onEditProfile={isSelf ? () => { setMenuVisible(false); Alert.alert('编辑资料暂不可用', '个人资料编辑暂不可用，请稍后再试。') } : undefined} onSettings={isSelf ? () => { setMenuVisible(false); router.push('/profile-settings') } : undefined} />
    </Screen>
  )
}

export const styles = StyleSheet.create({
  listContent: { paddingBottom: 20 },
  hero: { width: '100%', justifyContent: 'flex-end', overflow: 'hidden' },
  heroScrim: { backgroundColor: 'rgba(0, 0, 0, 0.32)' },
  heroTopBar: { position: 'absolute', top: 6, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  heroIconButton: { width: 44, height: 44, padding: 0, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroActionHitbox: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heroMenuHitbox: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heroIconSlot: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  heroIconSpacer: { width: 44, height: 44 },
  heroIdentityBlock: { alignSelf: 'stretch', marginHorizontal: 16, marginBottom: 12 },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, transform: [{ translateY: 10 }] },
  avatarFrame: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderRadius: 32, padding: 1.5 },
  identityText: { minWidth: 0, flexShrink: 1 },
  identityTextLowered: { transform: [{ translateY: 6 }] },
  identityName: { fontSize: 20, lineHeight: 24, fontWeight: '800', maxWidth: 250 },
  identityUid: { marginTop: 2, fontSize: 13, lineHeight: 16, fontWeight: '600' },
  identityIp: { marginTop: 2, fontSize: 12, lineHeight: 15, fontWeight: '500' },
  heroMetrics: { minHeight: 28, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 0 },
  heroMetricItem: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 5, paddingRight: 10 },
  heroMetricValue: { fontSize: 14, lineHeight: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  heroMetricLabel: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
  heroMetricDivider: { width: StyleSheet.hairlineWidth, height: 16, marginRight: 10 },
  coverTextShadow: { textShadowColor: 'rgba(0, 0, 0, 0.82)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  heroBio: { marginTop: 14, fontSize: 13, lineHeight: 18, fontWeight: '500', transform: [{ translateY: 4 }] },
  heroRelationSlot: { alignSelf: 'flex-end', marginTop: 7 },
  heroRelationActions: { paddingHorizontal: 0, paddingVertical: 0, gap: 6, justifyContent: 'flex-end' },
  heroRelationButton: { flex: 0, minWidth: 0, minHeight: 32, paddingHorizontal: 10, borderRadius: 5 },
  relationActions: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  relationButton: { minWidth: 112, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 16 },
  relationButtonCompact: { flex:1, minWidth:0, paddingHorizontal:6 },
  messageUnavailable: { fontSize: 12 },
  relationshipError: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingBottom: 6, minHeight: 28 },
  relationshipErrorText: { fontSize: 12 },
  relationshipRetry: { fontSize: 12, fontWeight: '700', paddingVertical: 4 },
  tabs: { height: 48, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  tabLabel: { fontSize: 13, fontWeight: '700' },
  tabIndicator: { position: 'absolute', left: '20%', right: '20%', bottom: 0, height: 2 },
  content: { paddingTop: 8 },
  secondaryMenu: { minHeight: 40, flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: StyleSheet.hairlineWidth },
  secondaryAction: { minHeight: 40, minWidth: 0, flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  secondaryActionInner: { minWidth: 0 },
  secondaryIndicator: { position: 'absolute', bottom: 0, width: 18, height: 2 },
  gridOuter: { paddingHorizontal: 8 },
  gridRow: { width: '100%', flexDirection: 'row', gap: 4, marginBottom: 4 },
  gridCell: { flex: 1, minWidth: 0 },
  mediaTile: { width: '100%', overflow: 'hidden' },
  multiImageMark: { position: 'absolute', top: 9, right: 9, width: 19, height: 19 },
  multiImageBack: { position: 'absolute', top: 0, right: 0, width: 14, height: 14, borderWidth: 1.5, borderRadius: 2, backgroundColor: 'rgba(0, 0, 0, 0.42)' },
  multiImageFront: { position: 'absolute', bottom: 0, left: 0, width: 14, height: 14, borderWidth: 1.5, borderRadius: 2, backgroundColor: 'rgba(0, 0, 0, 0.42)' },
  videoMark: { position: 'absolute', alignSelf: 'center', top: '42%', width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  badgeGridRow: { flexDirection: 'row', gap: 4, paddingVertical: 8, marginBottom: 4 },
  badgeItem: { alignItems: 'center', gap: 7, minHeight: 86, paddingVertical: 4, minWidth: 0 },
  badgeName: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  museum: { paddingHorizontal: 14, paddingTop: 2 },
  museumSection: { minHeight: 90, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  museumHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  museumLabel: { fontSize: 15, fontWeight: '700' },
  museumCount: { fontSize: 12, fontVariant: ['tabular-nums'] },
  museumHint: { marginTop: 7, fontSize: 12, lineHeight: 18 },
  museumPreviewRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  museumPrescriptionPreview: { marginTop: 2 },
  collectionTitle: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  compactEmpty: { minHeight: 112, justifyContent: 'center', paddingHorizontal: 8 },
  compactError: { paddingHorizontal: 12, paddingVertical: 8 },
  draftPreview: { minHeight: 96, flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  draftImage: { width: 64, height: 64, borderRadius: 4 },
  draftTitle: { fontSize: 14, fontWeight: '700' },
  draftText: { marginTop: 4, fontSize: 12, lineHeight: 17 },
  draftMeta: { marginTop: 4, fontSize: 10 },
  prescriptionTile: { justifyContent: 'space-between', padding: 8, borderRadius: 5, overflow: 'hidden' },
  prescriptionTitle: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  loadingMore: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 18 },
  popoverRoot: { flex: 1 },
  popoverPanel: { position: 'absolute', minHeight: 56, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
  popoverAction: { width: '100%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 },
  popoverActionLabel: { flex: 1, fontSize: 15, lineHeight: 21 },
  collectionList: { paddingHorizontal: 12 },
  createCollectionAction: { minHeight: 44, justifyContent: 'center', alignItems: 'flex-start', paddingHorizontal: 4 },
  inlineLoader: { minHeight: 64, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 16 },
  collectionRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  collectionRowMain: { flex: 1, minWidth: 0, minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  collectionPreview: { width: 54, height: 54, borderRadius: 4 },
  publicLibraries: { paddingHorizontal: 12 },
  publicLibraryRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  publicFavoritesGlyph: { width: 42, height: 42, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  collectionName: { fontSize: 14, fontWeight: '700' },
  collectionCount: { marginTop: 3, fontSize: 11, fontVariant: ['tabular-nums'] },
  collectionManageAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  editorBackdrop: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: 'rgba(0,0,0,0.28)' },
  editorPanel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 18, gap: 14 },
  editorInput: { minHeight: 46, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 12, fontSize: 15 },
  editorActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  editorAction: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})
