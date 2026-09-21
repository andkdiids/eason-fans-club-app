import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { badgesApi } from '@/src/api/badges'
import { phase4Api, profileFromRecord } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { BadgeImage } from '@/src/components/BadgeImage'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { PostCard } from '@/src/components/PostCard'
import { Screen } from '@/src/components/Screen'
import { formatPublicUid } from '@/src/lib/user-identity'
import type { PostSummary } from '@/src/types/post'
import type { MobileProfile } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

type ProfileBadge = { id?: string; name?: string; description?: string | null; iconUrl?: string | null; imageUrl?: string | null }

function normalizeProfilePost(input: Record<string, unknown>, profile: MobileProfile): PostSummary {
  const board = (input.board || input.Board || {}) as Record<string, unknown>
  return {
    id: String(input.id || ''),
    title: String(input.title || ''),
    content: String(input.content || ''),
    createdAt: String(input.createdAt || new Date().toISOString()),
    likeCount: Number(input.likeCount || 0),
    replyCount: Number(input.replyCount || 0),
    viewCount: Number(input.viewCount || 0),
    topics: [],
    board: { name: String(board.name || '广场'), slug: String(board.slug || '') },
    author: { id: profile.id, uid: profile.uid, nickname: profile.nickname, avatarUrl: profile.avatarUrl },
  }
}

type FullProfileViewProps = { uid: number; showBack?: boolean }

export function FullProfileView({ uid, showBack = false }: FullProfileViewProps) {
  const theme = useAppTheme()
  const router = useRouter()
  const { user, signOut } = useAuth()
  const isSelf = user?.uid === uid
  const [profile, setProfile] = useState<MobileProfile | null>(null)
  const [posts, setPosts] = useState<PostSummary[]>([])
  const [profilePage, setProfilePage] = useState(1)
  const [profileHasMore, setProfileHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [badges, setBadges] = useState<ProfileBadge[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [requestVisible, setRequestVisible] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      let raw: Record<string, unknown> | null = null
      let selfProfile: Record<string, unknown> | null = null
      if (isSelf) {
        const response = await phase4Api.me()
        selfProfile = response.profile
        raw = response.profile
      } else {
        const response = await phase4Api.friendsSearch(formatPublicUid(uid))
        raw = response.results[0] || null
      }
      if (!raw) throw new ApiError(404, 'USER_NOT_FOUND', '用户不存在或不可见')
      const nextProfile = profileFromRecord(raw)
      const [modules, canonicalCollection] = await Promise.all([
        phase4Api.publicModules(uid, 'posts'),
        (isSelf ? badgesApi.collection() : badgesApi.publicCollection(uid)).catch(() => null),
      ])
      const nextPosts = (modules.items || []).map((item) => normalizeProfilePost(item, nextProfile)).filter((item) => item.id)
      let nextBadges: ProfileBadge[] = canonicalCollection?.equippedBadges.map((badge) => ({ id: badge.id, name: badge.name, description: badge.description, imageUrl: badge.imageUrl })) || []
      if (!canonicalCollection && !isSelf) {
        const badgeResponse = await phase4Api.publicModules(uid, 'badges')
        nextBadges = badgeResponse.items.flatMap((item) => {
          const badge = item.badge
          return badge && typeof badge === 'object' ? [badge as NonNullable<MobileProfile['equippedBadges']>[number]] : []
        })
      } else if (!canonicalCollection && Array.isArray(selfProfile?.badges)) {
        nextBadges = selfProfile.badges.flatMap((item) => {
          const badge = (item as Record<string, unknown>).badge
          return badge && typeof badge === 'object' ? [badge as NonNullable<MobileProfile['equippedBadges']>[number]] : []
        })
      }
      setProfile(nextProfile)
      setPosts(nextPosts)
      setProfilePage(modules.pagination?.page || 1)
      setProfileHasMore(Boolean(modules.pagination?.hasMore))
      setBadges(nextBadges)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : '个人主页暂时无法加载')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [isSelf, uid])

  const loadMore = useCallback(async () => {
    if (!profile || !profileHasMore || loadingMore) return
    setLoadingMore(true)
    try {
      const modules = await phase4Api.publicModules(uid, 'posts', profilePage + 1)
      const nextPosts = (modules.items || [])
        .map((item) => normalizeProfilePost(item, profile))
        .filter((item) => item.id)
      setPosts((current) => {
        const existing = new Set(current.map((item) => item.id))
        return [...current, ...nextPosts.filter((item) => !existing.has(item.id))]
      })
      setProfilePage(modules.pagination?.page || profilePage + 1)
      setProfileHasMore(Boolean(modules.pagination?.hasMore))
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : '更多帖子暂时无法加载')
    } finally {
      setLoadingMore(false)
    }
  }, [loadingMore, profile, profileHasMore, profilePage, uid])

  useEffect(() => { if (user) void load() }, [load, user])

  const sendRequest = async () => {
    if (!profile || reason.trim().length < 2 || submitting) return
    setSubmitting(true)
    try {
      await phase4Api.sendFriendRequest(profile.uid, reason.trim())
      setProfile((current) => current ? { ...current, relationshipStatus: 'OUTGOING_PENDING' } : current)
      setRequestVisible(false)
      setReason('')
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : '好友申请发送失败')
    } finally {
      setSubmitting(false)
    }
  }

  const removeFriend = useCallback(() => {
    if (!profile) return
    Alert.alert('删除好友', `确定删除 ${profile.nickname} 吗？`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => void (async () => { try { await phase4Api.deleteFriend(profile.id); await load(true) } catch (error) { setErrorMessage(error instanceof ApiError ? error.message : '删除好友失败') } })() },
    ])
  }, [load, profile])

  const header = useMemo(() => profile ? <View>
    {showBack ? <View style={styles.topBar}><Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.topTitle, { color: theme.colors.text }]}>个人主页</Text><View style={styles.spacer} /></View> : null}
    <View style={[styles.profileCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <Avatar label={profile.nickname} uri={profile.avatarUrl} size={76} />
      <Text style={[styles.nickname, { color: theme.colors.text }]}>{profile.nickname}</Text>
      {profile.displayName && profile.displayName !== profile.nickname ? <Text style={[styles.displayName, { color: theme.colors.textMuted }]}>{profile.displayName}</Text> : null}
      <Text style={[styles.uid, { color: theme.colors.textMuted }]}>UID {profile.uid}{profile.level ? ` · Lv.${profile.level}` : ''}</Text>
      {profile.bio ? <Text style={[styles.bio, { color: theme.colors.textMuted }]}>{profile.bio}</Text> : <Text style={[styles.bio, { color: theme.colors.textMuted }]}>这位院友还没有简介</Text>}
      {!isSelf ? <View style={styles.relationActions}>
        {profile.relationshipStatus === 'NONE' ? <Pressable onPress={() => setRequestVisible(true)} style={[styles.primaryButton, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>加好友</Text></Pressable> : null}
        {profile.relationshipStatus === 'OUTGOING_PENDING' ? <Text style={[styles.statusText, { color: theme.colors.textMuted }]}>好友申请已发送</Text> : null}
        {profile.relationshipStatus === 'INCOMING_PENDING' ? <Pressable onPress={() => router.push('/friend-requests')} style={[styles.secondaryButton, { borderColor: theme.colors.accent }]}><Text style={{ color: theme.colors.accent }}>处理好友申请</Text></Pressable> : null}
        {profile.relationshipStatus === 'FRIEND' ? <><Text style={[styles.statusText, { color: theme.colors.success }]}>已是好友</Text><Pressable onPress={removeFriend} style={[styles.secondaryButton, { borderColor: theme.colors.danger }]}><Text style={{ color: theme.colors.danger }}>删除好友</Text></Pressable></> : null}
      </View> : <View style={styles.relationActions}><Pressable onPress={() => router.push('/checkin')} style={[styles.secondaryButton, { borderColor: theme.colors.accent }]}><Text style={{ color: theme.colors.accent }}>每日处方 / 挂号</Text></Pressable><Pressable onPress={() => router.push('/contacts')} style={[styles.secondaryButton, { borderColor: theme.colors.accent }]}><Text style={{ color: theme.colors.accent }}>通讯录</Text></Pressable><Pressable onPress={() => void signOut()} style={[styles.secondaryButton, { borderColor: theme.colors.danger }]}><Text style={{ color: theme.colors.danger }}>退出登录</Text></Pressable></View>}
    </View>
    <View style={styles.sectionHeader}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>勋章</Text><View style={styles.badgeHeaderActions}><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{badges.length} 枚</Text>{isSelf ? <Pressable accessibilityRole="button" onPress={() => router.push('/badges')}><Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: '700' }}>我的勋章 ›</Text></Pressable> : null}</View></View>
    {badges.length ? <View style={styles.badges}>{badges.map((badge) => <View key={badge.id || badge.iconUrl || badge.imageUrl || `badge:${badge.name || 'unknown'}`} style={[styles.badge, { backgroundColor: theme.colors.accentSoft }]}><BadgeImage badge={{ name: badge.name || '勋章', imageUrl: badge.imageUrl || badge.iconUrl || null }} size={32} /><Text numberOfLines={1} style={{ color: theme.colors.text, flex: 1 }}>{badge.name || '勋章'}</Text></View>)}</View> : <Text style={[styles.muted, { color: theme.colors.textMuted }]}>暂无公开勋章</Text>}
    <Text style={[styles.sectionTitle, { color: theme.colors.text, marginTop: 18 }]}>发帖记录</Text>
  </View> : null, [badges, isSelf, profile, removeFriend, router, showBack, signOut, theme.colors])

  if (loading && !profile) return <Screen><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在加载个人主页…</Text></View></Screen>
  if (errorMessage && !profile) return <Screen><ErrorView message={errorMessage} onRetry={() => void load()} /></Screen>
  if (!profile) return <Screen><ErrorView title="用户不存在" message="这个用户可能已注销或不再公开。" /></Screen>
  return <Screen edges={showBack ? ['top'] : ['top']}>
    <FlatList
      contentContainerStyle={styles.list}
      data={posts}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={header}
      ListEmptyComponent={errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(true)} /> : <EmptyView message="还没有公开帖子" />}
      ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : null}
      onRefresh={() => void load(true)}
      refreshing={refreshing}
      onEndReached={() => void loadMore()}
      onEndReachedThreshold={0.5}
      renderItem={({ item }) => <PostCard post={item} onPress={() => router.push({ pathname: '/post/[postId]', params: { postId: item.id } })} />}
    />
    <Modal transparent animationType="fade" visible={requestVisible} onRequestClose={() => setRequestVisible(false)}>
      <View style={styles.modalBackdrop}><View style={[styles.modal, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.modalTitle, { color: theme.colors.text }]}>发送好友申请</Text><Text style={[styles.muted, { color: theme.colors.textMuted }]}>申请理由至少 2 个字</Text><TextInput autoFocus maxLength={200} onChangeText={setReason} placeholder="简单介绍一下自己" placeholderTextColor={theme.colors.textMuted} style={[styles.reasonInput, { color: theme.colors.text, borderColor: theme.colors.border }]} value={reason} /><View style={styles.modalActions}><Pressable onPress={() => setRequestVisible(false)} style={styles.modalButton}><Text style={{ color: theme.colors.textMuted }}>取消</Text></Pressable><Pressable disabled={reason.trim().length < 2 || submitting} onPress={() => void sendRequest()} style={[styles.modalButton, { backgroundColor: theme.colors.accent, opacity: reason.trim().length < 2 || submitting ? 0.5 : 1 }]}>{submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>发送</Text>}</Pressable></View></View></View>
    </Modal>
  </Screen>
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  list: { paddingBottom: 28 },
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  spacer: { width: 48 },
  profileCard: { margin: 16, padding: 20, alignItems: 'center', borderWidth: 1, borderRadius: 2 },
  nickname: { marginTop: 10, fontSize: 21, fontWeight: '800' },
  displayName: { marginTop: 3, fontSize: 13 },
  uid: { marginTop: 5, fontSize: 12 },
  bio: { marginTop: 12, textAlign: 'center', lineHeight: 21, fontSize: 14 },
  relationActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  primaryButton: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 2 },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondaryButton: { paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderRadius: 2 },
  statusText: { fontSize: 13 },
  sectionHeader: { marginHorizontal: 16, marginTop: 4, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badgeHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionTitle: { marginHorizontal: 16, fontSize: 17, fontWeight: '800' },
  badges: { marginHorizontal: 16, marginTop: 9, gap: 7 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 8 },
  muted: { marginHorizontal: 16, marginTop: 8, fontSize: 13 },
  footer: { paddingVertical: 16 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.45)' },
  modal: { padding: 18, borderWidth: 1, borderRadius: 2 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  reasonInput: { minHeight: 90, marginTop: 14, padding: 10, borderWidth: 1, textAlignVertical: 'top' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 },
  modalButton: { minWidth: 72, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 15, borderRadius: 2 },
})
