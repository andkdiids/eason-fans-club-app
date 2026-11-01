import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { materialRedemptionsApi, type MaterialOrder } from '@/src/api/material-redemptions'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'

export default function MaterialRedemptionOrderScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>()
  const id = Array.isArray(orderId) ? orderId[0] : orderId
  const theme = useAppTheme()
  const router = useRouter()
  const { status, sessionGeneration } = useAuth()
  const [order, setOrder] = useState<MaterialOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const loadGeneration = useRef(0)

  useEffect(() => { setOrder(null) }, [sessionGeneration])

  const load = useCallback(async () => {
    const requestGeneration = ++loadGeneration.current
    if (status === 'booting' || status === 'restoring') { setLoading(true); return }
    if (status !== 'authenticated') { setOrder(null); setError('登录后即可查看这条兑换记录。'); setLoading(false); return }
    if (!id) { setError('暂时无法打开这条记录，请返回后重试。'); setLoading(false); return }
    setLoading(true); setError(null)
    try {
      const nextOrder = await materialRedemptionsApi.order(id)
      if (loadGeneration.current === requestGeneration) setOrder(nextOrder)
    } catch (cause) {
      if (loadGeneration.current === requestGeneration) setError(getUserFacingErrorMessage(cause, '兑换记录暂时无法读取，请稍后重试。'))
    } finally {
      if (loadGeneration.current === requestGeneration) setLoading(false)
    }
  }, [id, status])
  useFocusEffect(useCallback(() => {
    void load()
    return () => { loadGeneration.current += 1 }
  }, [load, sessionGeneration]))

  const header = <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerSide}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
    <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>兑换记录</Text>
    <View style={styles.headerSide} />
  </View>

  if (loading && !order) return <Screen edges={['top']}><>{header}<View style={styles.state}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取兑换记录…</Text></View></></Screen>
  if (error && !order) return <Screen edges={['top']}><>{header}<ErrorView message={error} onRetry={() => status === 'authenticated' ? void load() : router.push('/(auth)/login' as never)} /></></Screen>
  if (!order) return <Screen edges={['top']}><>{header}<ErrorView message="暂时无法打开这条记录，请返回后重试。" onRetry={() => void load()} /></></Screen>

  return <Screen edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      {header}
      <RemoteImage uri={resolveMediaUrl(order.material.coverImageUrl)} label={order.material.title} style={styles.cover} />
      <Text style={[styles.title, { color: theme.colors.text }]}>{order.material.title}</Text>
      <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <InfoRow label="当前状态" value={order.statusLabel} color={theme.colors.accent} />
        <InfoRow label="数量" value={`${order.quantity}`} color={theme.colors.text} />
        <InfoRow label="本次使用" value={`${order.totalCost} 挂号费`} color={theme.colors.text} />
        <InfoRow label="兑换时间" value={order.createdAt ? formatServerDate(order.createdAt) : '—'} color={theme.colors.text} />
        <InfoRow label="领取截止" value={order.material.redeemEndAt ? formatServerDate(order.material.redeemEndAt) : '—'} color={theme.colors.text} />
        {order.redeemedAt ? <InfoRow label="领取时间" value={formatServerDate(order.redeemedAt)} color={theme.colors.text} /> : null}
        {order.expiredAt ? <InfoRow label="过期时间" value={formatServerDate(order.expiredAt)} color={theme.colors.text} /> : null}
      </View>
      {order.redeemCode ? <View style={[styles.codeCard, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={[styles.codeTitle, { color: theme.colors.text }]}>兑换码</Text><Text selectable style={[styles.code, { color: theme.colors.text }]}>{order.redeemCode}</Text><Text style={[styles.hint, { color: theme.colors.textMuted }]}>请按页面说明使用此兑换码。</Text></View> : null}
      {order.linkedActivity ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/event-center/[activityId]', params: { activityId: order.linkedActivity!.id } })} style={[styles.link, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent }}>查看活动：{order.linkedActivity.title}</Text></Pressable> : null}
    </ScrollView>
  </Screen>
}

function InfoRow({ label, value, color }: { label: string; value: string; color: string }) {
  return <View style={styles.infoRow}><Text style={{ color: '#737373' }}>{label}</Text><Text style={{ color, fontWeight: '600' }}>{value}</Text></View>
}

const styles = StyleSheet.create({
  header: { minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  headerSide: { width: 72, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  content: { paddingBottom: 28, gap: 14 },
  cover: { width: '100%', aspectRatio: 1.6, marginTop: 14 },
  title: { marginHorizontal: 16, fontSize: 20, lineHeight: 28, fontWeight: '700' },
  card: { marginHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 14, gap: 12 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  codeCard: { marginHorizontal: 16, borderRadius: 10, padding: 16, gap: 8, alignItems: 'center' },
  codeTitle: { fontSize: 14, fontWeight: '700' },
  code: { fontSize: 21, letterSpacing: 2, fontWeight: '800' },
  hint: { fontSize: 12, textAlign: 'center' },
  link: { marginHorizontal: 16, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  state: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10 },
})
