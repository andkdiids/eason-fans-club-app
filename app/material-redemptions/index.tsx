import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { materialRedemptionsApi, type PublicMaterial } from '@/src/api/material-redemptions'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'

export default function MaterialRedemptionsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const [items, setItems] = useState<PublicMaterial[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      setItems(await materialRedemptionsApi.list())
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '兑换项目暂时无法读取，请稍后重试。'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(useCallback(() => { void load(); return undefined }, [load]))

  const header = <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerSide}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
    <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>还有什么可以送给你</Text>
    <Pressable accessibilityRole="button" onPress={() => router.push('/material-redemptions/me')} style={styles.headerSide}><Text style={{ color: theme.colors.accent }}>我的兑换</Text></Pressable>
  </View>

  if (loading && !items.length) return <Screen edges={['top']}><>{header}<View style={styles.state}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取兑换项目…</Text></View></></Screen>
  if (error && !items.length) return <Screen edges={['top']}><>{header}<ErrorView message={error} onRetry={() => void load(true)} /></></Screen>

  return <Screen edges={['top']}>
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={<>{header}{error ? <Text accessibilityRole="alert" style={[styles.inlineError, { color: theme.colors.danger }]}>{error}</Text> : null}</>}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      ListEmptyComponent={<View style={styles.state}><Text style={{ color: theme.colors.textMuted }}>目前没有可展示的兑换项目。</Text></View>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/material-redemptions/[materialId]', params: { materialId: item.id } })} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <RemoteImage uri={resolveMediaUrl(item.coverImageUrl)} label={item.title} resizeMode="contain" style={[styles.cover, { backgroundColor: theme.colors.surfaceMuted }]} />
        <View style={styles.body}>
          <View style={styles.titleRow}><Text numberOfLines={2} style={[styles.title, { color: theme.colors.text }]}>{item.title}</Text><Text style={[styles.stateLabel, { color: item.state === 'ACTIVE' ? theme.colors.success : theme.colors.textMuted }]}>{item.stateLabel}</Text></View>
          {item.description ? <Text numberOfLines={2} style={[styles.description, { color: theme.colors.textMuted }]}>{item.description}</Text> : null}
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{item.isActivityBound ? '活动相关' : `${item.cost} 挂号费`}{` · 剩余 ${item.stockRemaining}`}</Text>
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>兑换截止：{item.exchangeEndAt ? formatServerDate(item.exchangeEndAt) : '以页面状态为准'}</Text>
        </View>
      </Pressable>}
    />
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  headerSide: { minWidth: 64, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  list: { paddingBottom: 20 },
  card: { marginHorizontal: 10, marginTop: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', padding: 8, gap: 9 },
  cover: { width: 96, height: 80, borderRadius: 5 },
  body: { flex: 1, minWidth: 0, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6, rowGap: 2 },
  title: { flexBasis: '100%', fontSize: 14, lineHeight: 19, fontWeight: '700' },
  stateLabel: { fontSize: 11, fontWeight: '600' },
  description: { fontSize: 12, lineHeight: 17 },
  meta: { fontSize: 11, lineHeight: 16 },
  state: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  inlineError: { paddingHorizontal: 16, paddingVertical: 10 },
})
