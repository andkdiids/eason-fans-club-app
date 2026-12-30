import { useCallback, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { apiClient } from '@/src/api/client'
import { prescriptionApi } from '@/src/api/prescription'
import { useAppTheme } from '@/src/theme'
import type { PrescriptionDistribution } from '@/src/lib/native-daily-read'

const percent = (tenths: number) => (tenths / 10).toFixed(1) + '%'

export function DailyPrescriptionDistribution({ refreshKey }: { refreshKey: number }) {
  const theme = useAppTheme()
  const [retry, setRetry] = useState(0)
  const [state, setState] = useState<{ generation: number; key: string; data: PrescriptionDistribution | null; failed: boolean } | null>(null)
  const generation = apiClient.getSessionGeneration()
  const key = JSON.stringify([refreshKey, retry])
  const current = state?.generation === generation && state.key === key ? state : null

  useFocusEffect(useCallback(() => {
    let active = true, pending = false
    const owner = generation
    setState(null)
    const read = async () => {
      if (!active || pending || apiClient.getSessionGeneration() !== owner || AppState.currentState === 'background' || AppState.currentState === 'inactive') return
      pending = true
      try {
        const data = await prescriptionApi.distribution()
        if (active && apiClient.getSessionGeneration() === owner) setState({ generation: owner, key, data, failed: false })
      } catch {
        if (active && apiClient.getSessionGeneration() === owner) setState({ generation: owner, key, data: null, failed: true })
      } finally { pending = false }
    }
    void read()
    const timer = setInterval(() => void read(), 60_000)
    const subscription = AppState.addEventListener('change', value => { if (value === 'active') void read() })
    return () => { active = false; clearInterval(timer); subscription.remove() }
  }, [key, generation]))

  // Date comes from the server snapshot rather than the device's timezone.
  const data = current?.data ?? null
  return <View accessibilityLabel="今日挂号费分布" style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
    <View style={styles.header}><Text style={[styles.title, { color: theme.colors.text }]}>今日挂号费分布</Text><Text style={[styles.label, { color: theme.colors.textMuted }]}>{data ? `${data.total} 人已领取` : '全院统计'}</Text></View>
    {data ? <>
      <View style={styles.columns}>{data.ranges.map((range, index) => <View key={range.min} style={[styles.cell, index > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.border }]}>
        <Text style={[styles.label, { color: theme.colors.textMuted }]}>{range.min}–{range.max}</Text>
        <Text style={[styles.percent, { color: theme.colors.accent }]}>{data.total ? percent(range.percentTenths) : '—'}</Text>
        <Text style={[styles.label, { color: theme.colors.textMuted }]}>{range.count} 人</Text>
        <View style={[styles.track, { backgroundColor: theme.colors.surfaceMuted }]}><View style={{ backgroundColor: theme.colors.accent, width: `${range.percentTenths / 10}%`, height: '100%', borderRadius: 3 }} /></View>
      </View>)}</View>
      {!data.total ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>今日暂无确认到账记录</Text> : null}
      {data.outside.count > 0 ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>常规区间外：{data.outside.count} 人（{percent(data.outside.percentTenths)}）</Text> : null}
      {data.unverified > 0 ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>另有 {data.unverified} 条领取记录未确认到账，未计入。</Text> : null}
    </> : current ? <Pressable accessibilityRole="button" onPress={() => setRetry(n => n + 1)} style={styles.unavailable}><Text style={[styles.label, { color: theme.colors.textMuted }]}>统计暂不可用，不影响领取处方</Text><Text style={[styles.label, { color: theme.colors.accent }]}>重试</Text></Pressable> : <ActivityIndicator style={styles.loading} color={theme.colors.accent} />}
  </View>
}
const styles = StyleSheet.create({
  card: { padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }, title: { fontSize: 15, fontWeight: '800' }, label: { fontSize: 12, fontVariant: ['tabular-nums'] },
  columns: { flexDirection: 'row', marginTop: 10 }, cell: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 6, gap: 3 }, percent: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] }, track: { height: 4, width: '82%', borderRadius: 3, overflow: 'hidden', marginTop: 2 },
  note: { fontSize: 11, marginTop: 5 }, unavailable: { minHeight: 40, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, loading: { paddingVertical: 12 },
})
