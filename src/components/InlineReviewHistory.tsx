import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { adminReviewsApi } from '@/src/api/admin-reviews'
import { apiClient } from '@/src/api/client'
import type { AdminReviewItem } from '@/src/lib/admin-review'
import { reviewErrorStatus, reviewItemKey } from '@/src/lib/post-review-queue'
import { useAppTheme } from '@/src/theme'

export function InlineReviewHistory({ onDenied }: { onDenied: () => void }) {
  const { colors } = useAppTheme()
  const router = useRouter()
  const [status, setStatus] = useState<'APPROVED' | 'REJECTED'>('APPROVED')
  const [items, setItems] = useState<AdminReviewItem[]>([])
  const [page, setPage] = useState(1)
  const [more, setMore] = useState(false)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const sequence = useRef({ request: 0 })

  const load = useCallback(async (targetPage: number) => {
    const state = sequence.current
    const request = ++state.request
    const session = apiClient.getSessionGeneration()
    setBusy(true)
    setError(false)
    try {
      const result = await adminReviewsApi.list(status, targetPage)
      if (request !== state.request || apiClient.getSessionGeneration() !== session) return
      setPage(result.page)
      setMore(result.hasMore)
      setItems(previous => [...new Map((targetPage === 1 ? result.items : [...previous, ...result.items]).map(item => [reviewItemKey(item), item])).values()])
    } catch (cause) {
      if (request !== state.request || apiClient.getSessionGeneration() !== session) return
      if ([401, 403].includes(Number(reviewErrorStatus(cause)))) {
        setItems([])
        onDenied()
      } else setError(true)
    } finally {
      if (request === state.request) setBusy(false)
    }
  }, [onDenied, status])

  useEffect(() => {
    const state = sequence.current
    void load(1)
    return () => { state.request++ }
  }, [load])

  return <View style={styles.root}>
    <View style={styles.switcher}>
      {(['APPROVED', 'REJECTED'] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: status === value }}
        onPress={() => { if (status !== value) { setItems([]); setMore(false); setStatus(value) } }} style={styles.row}>
        <Text style={{ color: status === value ? colors.accent : colors.textMuted }}>{value === 'APPROVED' ? '已通过' : '已拒绝'}</Text>
      </Pressable>)}
    </View>
    <ScrollView nestedScrollEnabled contentContainerStyle={styles.list}>
      {items.map(item => <Pressable key={reviewItemKey(item)} accessibilityRole="button" style={[styles.row, { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}
        onPress={() => router.push({ pathname: '/admin/reviews/[id]', params: { id: item.id, sourceType: item.sourceType } })}>
        <Text style={{ color: colors.text }} numberOfLines={2}>{item.title || item.body || '审核内容'}</Text>
        <Text style={{ color: colors.textMuted }}>{item.author.name}{item.category ? ` · ${item.category}` : ''}</Text>
      </Pressable>)}
      {busy ? <Text style={{ color: colors.textMuted }}>加载审核记录…</Text> : error ?
        <Pressable style={styles.row} onPress={() => void load(items.length ? page + 1 : 1)}><Text style={{ color: colors.accent }}>加载失败，重试</Text></Pressable> : more ?
          <Pressable style={styles.row} onPress={() => void load(page + 1)}><Text style={{ color: colors.accent }}>加载更多</Text></Pressable> :
          !items.length ? <Text style={{ color: colors.textMuted }}>暂无审核记录</Text> : null}
    </ScrollView>
  </View>
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  switcher: { flexDirection: 'row', gap: 16, paddingHorizontal: 12 },
  list: { padding: 12, gap: 6 },
  row: { minHeight: 44, paddingVertical: 8, justifyContent: 'center', gap: 4 },
})
