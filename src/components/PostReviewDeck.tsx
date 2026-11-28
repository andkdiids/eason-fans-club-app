import type { ReactNode } from 'react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AppState, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import type { Gesture } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError, apiClient } from '@/src/api/client'
import { adminReviewsApi } from '@/src/api/admin-reviews'
import { publishAdminReviewDecision } from '@/src/lib/admin-review-events'
import type { AdminReviewItem, ReviewDecision } from '@/src/lib/admin-review'
import { createPostReviewQueue, mergePendingPosts, reviewErrorStatus, type ReviewRecord } from '@/src/lib/post-review-queue'
import { PostReviewCard, postReviewImages } from '@/src/components/PostReviewCard'
import { useAppTheme } from '@/src/theme'

let lastSession: { scope: string; uncertain: number } | null = null

export function PostReviewDeck({ scope, onDenied, initial, initialActions, pagerGesture }: {
  scope: string
  onDenied: () => void
  initial?: AdminReviewItem
  initialActions?: ReactNode
  pagerGesture?: ReturnType<typeof Gesture.Native>
}) {
  const { colors } = useAppTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const [items, setItems] = useState<AdminReviewItem[]>([])
  const [records, setRecords] = useState<readonly ReviewRecord[]>([])
  const [reject, setReject] = useState<AdminReviewItem | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [outgoing, setOutgoing] = useState<{ item: AdminReviewItem; decision: ReviewDecision } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [uncertain, setUncertain] = useState(0)
  const [laidOut, setLaidOut] = useState(0)
  const [checking, setChecking] = useState(false)
  const queue = useRef<ReturnType<typeof createPostReviewQueue> | null>(null)
  const state = useRef({ epoch: 0, page: 1, more: true, loading: false, ids: new Set<string>(), scanStartCount: 0, authGeneration: -1 })
  const current = items[0]
  const displayedId = useRef<string | null>(null)
  useLayoutEffect(() => { displayedId.current = current?.id ?? null }, [current?.id])

  const loseAccess = useCallback(() => {
    state.current.epoch++
    queue.current?.stop()
    queue.current = null
    lastSession = null
    setItems([])
    setRecords([])
    setDrafts({})
    setReject(null)
    setOutgoing(null)
    onDenied()
  }, [onDenied])

  const load = useCallback(async (reset = false) => {
    const session = state.current
    if (session.loading || !queue.current || (!session.more && !reset)) return
    if (reset) {
      session.page = 1
      session.more = true
      session.scanStartCount = session.ids.size
    }
    session.loading = true
    setLoading(true)
    setError(false)
    const epoch = session.epoch
    try {
      if (apiClient.getSessionGeneration() !== session.authGeneration) { loseAccess(); return }
      const page = await adminReviewsApi.posts('PENDING', session.page)
      if (!queue.current || epoch !== session.epoch) return
      setItems(previous => mergePendingPosts(previous, page.items, session.ids))
      session.more = page.hasMore
      session.page++
    } catch (cause) {
      if (epoch !== session.epoch) return
      if ([401, 403].includes(Number(reviewErrorStatus(cause)))) loseAccess()
      else setError(true)
    } finally {
      if (epoch === session.epoch) { session.loading = false; setLoading(false) }
    }
  }, [loseAccess])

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
        lookup: async id => {
          guardSession()
          return adminReviewsApi.detail(id, 'POST', true)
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
      if (uri) void Image.prefetch(uri).catch(() => {})
    }
  }, [items])

  const clearOutgoing = useCallback((id: string) => {
    setOutgoing(value => value?.item.id === id ? null : value)
  }, [])

  function submit(item: AdminReviewItem, decision: ReviewDecision, reason: string) {
    if (displayedId.current !== item.id || (decision === 'REJECT' && !reason.trim())) return
    if (!queue.current?.enqueue({ item, decision, reason: reason.trim() })) return
    displayedId.current = null
    state.current.ids.add(item.id)
    setOutgoing({ item, decision })
    setReject(null)
    setItems(previous => previous.filter(post => post.id !== item.id))
  }

  function choose(item: AdminReviewItem, decision: ReviewDecision) {
    if (displayedId.current !== item.id || reject) return
    if (decision === 'REJECT') setReject(item)
    else submit(item, decision, '')
  }

  async function recover(record: ReviewRecord) {
    const epoch = state.current.epoch
    if (checking || !queue.current) return
    if (apiClient.getSessionGeneration() !== state.current.authGeneration) { loseAccess(); return }
    setChecking(true)
    try {
      const item = await adminReviewsApi.detail(record.item.id, 'POST', true)
      if (epoch !== state.current.epoch) return
      if (!queue.current?.forgetFailed(item.id)) return
      setRecords(previous => previous.filter(entry => entry.item.id !== item.id))
      if (item.status === 'PENDING') {
        setDrafts(previous => ({ ...previous, [item.id]: record.reason }))
        setItems(previous => mergePendingPosts(previous, [item], new Set()))
      }
    } catch (cause) {
      if (epoch !== state.current.epoch) return
      const status = reviewErrorStatus(cause)
      if (status === 401 || status === 403) loseAccess()
      else if (status === 404) {
        queue.current?.forgetFailed(record.item.id)
        setRecords(previous => previous.filter(entry => entry.item.id !== record.item.id))
      }
    } finally {
      if (epoch === state.current.epoch) setChecking(false)
    }
  }

  const pending = records.filter(record => record.status === 'LOCAL_PENDING').length
  const failed = records.find(record => record.status === 'FAILED')
  const confirmed = records.filter(record => record.status === 'SERVER_CONFIRMED').length
  const bottom = Math.max(28, Math.min(68, height * 0.078)) + insets.bottom
  return <View style={styles.deck}>
    {current && current.id === initial?.id ? <View style={styles.initialActions}>{initialActions}</View> : null}
    {pending || failed || confirmed || uncertain ? <View style={styles.status}>
      <Text accessibilityLiveRegion="polite" style={{ color: failed ? colors.danger : colors.textMuted }}>
        {failed ? '有审核未确认' : uncertain ? '上次操作未确认，已重新查询待审核队列' : pending ? `${pending} 项等待确认` : `已确认 ${confirmed} 项`}
      </Text>
      {failed ? <Pressable accessibilityRole="button" disabled={checking} onPress={() => void recover(failed)}><Text style={{ color: colors.accent }}>{checking ? '查询中…' : '重新处理'}</Text></Pressable> : null}
    </View> : null}
    {pagerGesture ? <Pressable style={styles.history} accessibilityRole="button" onPress={() => router.push('/admin/reviews')}><Text style={{ color: colors.accent }}>审核记录与其他类型</Text></Pressable> : null}
    <View style={styles.stage} onLayout={event => setLaidOut(event.nativeEvent.layout.height)}>
      {[current, outgoing?.item].map((item, index) => {
        if (!item) return null
        const leaving = index === 1
        return <View key={item.id} pointerEvents={leaving ? 'none' : 'auto'} style={leaving ? [StyleSheet.absoluteFill, styles.cardSlot] : styles.cardSlot}>
          <PostReviewCard item={item} availableHeight={laidOut} disabled={leaving || Boolean(reject)}
            exit={leaving ? outgoing?.decision ?? null : null} pagerGesture={leaving ? undefined : pagerGesture}
            onDecision={decision => choose(item, decision)} onExited={clearOutgoing} />
        </View>
      })}
      {!current ? <View style={styles.placeholder}>
        <Text style={{ color: error ? colors.danger : colors.textMuted }}>{error ? '待审核帖子加载失败' : loading ? '正在准备下一篇…' : '暂无待审核内容'}</Text>
        {!loading ? <Pressable accessibilityRole="button" onPress={() => void load(true)}><Text style={{ color: colors.accent }}>刷新待审</Text></Pressable> : null}
      </View> : null}
    </View>
    {current ? <View style={[styles.controls, { paddingBottom: bottom }]}>
      {(['REJECT', 'APPROVE'] as const).map(decision => {
        const color = decision === 'REJECT' ? colors.danger : colors.success
        return <Pressable key={decision} accessibilityRole="button" accessibilityLabel={decision === 'REJECT' ? '拒绝帖子' : '通过帖子'}
          disabled={Boolean(reject)} onPress={() => choose(current, decision)}
          style={({ pressed }) => [styles.button, { borderColor: color, transform: [{ scale: pressed ? 0.93 : 1 }] }]}>
          <Text style={[styles.glyph, { color }]}>{decision === 'REJECT' ? '×' : '✓'}</Text>
        </Pressable>
      })}
    </View> : null}
    <Modal visible={Boolean(reject)} transparent animationType="fade" onRequestClose={() => setReject(null)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.scrim, { backgroundColor: colors.modalScrim }]}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalScroll}>
          <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>拒绝帖子</Text>
            <Text style={{ color: colors.textMuted }}>拒绝原因会展示给作者。</Text>
            {reject ? <TextInput autoFocus multiline maxLength={2000} accessibilityLabel="拒绝原因"
              placeholder="请输入拒绝原因" placeholderTextColor={colors.textMuted} value={drafts[reject.id] ?? ''}
              onChangeText={reason => setDrafts(previous => ({ ...previous, [reject.id]: reason }))}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]} /> : null}
            <View style={styles.dialogActions}>
              <Pressable accessibilityRole="button" style={styles.dialogButton} onPress={() => setReject(null)}><Text style={{ color: colors.textMuted }}>取消</Text></Pressable>
              <Pressable accessibilityRole="button" style={styles.dialogButton} disabled={!reject || !drafts[reject.id]?.trim()}
                onPress={() => { if (reject) submit(reject, 'REJECT', drafts[reject.id] ?? '') }}><Text style={{ color: reject && drafts[reject.id]?.trim() ? colors.danger : colors.textMuted }}>确认拒绝</Text></Pressable>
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
  history: { minHeight: 36, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 14 },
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
