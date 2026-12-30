import type { ReactNode } from 'react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AppState, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError, apiClient } from '@/src/api/client'
import { adminReviewsApi } from '@/src/api/admin-reviews'
import { publishAdminReviewDecision } from '@/src/lib/admin-review-events'
import type { AdminReviewItem, AdminReviewPage, ReviewDecision, ReviewSourceType } from '@/src/lib/admin-review'
import { POST_REVIEW_MAX_PENDING, createPostReviewQueue, mergePendingPosts, reviewErrorStatus, reviewItemKey, type ReviewRecord } from '@/src/lib/post-review-queue'
import { PostReviewCard, postReviewImages } from '@/src/components/PostReviewCard'
import { isPrivateReviewMediaCandidate } from '@/src/lib/private-review-media'
import { useAppTheme } from '@/src/theme'
import { InlineReviewHistory } from '@/src/components/InlineReviewHistory'

let lastSession: { scope: string; uncertain: number } | null = null

export function PostReviewDeck({ scope, onDenied, initial, initialActions, pagerGesture }: {
  scope: string
  onDenied: () => void
  initial?: AdminReviewItem
  initialActions?: ReactNode
  pagerGesture?: ReturnType<typeof Gesture.Pan>
}) {
  const { colors } = useAppTheme()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const [items, setItems] = useState<AdminReviewItem[]>([])
  const [records, setRecords] = useState<readonly ReviewRecord[]>([])
  const [reviewedMedia, setReviewedMedia] = useState<Record<string, string[]>>({})
  const [reject, setReject] = useState<AdminReviewItem | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [outgoing, setOutgoing] = useState<{ item: AdminReviewItem; decision: ReviewDecision } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [uncertain, setUncertain] = useState(0)
  const [laidOut, setLaidOut] = useState(0)
  const [checking, setChecking] = useState(false)
  const [types, setTypes] = useState<AdminReviewPage['types']>([])
  const [filter, setFilter] = useState<ReviewSourceType | 'ALL' | 'HISTORY'>('ALL')
  const selection = useRef<ReviewSourceType | 'ALL' | 'HISTORY'>('ALL')
  const listRevision = useRef(0)
  const queue = useRef<ReturnType<typeof createPostReviewQueue> | null>(null)
  const state = useRef({ epoch: 0, page: 1, more: true, loading: false, ids: new Set<string>(), scanStartCount: 0, authGeneration: -1 })
  const current = items[0]
  const displayedId = useRef<string | null>(null)
  const currentKey = current ? reviewItemKey(current) : null
  useLayoutEffect(() => { displayedId.current = currentKey }, [currentKey])

  const loseAccess = useCallback(() => {
    state.current.epoch++
    queue.current?.stop()
    queue.current = null
    lastSession = null
    setItems([])
    setRecords([])
    setReviewedMedia({})
    setDrafts({})
    setReject(null)
    setOutgoing(null)
    onDenied()
  }, [onDenied])

  const load = useCallback(async (reset = false) => {
    const session = state.current
    const type = selection.current
    if (type === 'HISTORY' || session.loading || !queue.current || (!session.more && !reset)) return
    if (reset) {
      session.page = 1
      session.more = true
      session.scanStartCount = session.ids.size
    }
    session.loading = true
    setLoading(true)
    setError(false)
    const epoch = session.epoch
    const revision = listRevision.current
    try {
      if (apiClient.getSessionGeneration() !== session.authGeneration) { loseAccess(); return }
      const page = pagerGesture ? await adminReviewsApi.list('PENDING', session.page, type) : await adminReviewsApi.posts('PENDING', session.page)
      if (!queue.current || epoch !== session.epoch || revision !== listRevision.current) return
      if (page.types?.length) setTypes(page.types)
      setItems(previous => mergePendingPosts(previous, page.items, session.ids))
      session.more = page.hasMore
      session.page++
    } catch (cause) {
      if (epoch !== session.epoch || revision !== listRevision.current) return
      if ([401, 403].includes(Number(reviewErrorStatus(cause)))) loseAccess()
      else setError(true)
    } finally {
      if (epoch === session.epoch && revision === listRevision.current) { session.loading = false; setLoading(false) }
    }
  }, [loseAccess, pagerGesture])

  useFocusEffect(useCallback(() => {
    const session = state.current
    let useInitial = true
    function stop() {
      session.epoch++
      session.loading = false
      queue.current?.stop()
      queue.current = null
    }
    function start() {
      if (queue.current) return
      if (lastSession?.scope !== scope) lastSession = null
      setUncertain(lastSession?.uncertain ?? 0)
      lastSession = null
      session.ids = new Set()
      const authGeneration = apiClient.getSessionGeneration()
      session.authGeneration = authGeneration
      const guardSession = () => {
        if (apiClient.getSessionGeneration() !== authGeneration) throw new ApiError(403, 'REVIEW_SESSION_CHANGED', '审核账号已切换')
      }
      setItems(useInitial && initial ? [initial] : [])
      useInitial = false
      setRecords([])
      setReviewedMedia({})
      setDrafts({})
      setReject(null)
      setOutgoing(null)
      setChecking(false)
      queue.current = createPostReviewQueue({
        submit: async operation => {
          guardSession()
          await adminReviewsApi.decide(operation.item.id, operation.item.sourceType, operation.decision, operation.reason)
          guardSession()
        },
        confirmed: operation => publishAdminReviewDecision({ sourceId: operation.item.id, sourceType: operation.item.sourceType, decision: operation.decision }),
        lookup: async (id, type) => {
          guardSession()
          return adminReviewsApi.detail(id, type, type === 'POST')
        },
        update: setRecords,
        denied: loseAccess,
        abandoned: count => { lastSession = { scope, uncertain: count } },
      })
      void load(true)
    }
    if (AppState.currentState === 'active' || AppState.currentState == null) start()
    const listener = AppState.addEventListener('change', status => {
      if (status === 'active') start()
      else if (status === 'background') {
        stop()
        setItems([])
        setRecords([])
        setReviewedMedia({})
        setReject(null)
        setDrafts({})
        setOutgoing(null)
      }
    })
    return () => { listener.remove(); stop() }
  }, [initial, load, loseAccess, scope]))

  useEffect(() => {
    const session = state.current
    if (items.length >= 3 || loading || error || !queue.current) return
    if (session.more) void load()
    else if (!items.length && session.ids.size > session.scanStartCount) void load(true)
  }, [items.length, load, loading, error])

  useEffect(() => {
    for (const item of items.slice(0, 3)) {
      const uri = postReviewImages(item)[0]
      if (uri && !isPrivateReviewMediaCandidate(uri)) void Image.prefetch(uri).catch(() => {})
    }
  }, [items])

  const clearOutgoing = useCallback((item: AdminReviewItem) => {
    setOutgoing(value => value && reviewItemKey(value.item) === reviewItemKey(item) ? null : value)
  }, [])

  const submit = useCallback((item: AdminReviewItem, decision: ReviewDecision, reason: string) => {
    if (displayedId.current !== reviewItemKey(item) || (decision === 'REJECT' && !reason.trim())) return
    if (item.media.some(media => media.livePhoto && !reviewedMedia[reviewItemKey(item)]?.includes(media.id))) return
    if (!queue.current?.enqueue({ item, decision, reason: reason.trim() })) return
    displayedId.current = null
    state.current.ids.add(reviewItemKey(item))
    setOutgoing({ item, decision })
    setReject(null)
    setItems(previous => previous.filter(post => reviewItemKey(post) !== reviewItemKey(item)))
  }, [reviewedMedia])

  const queueFull = records.filter(record => record.status === 'LOCAL_PENDING').length >= POST_REVIEW_MAX_PENDING
  const choose = useCallback((item: AdminReviewItem, decision: ReviewDecision) => {
    if (displayedId.current !== reviewItemKey(item) || reject || queueFull ||
      item.media.some(media => media.livePhoto && !reviewedMedia[reviewItemKey(item)]?.includes(media.id))) return
    if (decision === 'REJECT') setReject(item)
    else submit(item, decision, '')
  }, [queueFull, reject, reviewedMedia, submit])

  const markMediaReviewed = useCallback((item: AdminReviewItem, mediaId: string) => {
    const key = reviewItemKey(item)
    if (displayedId.current !== key || !item.media.some(media => media.id === mediaId && media.livePhoto)) return
    setReviewedMedia(previous => ({
      ...previous,
      [key]: [...new Set([...(previous[key] || []), mediaId])],
    }))
  }, [])

  async function recover(record: ReviewRecord) {
    const epoch = state.current.epoch
    if (checking || !queue.current) return
    if (apiClient.getSessionGeneration() !== state.current.authGeneration) { loseAccess(); return }
    setChecking(true)
    try {
      const item = await adminReviewsApi.detail(record.item.id, record.item.sourceType, record.item.sourceType === 'POST')
      if (epoch !== state.current.epoch) return
      if (!queue.current?.forgetFailed(item.id, item.sourceType)) return
      setRecords(previous => previous.filter(entry => reviewItemKey(entry.item) !== reviewItemKey(item)))
      if (item.status === 'PENDING') {
        setDrafts(previous => ({ ...previous, [reviewItemKey(item)]: record.reason }))
        if (selection.current === 'ALL' || selection.current === item.sourceType) setItems(previous => mergePendingPosts(previous, [item], new Set()))
        else state.current.ids.delete(reviewItemKey(item))
      }
    } catch (cause) {
      if (epoch !== state.current.epoch) return
      const status = reviewErrorStatus(cause)
      if (status === 401 || status === 403) loseAccess()
      else if (status === 404) {
        queue.current?.forgetFailed(record.item.id, record.item.sourceType)
        setRecords(previous => previous.filter(entry => reviewItemKey(entry.item) !== reviewItemKey(record.item)))
      }
    } finally {
      if (epoch === state.current.epoch) setChecking(false)
    }
  }

  const failed = records.find(record => record.status === 'FAILED')
  const bottom = Math.max(14, Math.min(30, height * 0.04)) + insets.bottom
  const categories = useMemo(() => {
    const gesture = Gesture.Native()
    if (pagerGesture) gesture.blocksExternalGesture(pagerGesture)
    return gesture
  }, [pagerGesture])
  const options = [{ type: 'ALL', label: '全部' }, ...(types ?? []), { type: 'HISTORY', label: '审核记录' }] as const
  const needsLiveReview = Boolean(current?.media.some(media => media.livePhoto && !reviewedMedia[reviewItemKey(current)]?.includes(media.id)))
  const chooseFilter = (next: typeof filter) => {
    if (next === selection.current) return
    selection.current = next
    listRevision.current++
    state.current.loading = false
    setFilter(next)
    setItems([])
    setError(false)
    if (next !== 'HISTORY') void load(true)
  }
  return <View style={styles.deck}>
    {current && current.id === initial?.id ? <View style={styles.initialActions}>{initialActions}</View> : null}
    {pagerGesture ? <View style={styles.filters}><GestureDetector gesture={categories}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterItems}>
        {options.map(option => <Pressable key={option.type} accessibilityRole="button" accessibilityState={{ selected: option.type === filter }}
          onPress={() => chooseFilter(option.type)} style={[styles.filter, { backgroundColor: option.type === filter ? colors.surfaceMuted : colors.surface }]}>
          <Text style={{ color: option.type === filter ? colors.accent : colors.textMuted }}>{option.label}</Text>
        </Pressable>)}
      </ScrollView>
    </GestureDetector></View> : null}
    {failed || uncertain ? <View style={styles.status}>
      <Text accessibilityLiveRegion="polite" style={{ color: failed ? colors.danger : colors.textMuted }}>
        {failed ? '审核提交失败' : '上次操作未确认，已重新查询待审核队列'}
      </Text>
      {failed ? <Pressable accessibilityRole="button" disabled={checking} onPress={() => {
        if (filter === 'HISTORY') chooseFilter('ALL')
        void recover(failed)
      }}><Text style={{ color: colors.accent }}>{checking ? '查询中…' : '重新处理'}</Text></Pressable> : null}
    </View> : null}
    {filter === 'HISTORY' ? <InlineReviewHistory onDenied={loseAccess} /> : <>
    <View style={styles.stage} onLayout={event => setLaidOut(event.nativeEvent.layout.height)}>
      {[current, items[1], outgoing?.item].map((item, index) => {
        if (!item) return null
        const prepared = index === 1
        const leaving = index === 2
        return <View key={reviewItemKey(item)} pointerEvents={index === 0 ? 'auto' : 'none'}
          importantForAccessibility={index === 0 ? 'auto' : 'no-hide-descendants'}
          style={[StyleSheet.absoluteFill, styles.cardSlot, prepared && styles.preparedCard]}>
          <PostReviewCard item={item} typeLabel={types?.find(type => type.type === item.sourceType)?.label} availableHeight={laidOut} disabled={Boolean(reject)}
            exit={leaving ? outgoing?.decision ?? null : null} pagerGesture={pagerGesture}
            reviewable={!item.media.some(media => media.livePhoto && !reviewedMedia[reviewItemKey(item)]?.includes(media.id))}
            onMediaReviewed={markMediaReviewed}
            onDecision={choose} onExited={clearOutgoing} />
        </View>
      })}
      {!current ? <View style={styles.placeholder}>
        <Text style={{ color: error ? colors.danger : colors.textMuted }}>{error ? '待审核内容加载失败' : loading ? '正在准备下一项…' : '暂无待审核内容'}</Text>
        {!loading ? <Pressable accessibilityRole="button" onPress={() => void load(true)}><Text style={{ color: colors.accent }}>刷新待审</Text></Pressable> : null}
      </View> : null}
    </View>
    {needsLiveReview && current ? <View style={styles.liveNotice}>
      <Text style={{ color: colors.textMuted }}>请播放完整动态画面并开启声音后审核。播放失败可稍后重试。</Text>
      <Pressable accessibilityRole="button" onPress={() => {
        const key = reviewItemKey(current)
        state.current.ids.add(key)
        setItems(previous => previous.filter(item => reviewItemKey(item) !== key))
      }}><Text style={{ color: colors.accent }}>查看下一项</Text></Pressable>
    </View> : null}
    {queueFull ? <Text accessibilityLiveRegion="polite" style={[styles.queueNotice, { color: colors.textMuted }]}>审核请求较多，待后台处理后可继续提交</Text> : null}
    {current && !needsLiveReview ? <View style={[styles.controls, { paddingBottom: bottom }]}>
      {(['REJECT', 'APPROVE'] as const).map(decision => {
        const color = decision === 'REJECT' ? colors.danger : colors.success
        return <Pressable key={decision} accessibilityRole="button" accessibilityLabel={decision === 'REJECT' ? '拒绝帖子' : '通过帖子'}
          disabled={Boolean(reject) || queueFull} onPress={() => choose(current, decision)}
          style={({ pressed }) => [styles.button, { borderColor: color, transform: [{ scale: pressed ? 0.93 : 1 }] }]}>
          <Text style={[styles.glyph, { color }]}>{decision === 'REJECT' ? '×' : '✓'}</Text>
        </Pressable>
      })}
    </View> : null}
    </>}
    <Modal visible={Boolean(reject)} transparent animationType="fade" onRequestClose={() => setReject(null)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.scrim, { backgroundColor: colors.modalScrim }]}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalScroll}>
          <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>{reject?.sourceType === 'POST' ? '拒绝帖子' : '拒绝审核内容'}</Text>
            <Text style={{ color: colors.textMuted }}>拒绝原因会展示给作者。</Text>
            {reject ? <TextInput autoFocus multiline maxLength={2000} accessibilityLabel="拒绝原因"
              placeholder="请输入拒绝原因" placeholderTextColor={colors.textMuted} value={drafts[reviewItemKey(reject)] ?? ''}
              onChangeText={reason => setDrafts(previous => ({ ...previous, [reviewItemKey(reject)]: reason }))}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]} /> : null}
            <View style={styles.dialogActions}>
              <Pressable accessibilityRole="button" style={styles.dialogButton} onPress={() => setReject(null)}><Text style={{ color: colors.textMuted }}>取消</Text></Pressable>
              <Pressable accessibilityRole="button" style={styles.dialogButton} disabled={!reject || !drafts[reviewItemKey(reject)]?.trim()}
                onPress={() => { if (reject) submit(reject, 'REJECT', drafts[reviewItemKey(reject)] ?? '') }}><Text style={{ color: reject && drafts[reviewItemKey(reject)]?.trim() ? colors.danger : colors.textMuted }}>确认拒绝</Text></Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  </View>
}

const styles = StyleSheet.create({
  initialActions: { alignSelf: 'flex-end' },
  deck: { flex: 1, minHeight: 0, overflow: 'hidden' },
  stage: { flex: 1, minHeight: 0, justifyContent: 'center' },
  cardSlot: { flex: 1, minHeight: 0, justifyContent: 'center' },
  preparedCard: { opacity: 0 },
  queueNotice: { paddingHorizontal: 16, paddingVertical: 4 },
  filters: { flexShrink: 0 },
  filterItems: { gap: 6, paddingHorizontal: 12, paddingVertical: 5 },
  filter: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 18 },
  liveNotice: { paddingHorizontal: 16, paddingVertical: 10 },
  status: { paddingHorizontal: 16, paddingVertical: 6, flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  placeholder: { alignItems: 'center', gap: 12 },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 48, paddingTop: 8 },
  button: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 38, fontWeight: '600' },
  scrim: { flex: 1 },
  modalScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  dialog: { borderRadius: 24, padding: 18, gap: 12, width: '100%', maxWidth: 420 },
  dialogTitle: { fontSize: 18, fontWeight: '700' },
  input: { minHeight: 104, maxHeight: 160, borderWidth: 1, borderRadius: 14, padding: 12, textAlignVertical: 'top' },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  dialogButton: { minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
})
