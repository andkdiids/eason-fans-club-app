import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

const periods = [['this_week', '本周'], ['last_week', '上周'], ['this_month', '本月'], ['last_month', '上月']] as const
type Period = typeof periods[number][0]
type Rankings = {
  range: { label: string }
  consultationRanking: { rank: number; userId: string; uid: number; nickname: string; count: number }[]
}

function ClinicRankings() {
  const theme = useAppTheme()
  const [period, setPeriod] = useState<Period>('this_week')
  const [reload, setReload] = useState(0)
  const [data, setData] = useState<{ period: Period; result: Rankings } | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useFocusEffect(useCallback(() => {
    let active = true
    setLoading(true)
    setError('')
    const query = new URLSearchParams({ period, view: 'consultations' })
    void apiClient.get<Rankings>('/api/admin/dashboard/rankings?' + query, { authenticated: true })
      .then(result => { if (active) setData({ period, result }) })
      .catch((cause: unknown) => {
        if (!active) return
        if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) setData(null)
        setError(getUserFacingErrorMessage(cause, '会诊榜暂时无法读取'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [period, reload]))
  const result = data?.period === period ? data.result : null
  return <FlatList data={result?.consultationRanking ?? []} keyExtractor={item => item.userId}
    contentContainerStyle={{ padding: 16, gap: 10 }} refreshing={loading} onRefresh={() => setReload(value => value + 1)}
    ListHeaderComponent={<View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {periods.map(([value, label]) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: period === value }}
          onPress={() => setPeriod(value)} style={{ padding: 8, backgroundColor: period === value ? theme.colors.surfaceMuted : theme.colors.surface }}>
          <Text style={{ color: theme.colors.text }}>{label}</Text>
        </Pressable>)}
      </View>
      {result ? <Text style={{ color: theme.colors.textMuted }}>{result.range.label}</Text> : null}
      {error ? <Pressable accessibilityRole="button" onPress={() => setReload(value => value + 1)}>
        <Text style={{ color: theme.colors.danger }}>{error} · 点击重试</Text>
      </Pressable> : null}
    </View>}
    ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} /> :
      !error ? <Text style={{ color: theme.colors.textMuted }}>本周期暂无有效会诊</Text> : null}
    renderItem={({ item }) => <View style={{ borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8, padding: 12, backgroundColor: theme.colors.surface }}>
      <Text style={{ color: theme.colors.text }}>第 {item.rank} 名 · {item.nickname}</Text>
      <Text style={{ color: theme.colors.textMuted }}>UID {item.uid} · 有效会诊 {item.count} 次</Text>
    </View>}
  />
}

export default function ClinicRankingsScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { user, status } = useAuth()
  const access = useNativeAdminAccess()
  return <Screen>
    <Pressable accessibilityRole="button" accessibilityLabel="返回后台管理" onPress={() => router.back()} style={{ padding: 16 }}>
      <Text style={{ color: theme.colors.accent }}>‹ 门诊会诊榜</Text>
    </Pressable>
    {access === 'allowed' && status === 'authenticated' && user?.id ? <ClinicRankings key={user.id} /> : null}
  </Screen>
}
