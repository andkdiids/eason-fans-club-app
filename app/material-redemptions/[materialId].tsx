import { attributeMaterialReminderWithRetry } from '@/src/api/material-reminders'
import * as Crypto from 'expo-crypto'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { materialRedemptionsApi, type MaterialDetail, type MaterialOrder } from '@/src/api/material-redemptions'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'

export default function MaterialRedemptionDetailScreen() {
  const { materialId, reminder } = useLocalSearchParams<{ materialId: string; reminder?:string }>()
  const exposure=typeof reminder==='string'&&/^[A-Za-z0-9_-]{1,191}$/.test(reminder)?reminder:undefined
  const id = Array.isArray(materialId) ? materialId[0] : materialId
  const theme = useAppTheme()
  const router = useRouter()
  const { status, sessionGeneration } = useAuth()
  const [detail, setDetail] = useState<MaterialDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<MaterialOrder | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const requestLock = useRef(false)
  const idempotencyKey = useRef<string | null>(null)
  const loadGeneration = useRef(0)
  const exchangeGeneration = useRef(0)
  const sessionGenerationRef = useRef(sessionGeneration)

  useLayoutEffect(() => {
    sessionGenerationRef.current = sessionGeneration
  }, [sessionGeneration])

  useEffect(() => {
    exchangeGeneration.current += 1
    idempotencyKey.current = null
    setDetail(null)
    setOrder(null)
    setActionError(null)
  }, [sessionGeneration])

  const load = useCallback(async () => {
    const requestGeneration = ++loadGeneration.current
    if (status === 'booting' || status === 'restoring') { setLoading(true); return }
    if (!id) { setError('暂时无法打开该项目，请返回后重试。'); setLoading(false); return }
    setLoading(true)
    setError(null)
    try {
      const nextDetail = await materialRedemptionsApi.detail(id)
      if (loadGeneration.current === requestGeneration) setDetail(nextDetail)
    } catch (cause) {
      if (loadGeneration.current === requestGeneration) setError(getUserFacingErrorMessage(cause, '兑换项目暂时无法读取，请稍后重试。'))
    } finally {
      if (loadGeneration.current === requestGeneration) setLoading(false)
    }
  }, [id, status])
  useFocusEffect(useCallback(() => {
    void load()
    return () => { loadGeneration.current += 1 }
  }, [load, sessionGeneration]))

  const exchange = async () => {
    if (!id || !detail?.eligibility?.canExchange || requestLock.current || order) return
    requestLock.current = true
    setBusy(true)
    setActionError(null)
    idempotencyKey.current ||= Crypto.randomUUID()
    const operationKey = idempotencyKey.current
    const operationGeneration = ++exchangeGeneration.current
    const operationSessionGeneration = sessionGenerationRef.current
    try {
      const result = await materialRedemptionsApi.exchange(id, { quantity: 1, idempotencyKey: operationKey })
      if (sessionGenerationRef.current !== operationSessionGeneration || exchangeGeneration.current !== operationGeneration) return
      setOrder(result)
      if(exposure)void attributeMaterialReminderWithRetry(exposure,result.id)
      if (idempotencyKey.current === operationKey) idempotencyKey.current = null
      await load()
    } catch (cause) {
      if (sessionGenerationRef.current === operationSessionGeneration && exchangeGeneration.current === operationGeneration) {
        setActionError(getUserFacingErrorMessage(cause, '兑换暂未完成。请先查看“我的兑换”；如需重试，将继续使用同一笔请求。'))
      }
    } finally {
      requestLock.current = false
      setBusy(false)
    }
  }

  const header = <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerSide}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
    <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>兑换详情</Text>
    <Pressable accessibilityRole="button" onPress={() => router.push('/material-redemptions/me')} style={styles.headerSide}><Text style={{ color: theme.colors.accent }}>我的兑换</Text></Pressable>
  </View>

  if (loading && !detail) return <Screen edges={['top']}><>{header}<View style={styles.state}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取项目…</Text></View></></Screen>
  if (error && !detail) return <Screen edges={['top']}><>{header}<ErrorView message={error} onRetry={() => void load()} /></></Screen>
  if (!detail) return <Screen edges={['top']}><>{header}<ErrorView message="暂时无法打开该项目，请返回后重试。" onRetry={() => void load()} /></></Screen>

  const { material, eligibility } = detail
  const canExchange = status === 'authenticated' && eligibility?.canExchange === true && !material.isActivityBound && !order
  const buttonLabel = order ? '兑换成功' : status !== 'authenticated' ? '登录后查看兑换资格' : material.isActivityBound ? '查看活动详情' : eligibility?.canExchange ? '确认兑换' : material.stateLabel

  return <Screen edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      {header}
      <RemoteImage uri={resolveMediaUrl(material.coverImageUrl)} label={material.title} resizeMode="contain" style={[styles.cover, { backgroundColor: theme.colors.surfaceMuted }]} />
      <View style={styles.titleLine}><Text style={[styles.title, { color: theme.colors.text }]}>{material.title}</Text>
        <Text style={[styles.stateLabel, { color: theme.colors.accent }]}>{material.stateLabel}</Text></View>
      {material.description ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>{material.description}</Text> : null}
      <View style={[styles.infoCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <InfoRow label="兑换所需" value={material.isActivityBound ? '按活动规则参与' : `${material.cost} 挂号费`} color={theme.colors.text} />
        <InfoRow label="剩余数量" value={`${material.stockRemaining}`} color={theme.colors.text} />
        <InfoRow label="兑换截止" value={material.exchangeEndAt ? formatServerDate(material.exchangeEndAt) : '以页面状态为准'} color={theme.colors.text} />
        {detail.currentBalance !== null ? <InfoRow label="当前余额" value={`${detail.currentBalance}`} color={theme.colors.text} /> : null}
      </View>
      {material.rules.length ? <View style={styles.section}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>兑换条件</Text>{material.rules.map((rule, index) => <Text key={`${rule.type}:${index}`} style={[styles.body, { color: theme.colors.textMuted }]}>• {rule.label}</Text>)}</View> : null}
      {eligibility?.reasons.map((reason, index) => <Text key={`${reason}:${index}`} style={[styles.body, { color: theme.colors.textMuted }]}>{reason}</Text>) ?? null}
      {material.linkedActivity ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/event-center/[activityId]', params: { activityId: material.linkedActivity!.id,...(exposure?{reminder:exposure}:{}) } })} style={[styles.link, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent }}>查看活动：{material.linkedActivity.title}</Text></Pressable> : null}
      {material.instructions ? <View style={styles.section}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>领取说明</Text><Text style={[styles.body, { color: theme.colors.textMuted }]}>{material.instructions}</Text></View> : null}
      {order ? <View accessibilityRole="alert" style={[styles.success, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={[styles.sectionTitle, { color: theme.colors.success }]}>兑换已确认</Text><Text style={{ color: theme.colors.text }}>兑换码：{order.redeemCode}</Text><Text style={{ color: theme.colors.textMuted }}>请在 {formatServerDate(order.material.redeemEndAt)} 前完成领取。</Text><Pressable accessibilityRole="button" onPress={() => router.push('/material-redemptions/me')}><Text style={{ color: theme.colors.accent }}>查看我的兑换</Text></Pressable></View> : null}
      {actionError ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{actionError}</Text> : null}
      {!order && status === 'unauthenticated' ? <Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonText}>登录</Text></Pressable> : null}
      {material.isActivityBound && material.linkedActivity ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/event-center/[activityId]', params: { activityId: material.linkedActivity!.id } })} style={[styles.button, { backgroundColor: theme.colors.accent }]}><Text style={styles.buttonText}>前往活动</Text></Pressable> : !order && status === 'authenticated' ? <Pressable accessibilityRole="button" disabled={!canExchange || busy} onPress={() => void exchange()} style={[styles.button, { backgroundColor: theme.colors.accent, opacity: canExchange && !busy ? 1 : 0.55 }]}>{busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{buttonLabel}</Text>}</Pressable> : null}
    </ScrollView>
  </Screen>
}

function InfoRow({ label, value, color }: { label: string; value: string; color: string }) {
  return <View style={styles.infoRow}><Text style={{ color: '#737373' }}>{label}</Text><Text style={{ color, fontWeight: '600' }}>{value}</Text></View>
}

const styles = StyleSheet.create({
  header: { minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  headerSide: { minWidth: 64, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  content: { paddingBottom: 20, gap: 8 },
  cover: { width: '100%', aspectRatio: 1.9, marginTop: 8 },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginHorizontal: 12, gap: 8 },
  title: { flex: 1, minWidth: 0, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  stateLabel: { fontSize: 12, fontWeight: '600' },
  body: { marginHorizontal: 16, fontSize: 14, lineHeight: 21 },
  infoCard: { marginHorizontal: 12, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, gap: 7 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  section: { marginHorizontal: 12, gap: 5 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  link: { marginHorizontal: 16, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  success: { marginHorizontal: 16, padding: 14, borderRadius: 10, gap: 9 },
  error: { marginHorizontal: 16, lineHeight: 20 },
  button: { minHeight: 50, borderRadius: 9, marginHorizontal: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  state: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10 },
})
