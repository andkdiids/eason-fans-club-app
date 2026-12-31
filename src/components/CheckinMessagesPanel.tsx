import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { apiClient } from '@/src/api/client'
import { SessionReadCache,beijingDay } from '@/src/lib/session-read-cache'
import { checkinApi } from '@/src/api/checkin'
import { Avatar } from '@/src/components/Avatar'
import { ErrorView } from '@/src/components/ErrorView'
import { useAppTheme } from '@/src/theme'
import type { CheckinMessagePage, CheckinMessageScope, CheckinMessageSort } from '@/src/lib/native-daily-read'

const publicMessageCache=new SessionReadCache(()=>apiClient.getSessionGeneration())

function formatTime(value: string) {
  return new Date(Date.parse(value) + 8 * 60 * 60 * 1000).toISOString().slice(11, 16)
}

export function CheckinMessagesPanel({ refreshKey, todayKey }: { refreshKey: number; todayKey?: string }) {
  const theme = useAppTheme()
  const [scope, setScope] = useState<CheckinMessageScope>('public')
  const [sort, setSort] = useState<CheckinMessageSort>('latest')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [state, setState] = useState<{ generation: number; key: string; data: CheckinMessagePage | null; failed: boolean } | null>(null)
  const generation = apiClient.getSessionGeneration()
  // Let the server choose today in Beijing, even if a previously mounted status is stale.
  const key = JSON.stringify([scope, sort, page, todayKey, refreshKey, retry])
  const cacheKey = JSON.stringify(['checkin-messages',beijingDay(),scope,sort,page])
  const cached = scope === 'public' ? publicMessageCache.peek<CheckinMessagePage>(cacheKey,15_000) : null
  const current = state?.generation === generation && state.key === key ? state : cached ? {generation,key,data:cached,failed:false} : null

  useFocusEffect(useCallback(() => {
    let active = true
    const owner = generation
    const prior=scope==='public'?publicMessageCache.peek<CheckinMessagePage>(cacheKey,15_000):null
    setState(prior?{generation:owner,key,data:prior,failed:false}:null)
    const loader=()=>checkinApi.messages({scope,sort,page})
    const request=scope==='public'?publicMessageCache.read(cacheKey,loader,5_000,refreshKey>0||retry>0):loader()
    void request.then(data => {
      if(data.date!==beijingDay()&&apiClient.getSessionGeneration()===owner)publicMessageCache.forget(cacheKey)
      if (active && apiClient.getSessionGeneration() === owner) setState({ generation: owner, key, data, failed: false })
    }).catch(() => {
      const fallback=scope==='public'&&apiClient.getSessionGeneration()===owner?publicMessageCache.peek<CheckinMessagePage>(cacheKey,15_000):null
      if (active && apiClient.getSessionGeneration() === owner) setState({ generation: owner, key, data: fallback, failed: true })
    })
    return () => { active = false }
  }, [scope, sort, page, key, generation, cacheKey,refreshKey,retry]))

  const pagination = current?.data?.pagination
  return <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
    <View style={styles.headingRow}>
      <Text style={[styles.heading, { color: theme.colors.text }]}>今日留言</Text>
      <Text style={[styles.muted, { color: theme.colors.textMuted }]}>{current?.data ? `${current.data.date} · ${pagination?.total} 条` : ''}</Text>
    </View>
    <View style={styles.filterRow}>
      {([{ value: 'public', label: '全院' }, { value: 'friends', label: '好友' }] as const).map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: scope === option.value }} onPress={() => { setScope(option.value); setPage(1) }} style={[styles.chip, { backgroundColor: scope === option.value ? theme.colors.accentSoft : theme.colors.surfaceMuted }]}><Text style={[styles.label, { color: scope === option.value ? theme.colors.accent : theme.colors.text }]}>{option.label}</Text></Pressable>)}
      <View style={{ flex: 1 }} />
      {([{ value: 'latest', label: '最新' }, { value: 'hot', label: '热门' }] as const).map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: sort === option.value }} onPress={() => { setSort(option.value); setPage(1) }} style={[styles.chip, { backgroundColor: sort === option.value ? theme.colors.accentSoft : theme.colors.surfaceMuted }]}><Text style={[styles.label, { color: sort === option.value ? theme.colors.accent : theme.colors.text }]}>{option.label}</Text></Pressable>)}
    </View>
    {!current ? <ActivityIndicator style={styles.loading} color={theme.colors.accent} /> : current.data?.messages.length ? current.data.messages.map(message => <View key={message.id} style={[styles.row, { borderTopColor: theme.colors.border }]}>
      <Avatar uid={message.author.uid} uri={message.author.avatarUrl} label={message.author.name} size={34} />
      <View style={styles.body}>
        <View style={styles.headingRow}><Text numberOfLines={1} style={[styles.author, { color: theme.colors.text }]}>{message.author.name}</Text><Text style={[styles.muted, { color: theme.colors.textMuted }]}>{formatTime(message.createdAt)}</Text></View>
        <Text selectable style={[styles.message, { color: theme.colors.text }]}>{message.content}</Text>
      </View>
    </View>) : current.failed ? null : <Text style={[styles.empty, { color: theme.colors.textMuted }]}>{scope === 'friends' ? '今日暂无好友留言' : '今日暂无留言'}</Text>}
    {current?.failed ? <ErrorView message="请稍后再试" onRetry={()=>setRetry(n=>n+1)} /> : null}
    {pagination && pagination.totalPages > 1 ? <View style={[styles.pagination, { borderTopColor: theme.colors.border }]}>
      <Pressable disabled={pagination.page <= 1} accessibilityRole="button" accessibilityState={{ disabled: pagination.page <= 1 }} onPress={() => setPage(pagination.page - 1)} style={styles.pageAction}><Text style={{ color: pagination.page <= 1 ? theme.colors.textMuted : theme.colors.accent }}>上一页</Text></Pressable>
      <Text style={[styles.muted, { color: theme.colors.textMuted }]}>{pagination.page} / {pagination.totalPages}</Text>
      <Pressable disabled={!pagination.hasMore} accessibilityRole="button" accessibilityState={{ disabled: !pagination.hasMore }} onPress={() => setPage(pagination.page + 1)} style={styles.pageAction}><Text style={{ color: pagination.hasMore ? theme.colors.accent : theme.colors.textMuted }}>下一页</Text></Pressable>
    </View> : null}
  </View>
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginTop: 10, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { fontSize: 16, fontWeight: '800' }, muted: { fontSize: 11, fontVariant: ['tabular-nums'] },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 3 },
  chip: { minHeight: 36, minWidth: 44, paddingHorizontal: 9, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }, label: { fontWeight: '600', fontSize: 12 },
  row: { paddingVertical: 11, flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, minWidth: 0 }, author: { flex: 1, fontSize: 13, fontWeight: '700' }, message: { fontSize: 14, lineHeight: 21, marginTop: 4 },
  loading: { paddingVertical: 18 }, empty: { textAlign: 'center', paddingVertical: 18, alignItems: 'center' },
  pagination: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, pageAction: { minHeight: 44, minWidth: 60, alignItems: 'center', justifyContent: 'center' },
})
