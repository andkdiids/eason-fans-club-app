import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native'
import { ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { readAdminUserTimeline, type AdminUserEvent } from '@/src/api/admin-user-timeline'
import { useAppTheme } from '@/src/theme'

export function AdminUserTimeline({ userId, days }: { userId: string; days: number }) {
  const theme = useAppTheme()
  const [events, setEvents] = useState<AdminUserEvent[]>([])
  const [cursor, setCursor] = useState({ page: 0, hasMore: false })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const generation = useRef(0)

  const load = useCallback(async (page: number) => {
    const request = ++generation.current
    setLoading(true)
    setError('')
    try {
      const result = await readAdminUserTimeline(userId, page, days)
      if (request !== generation.current) return
      setEvents(previous => {
        const unique = new Map((page === 1 ? [] : previous).map(item => [item.id, item]))
        for (const event of result.events) unique.set(event.id, event)
        return [...unique.values()].sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
      })
      setCursor({ page: result.pagination.page, hasMore: result.events.length > 0 && result.pagination.hasMore })
    } catch (cause) {
      if (request !== generation.current) return
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        setEvents([])
        setCursor({ page: 0, hasMore: false })
      }
      setError(getUserFacingErrorMessage(cause, '暂时无法读取用户操作'))
    } finally {
      if (request === generation.current) setLoading(false)
    }
  }, [userId, days])

  useEffect(() => {
    void load(1)
    return () => { generation.current++ }
  }, [load])

  return <FlatList
    style={{ flexGrow: 0 }}
    contentContainerStyle={{ padding: 16, gap: 10 }}
    data={events}
    keyExtractor={item => item.id}
    refreshing={loading && cursor.page === 0}
    onRefresh={() => { void load(1) }}
    ListHeaderComponent={error ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{error}</Text> : null}
    ListEmptyComponent={!loading && !error ? <Text style={{ color: theme.colors.textMuted }}>此时间范围内没有操作记录</Text> : null}
    ListFooterComponent={loading ? <ActivityIndicator color={theme.colors.accent} /> : error || cursor.hasMore ?
      <Pressable accessibilityRole="button" onPress={() => { void load(error ? 1 : cursor.page + 1) }} style={{ paddingVertical: 12 }}>
        <Text style={{ color: theme.colors.accent }}>{error ? '重新读取' : '加载更多'}</Text>
      </Pressable> : null}
    renderItem={({ item }) => {
      const actor = item.operator?.nickname || item.operator?.type || item.source
      const outcome = item.detail.result ?? item.detail.status
      return <View style={{ padding: 12, gap: 4, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border }}>
        <Text style={{ color: theme.colors.text }}>{item.summary || item.action}</Text>
        <Text style={{ color: theme.colors.textMuted }}>{new Date(item.occurredAt).toLocaleString('zh-CN')} · {item.action}</Text>
        <Text style={{ color: theme.colors.textMuted }}>{actor}{item.operator?.uid ? `（UID ${item.operator.uid}）` : ''} · {item.source}</Text>
        {item.target ? <Text style={{ color: theme.colors.textMuted }}>关联对象：{item.target.title || item.target.id} · {item.target.type}</Text> : null}
        {outcome != null ? <Text style={{ color: theme.colors.textMuted }}>结果：{String(outcome)}</Text> : null}
        {item.detail.changedFields ? <Text style={{ color: theme.colors.textMuted }}>变更字段：{item.detail.changedFields}</Text> : null}
      </View>
    }}
  />
}
