import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { materialRedemptionsApi, type MaterialOrder } from '@/src/api/material-redemptions'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'

export default function MyMaterialRedemptionsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { authReady, status: authStatus, sessionGeneration } = useAuth()
  const canLoadAccountData = authReady && authStatus === 'authenticated'
  const sessionGenerationRef = useRef(sessionGeneration)
  useLayoutEffect(() => { sessionGenerationRef.current = sessionGeneration }, [sessionGeneration])
  const requestSequence = useRef(0)
  const [orders, setOrders] = useState<MaterialOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (refresh = false) => {
    const requestId = ++requestSequence.current
    const requestedGeneration = sessionGeneration
    if (!canLoadAccountData) {
      setOrders([])
      setError(authReady ? '登录后可查看兑换记录。' : null)
      setLoading(!authReady)
      setRefreshing(false)
      return
    }
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const nextOrders = await materialRedemptionsApi.mine()
      if (requestId === requestSequence.current && requestedGeneration === sessionGenerationRef.current) setOrders(nextOrders)
    } catch (cause) {
      if (requestId === requestSequence.current && requestedGeneration === sessionGenerationRef.current) setError(getUserFacingErrorMessage(cause, '兑换记录暂时无法读取，请稍后重试。'))
    } finally {
      if (requestId === requestSequence.current && requestedGeneration === sessionGenerationRef.current) { setLoading(false); setRefreshing(false) }
    }
  }, [authReady, canLoadAccountData, sessionGeneration])

  useEffect(() => {
    requestSequence.current += 1
    setOrders([])
    setError(null)
    setLoading(!authReady)
    setRefreshing(false)
  }, [authReady, sessionGeneration])

  useFocusEffect(useCallback(() => {
    if (!canLoadAccountData) {
      requestSequence.current += 1
      setOrders([])
      setError(authReady ? '登录后可查看兑换记录。' : null)
      setLoading(!authReady)
      setRefreshing(false)
      return () => { requestSequence.current += 1 }
    }
    void load()
    return () => { requestSequence.current += 1 }
  }, [authReady, canLoadAccountData, load]))

  const header = <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerSide}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
    <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>我的兑换</Text>
    <View style={styles.headerSide} />
  </View>

  if (loading && !orders.length) return <Screen edges={['top']}><>{header}<View style={styles.state}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取兑换记录…</Text></View></></Screen>
  if (authReady && authStatus !== 'authenticated') return <Screen edges={['top']}><>{header}<View style={styles.state}><Text style={{ color: theme.colors.textMuted }}>登录后可查看兑换记录。</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')}><Text style={{ color: theme.colors.accent, padding: 10 }}>登录</Text></Pressable></View></></Screen>
  if (error && !orders.length) return <Screen edges={['top']}><>{header}<ErrorView message={error} onRetry={() => void load(true)} /></></Screen>

  return <Screen edges={['top']}>
    <FlatList
      data={orders}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={<>{header}{error ? <Text accessibilityRole="alert" style={[styles.inlineError, { color: theme.colors.danger }]}>{error}</Text> : null}</>}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      ListEmptyComponent={<View style={styles.state}><Text style={{ color: theme.colors.textMuted }}>还没有兑换记录。</Text><Pressable accessibilityRole="button" onPress={() => router.replace('/material-redemptions')}><Text style={{ color: theme.colors.accent, padding: 10 }}>查看可兑换项目</Text></Pressable></View>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/material-redemptions/[orderId]', params: { orderId: item.id } })} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <RemoteImage uri={resolveMediaUrl(item.material.coverImageUrl)} label={item.material.title} style={styles.cover} />
        <View style={styles.body}>
          <View style={styles.titleRow}><Text numberOfLines={2} style={[styles.title, { color: theme.colors.text }]}>{item.material.title}</Text><Text style={[styles.status, { color: item.status === 'PENDING' ? theme.colors.accent : theme.colors.textMuted }]}>{item.statusLabel}</Text></View>
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>数量 {item.quantity} · {item.totalCost} 挂号费</Text>
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>兑换时间：{item.createdAt ? formatServerDate(item.createdAt) : '—'}</Text>
        </View>
      </Pressable>}
    />
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  headerSide: { width: 72, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  list: { paddingBottom: 20 },
  card: { marginHorizontal: 14, marginTop: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 1.8 },
  body: { padding: 14, gap: 7 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  status: { fontSize: 12, paddingTop: 3 },
  meta: { fontSize: 12, lineHeight: 18 },
  state: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  inlineError: { paddingHorizontal: 16, paddingVertical: 10 },
})
