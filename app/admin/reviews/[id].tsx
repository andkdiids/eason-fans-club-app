import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ActivityIndicator, Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, ToastAndroid, View } from 'react-native'
import { adminReviewsApi } from '@/src/api/admin-reviews'
import { getUserFacingErrorMessage,  ApiError  } from '@/src/api/client'
import { PostReviewCard } from '@/src/components/PostReviewCard'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import type { AdminReviewItem, ReviewDecision, ReviewSourceType } from '@/src/lib/admin-review'
import { publishAdminReviewDecision } from '@/src/lib/admin-review-events'
import { useAppTheme } from '@/src/theme'

function formatTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('zh-CN', { hour12: false })
}

export default function AdminReviewDetailScreen() {
  const router = useRouter()
  const { id: rawId, sourceType: rawSourceType, mode } = useLocalSearchParams<{ id: string; sourceType?: string; mode?: string }>()
  const managedPost = mode === 'posts'
  const sourceId = typeof rawId === 'string' ? rawId : ''
  const sourceType = (['POST', 'SALON', 'CREATION', 'STICKER', 'CONCERT', 'TODAY'].includes(rawSourceType || '') ? rawSourceType : 'POST') as ReviewSourceType
  const theme = useAppTheme()
  const access = useNativeAdminAccess()
  const activeId = useRef(sourceId)
  const [item, setItem] = useState<AdminReviewItem | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [salonDraft, setSalonDraft] = useState<{ title: string; content: string; category?: string } | null>(null)
  const [exit, setExit] = useState<ReviewDecision | null>(null)
  const [queueDone, setQueueDone] = useState(false)
  const [queueRetry, setQueueRetry] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const pendingPost = item?.sourceType === 'POST' && item.status === 'PENDING'
  const canRevoke = managedPost && item?.sourceType === 'POST' && item.status === 'APPROVED'
  const handleError = useCallback((cause: unknown, fallback: string) => {
    if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
      setItem(null)
      setMoreOpen(false)
      setQueueRetry(false)
      setRejectOpen(false)
      setRejectReason('')
      setSalonDraft(null)
    }
    setError(getUserFacingErrorMessage(cause, fallback))
  }, [])

  const load = useCallback(async (targetId = activeId.current, keepError = false) => {
    if (access !== 'allowed' || !targetId) return
    setLoading(true)
    if (!keepError) setError(null)
    try {
      setItem(await adminReviewsApi.detail(targetId, sourceType, managedPost))
    } catch (cause) {
      handleError(cause, '审核内容加载失败')
    } finally {
      setLoading(false)
    }
  }, [access, sourceType, handleError, managedPost])

  useEffect(() => {
    activeId.current = sourceId
    if (access === 'allowed') void load(sourceId)
    else { setItem(null); setRejectReason(''); setRejectOpen(false); setMoreOpen(false) }
  }, [access, load, sourceId])

  const advance = useCallback(async () => {
    setItem(null)
    setExit(null)
    setQueueRetry(true)
    setBusy(true)
    busyRef.current = true
    setError(null)
    try {
      const page = managedPost ? await adminReviewsApi.posts('PENDING', 1) : await adminReviewsApi.list('PENDING', 1, 'POST')
      const candidate = page.items.find(next => next.id !== item?.id && next.sourceType === 'POST' && next.status === 'PENDING')
      if (candidate) activeId.current = candidate.id
      setItem(candidate ?? null)
      setQueueDone(!candidate)
      setQueueRetry(false)
    } catch (cause) {
      handleError(cause, '下一篇待审核帖子加载失败')
    } finally {
      setBusy(false)
      busyRef.current = false
    }
  }, [handleError, item?.id, managedPost])

  const onExited = useCallback(() => { void advance() }, [advance])

  const decide = useCallback(async (decision: ReviewDecision, reason = '') => {
    if (access !== 'allowed' || !item || (item.status !== 'PENDING' && !(canRevoke && decision === 'REJECT')) || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError(null)
    let moveNext = false
    try {
      if (canRevoke) await adminReviewsApi.revokeApprovedPost(item.id, reason)
      else await adminReviewsApi.decide(item.id, item.sourceType, decision, reason)
      publishAdminReviewDecision({ sourceId: item.id, sourceType: item.sourceType, decision })
      setRejectOpen(false)
      if (Platform.OS === 'android') ToastAndroid.show(decision === 'APPROVE' ? '已通过审核' : '已拒绝', ToastAndroid.SHORT)
      if (pendingPost) { moveNext = true; setExit(decision) }
      else if (canRevoke) await load()
      else if (router.canGoBack()) router.back()
      else router.replace({ pathname: '/admin/reviews', params: managedPost ? { mode: 'posts' } : {} })
    } catch (cause) {
      handleError(cause, '审核操作失败，请重试')
      if (cause instanceof ApiError && cause.status === 409) {
        setRejectOpen(false)
        await load(item.id, true)
      }
    } finally {
      if (!moveNext) {
        busyRef.current = false
        setBusy(false)
      }
    }
  }, [access, item, load, router, handleError, managedPost, canRevoke, pendingPost])

  const requestPostDecision = useCallback((decision: ReviewDecision) => {
    if (busyRef.current || rejectOpen) return
    if (decision === 'APPROVE') void decide(decision)
    else { setRejectReason(''); setRejectOpen(true) }
  }, [decide, rejectOpen])

  const saveSalon = () => {
    if (!item?.editVersion || item.sourceType !== 'SALON' || item.status !== 'APPROVED' || !salonDraft || busyRef.current) return
    const { id, editVersion } = item
    const { title, content, category } = salonDraft
    Alert.alert('保存沙龙作品', '确认保存作品修改？作品将保持已通过状态。', [
      { text: '取消', style: 'cancel' },
      { text: '保存', onPress: () => {
        if (busyRef.current) return
        busyRef.current = true
        setBusy(true)
        const changedCategory = item.salonCategoryEditable && category !== item.salonCategoryCode ? category : undefined
        void adminReviewsApi.editApprovedSalon(id, editVersion, title.trim(), content.trim(), changedCategory).then(async () => {
          setSalonDraft(null)
          await load()
        }).catch((cause: unknown) => {
          handleError(cause, '作品保存失败')
          if (cause instanceof ApiError && cause.status === 409) { setSalonDraft(null); void load() }
        }).finally(() => { busyRef.current = false; setBusy(false) })
      } },
    ])
  }

  const approve = () => Alert.alert('通过审核', '确认通过这项内容吗？', [
    { text: '取消', style: 'cancel' },
    { text: '通过', onPress: () => { void decide('APPROVE') } },
  ])
  const remove = () => Alert.alert('删除审核内容', '确认删除这项内容吗？此操作无法撤回。', [
    { text: '取消', style: 'cancel' },
    { text: '删除', style: 'destructive', onPress: () => { void (async () => { if (busyRef.current || !item) return; busyRef.current = true; setBusy(true); setError(null); try { await adminReviewsApi.remove(item.id, item.sourceType); publishAdminReviewDecision({ sourceId: item.id, sourceType: item.sourceType, decision: 'REJECT' }); router.replace({ pathname: '/admin/reviews', params: managedPost ? { mode: 'posts' } : {} }) } catch (cause) { handleError(cause, '删除失败'); if (cause instanceof ApiError && cause.status === 409) { setItem(null); void load() } } finally { busyRef.current = false; setBusy(false) } })() } },
  ])
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/admin/reviews')

  return <Screen>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回审核中心" onPress={goBack} style={styles.back}><Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text></Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>{item?.sourceType === 'POST' ? '帖子审核' : '内容审核'}</Text>
        {item?.sourceType === 'POST' && access === 'allowed' ? <Pressable accessibilityRole="button" accessibilityLabel="更多帖子操作" disabled={busy} style={styles.back} onPress={() => setMoreOpen(true)}><Text style={[styles.headerTitle, { color: theme.colors.text }]}>⋯</Text></Pressable> : <View style={styles.back} />}
      </View>
      {access !== 'allowed' ? <View style={styles.center}>{access === 'checking' ? <ActivityIndicator color={theme.colors.accent} /> : <Text style={[styles.message, { color: theme.colors.textMuted }]}>{access === 'denied' ? '无权访问审核内容' : '暂时无法验证后台权限'}</Text>}</View> : null}
      {access === 'allowed' && loading && !item ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      {access === 'allowed' && error && !item ? <View style={styles.center}><Text style={[styles.message, { color: theme.colors.textMuted }]}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void (queueRetry ? advance() : load())} style={styles.retry}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable></View> : null}
      {access === 'allowed' && !item && busy && !error ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      {access === 'allowed' && queueDone && !item ? <View style={styles.center}><Text style={[styles.message, { color: theme.colors.textMuted }]}>暂无待审核内容</Text></View> : null}
      {access === 'allowed' && pendingPost && item ? <View style={styles.deck}>
        <PostReviewCard key={item.id} item={item} disabled={busy || rejectOpen || moreOpen} exit={exit} onDecision={requestPostDecision} onExited={onExited} />
        {error ? <Text accessibilityRole="alert" style={[styles.message, { color: theme.colors.danger }]}>{error}</Text> : null}
        <View style={styles.cardActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="拒绝帖子" disabled={busy || rejectOpen} onPress={() => requestPostDecision('REJECT')} style={[styles.roundAction, { borderColor: theme.colors.danger }]}><Text style={[styles.glyph, { color: theme.colors.danger }]}>×</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="通过帖子" disabled={busy || rejectOpen} onPress={() => requestPostDecision('APPROVE')} style={[styles.roundAction, { borderColor: theme.colors.success }]}><Text style={[styles.glyph, { color: theme.colors.success }]}>✓</Text></Pressable>
        </View>
      </View> : null}
      {access === 'allowed' && item && !pendingPost ? <>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.authorRow}>
            {item.author.avatarUrl ? <Image source={{ uri: item.author.avatarUrl }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={{ color: theme.colors.textMuted }}>{item.author.name.slice(0, 1)}</Text></View>}
            <View style={styles.authorCopy}><Text style={[styles.authorName, { color: theme.colors.text }]}>{item.author.name}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{formatTime(item.createdAt)}</Text></View>
          </View>
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{item.sourceType} · {item.category || '未分类'}</Text>
          {managedPost ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{item.status} · {item.contentType || '帖子'}{item.publishedAt ? ` · 发布于 ${formatTime(item.publishedAt)}` : ''}</Text> : null}
          {item.reports?.map(report => <Text key={report.id} style={[styles.meta, { color: theme.colors.textMuted }]}>举报 · {report.status} · {report.reason}</Text>)}
          {item.title ? <Text style={[styles.title, { color: theme.colors.text }]}>{item.title}</Text> : null}
          <Text style={[styles.body, { color: theme.colors.text }]}>{item.body || '暂无正文'}</Text>
          {item.media.map((media) => <Image key={media.id} source={{ uri: media.src }} resizeMode="contain" style={[styles.media, { backgroundColor: theme.colors.surfaceMuted }]} accessibilityLabel="帖子审核图片" />)}
          {item.status === 'REJECTED' && item.rejectReason ? <View style={[styles.reason, { borderColor: theme.colors.border }]}><Text style={[styles.reasonTitle, { color: theme.colors.danger }]}>拒绝原因</Text><Text style={[styles.body, { color: theme.colors.text }]}>{item.rejectReason}</Text></View> : null}
          {item.history?.length ? <View style={[styles.reason, { borderColor: theme.colors.border }]}>
            <Text style={[styles.reasonTitle, { color: theme.colors.text }]}>审核记录</Text>
            {item.history.map(event => <View key={event.id} style={{ paddingVertical: 6 }}>
              <Text style={[styles.body, { color: theme.colors.text }]}>{event.actorName} · {event.action}</Text>
              <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{formatTime(event.createdAt)}{event.reason ? ` · ${event.reason}` : ''}</Text>
            </View>)}
          </View> : null}
          {item.sourceType === 'SALON' && item.status === 'APPROVED' && item.editVersion ? salonDraft ? <View style={{ gap: 8 }}>
            <TextInput accessibilityLabel="沙龙标题" value={salonDraft.title} maxLength={200} editable={!busy}
              onChangeText={title => setSalonDraft({ ...salonDraft, title })} style={{ color: theme.colors.text, borderWidth: 1, borderColor: theme.colors.border, padding: 8 }} />
            <TextInput accessibilityLabel="沙龙正文" value={salonDraft.content} maxLength={5000} editable={!busy} multiline
              onChangeText={content => setSalonDraft({ ...salonDraft, content })} style={{ color: theme.colors.text, borderWidth: 1, borderColor: theme.colors.border, padding: 8 }} />
            {item.salonCategoryEditable ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[['MOBILE_WALLPAPER', '手机壁纸'], ['DESKTOP_WALLPAPER', '电脑壁纸'], ['TIME_TRAVEL', '时光倒流二十年']].map(([value, label]) =>
                <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: salonDraft.category === value }}
                  disabled={busy} onPress={() => setSalonDraft({ ...salonDraft, category: value })}>
                  <Text style={{ color: salonDraft.category === value ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text>
                </Pressable>)}
            </View> : null}
            <Pressable accessibilityRole="button" disabled={busy || (salonDraft.title === item.title && salonDraft.content === item.body && salonDraft.category === item.salonCategoryCode)} onPress={saveSalon}><Text style={{ color: theme.colors.accent }}>保存</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => setSalonDraft(null)}><Text style={{ color: theme.colors.textMuted }}>取消编辑</Text></Pressable>
          </View> : <Pressable accessibilityRole="button" onPress={() => setSalonDraft({ title: item.title, content: item.body, category: item.salonCategoryCode })}>
            <Text style={{ color: theme.colors.accent }}>编辑作品</Text>
          </Pressable> : null}
          {error ? <Text style={[styles.message, { color: theme.colors.danger }]}>{error}</Text> : null}
        </ScrollView>
        {item.status === 'PENDING' ? <View style={[styles.actions, { borderTopColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setRejectReason(''); setRejectOpen(true) }} style={[styles.action, { borderColor: theme.colors.danger }]}><Text style={[styles.actionText, { color: theme.colors.danger }]}>拒绝</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={approve} style={[styles.action, { backgroundColor: theme.colors.accent }]}><Text style={[styles.actionText, { color: theme.colors.mediaOverlayText }]}>{busy ? '处理中…' : '通过'}</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={remove} style={[styles.action, { borderColor: theme.colors.danger }]}><Text style={[styles.actionText, { color: theme.colors.danger }]}>删除</Text></Pressable>
        </View> : null}
        {canRevoke ? <View style={[styles.actions, { borderTopColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          {canRevoke ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setRejectReason(''); setRejectOpen(true) }} style={styles.action}>
            <Text style={[styles.actionText, { color: theme.colors.danger }]}>撤销通过</Text>
          </Pressable> : null}
        </View> : null}
      </> : null}
      <Modal visible={moreOpen && access === 'allowed' && Boolean(item)} transparent animationType="fade" onRequestClose={() => setMoreOpen(false)}>
        <View style={[styles.modalScrim, { backgroundColor: theme.colors.modalScrim }]}>
          <View style={[styles.dialog, { backgroundColor: theme.colors.surface }]}>
            <Pressable style={styles.dialogButton} accessibilityRole="button" onPress={() => { setMoreOpen(false); remove() }}><Text style={{ color: theme.colors.danger }}>删除帖子</Text></Pressable>
            <Pressable style={styles.dialogButton} accessibilityRole="button" onPress={() => setMoreOpen(false)}><Text style={{ color: theme.colors.text }}>取消</Text></Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={rejectOpen && access === 'allowed' && (item?.status === 'PENDING' || canRevoke)} transparent animationType="fade" onRequestClose={() => setRejectOpen(false)}>
        <View style={[styles.modalScrim, { backgroundColor: theme.colors.modalScrim }]}>
          <View style={[styles.dialog, { backgroundColor: theme.colors.surface }]}>
            <Text style={[styles.dialogTitle, { color: theme.colors.text }]}>拒绝帖子</Text>
            <Text style={[styles.meta, { color: theme.colors.textMuted }]}>拒绝原因会保存并展示给作者。</Text>
            <TextInput value={rejectReason} onChangeText={setRejectReason} maxLength={2000} multiline placeholder="请输入拒绝原因" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]} />
            {error ? <Text style={{ color: theme.colors.danger }}>{error}</Text> : null}
            <View style={styles.dialogActions}>
              <Pressable accessibilityRole="button" onPress={() => setRejectOpen(false)} style={styles.dialogButton}><Text style={{ color: theme.colors.textMuted }}>取消</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={!rejectReason.trim() || busy} onPress={() => void decide('REJECT', rejectReason.trim())} style={styles.dialogButton}><Text style={{ color: rejectReason.trim() && !busy ? theme.colors.danger : theme.colors.textMuted }}>确认拒绝</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  deck: { flex: 1, justifyContent: 'space-between', overflow: 'hidden' },
  cardActions: { flexDirection: 'row', justifyContent: 'space-evenly', padding: 18 },
  roundAction: { width: 66, height: 66, borderRadius: 33, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  glyph: { fontSize: 38, fontWeight: '600' },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  message: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
  retry: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 18, gap: 14, paddingBottom: 40 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  authorCopy: { gap: 3 },
  authorName: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12, lineHeight: 18 },
  title: { fontSize: 19, fontWeight: '700', lineHeight: 27 },
  body: { fontSize: 14, lineHeight: 23 },
  media: { width: '100%', height: 260, borderRadius: 6 },
  reason: { padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, gap: 6 },
  reasonTitle: { fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 12, padding: 12, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flex: 1, minHeight: 46, borderRadius: 6, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 15, fontWeight: '600' },
  modalScrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 420, borderRadius: 10, padding: 18, gap: 12 },
  dialogTitle: { fontSize: 17, fontWeight: '700' },
  input: { minHeight: 110, maxHeight: 180, borderWidth: 1, borderRadius: 6, textAlignVertical: 'top', padding: 10, fontSize: 14 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  dialogButton: { minWidth: 68, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})
