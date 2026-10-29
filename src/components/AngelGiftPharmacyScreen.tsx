import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { angelGiftApi } from '@/src/api/angel-gift'
import type { AngelGiftPageData, AngelGiftRecycleAllResult } from '@/src/types/angel-gift'
import { Screen } from '@/src/components/Screen'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'

function ActionButton({ title, onPress, disabled, loading }: { title: string; onPress: () => void; disabled?: boolean; loading?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(loading) }} disabled={disabled} onPress={onPress} style={[styles.action, { backgroundColor: disabled ? theme.colors.surfaceMuted : theme.colors.accent, borderColor: theme.colors.border }]}>{loading ? <ActivityIndicator color={theme.colors.text} size="small" /> : null}<Text style={[styles.actionText, { color: disabled ? theme.colors.textMuted : '#FFFFFF' }]}>{title}</Text></Pressable>
}

export function AngelGiftPharmacyScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const params = useLocalSearchParams<{ campaignId?: string }>()
  const campaignId = typeof params.campaignId === 'string' ? params.campaignId : undefined
  const { status: authStatus } = useAuth()
  const [page, setPage] = useState<AngelGiftPageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [recycling, setRecycling] = useState(false)
  const [confirmVisible, setConfirmVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastResult, setLastResult] = useState<AngelGiftRecycleAllResult | null>(null)
  const retryKey = useRef<string | null>(null)
  const recycleLock = useRef(false)
  const mounted = useRef(true)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const next = await angelGiftApi.status(campaignId)
      if (campaignId && next.campaign?.id !== campaignId) throw new Error('CAMPAIGN_MISMATCH')
      if (mounted.current) setPage(next)
    } catch {
      if (mounted.current) setError('暂时无法读取余药数量，请稍后重试。')
    } finally {
      if (mounted.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [campaignId])

  useEffect(() => {
    mounted.current = true
    if (authStatus === 'authenticated') void load()
    return () => { mounted.current = false }
  }, [authStatus, load])

  const duplicate = page?.duplicate ?? null

  const recycle = useCallback(async () => {
    if (recycleLock.current || recycling || !duplicate || duplicate.recyclableCount <= 0) return
    recycleLock.current = true
    const idempotencyKey = retryKey.current || randomUUID()
    retryKey.current = idempotencyKey
    setRecycling(true)
    setError(null)
    try {
      const result = await angelGiftApi.recycleAll(idempotencyKey, campaignId)
      if (!mounted.current) return
      if (campaignId && result.campaignId !== campaignId) throw new Error('CAMPAIGN_MISMATCH')
      setLastResult(result)
      const next = result.page || await angelGiftApi.status(campaignId)
      if (campaignId && next.campaign?.id !== campaignId) throw new Error('CAMPAIGN_MISMATCH')
      if (mounted.current) setPage(next)
      retryKey.current = null
    } catch {
      if (mounted.current) setError('回收暂时未能确认。可以重试；重复请求会使用同一请求标识。')
    } finally {
      recycleLock.current = false
      if (mounted.current) setRecycling(false)
    }
  }, [campaignId, duplicate, recycling])

  const confirmRecycle = () => {
    if (!duplicate || duplicate.recyclableCount <= 0) return
    setConfirmVisible(true)
  }

  if (loading && !page) return <Screen><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取余药架…</Text></View></Screen>

  return <Screen>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回天使的礼物" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent, fontSize: 16 }}>‹ 返回</Text></Pressable>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>余药架</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="刷新余药架" onPress={() => void load(true)} style={styles.refresh}><Text style={{ color: theme.colors.accent, fontSize: 22 }}>↻</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}>
      <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>重复获得的勋章会存入余药架，可按当前规则进行回收。</Text>
      {error ? <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
      {!duplicate ? <View style={[styles.unknown, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={{ color: theme.colors.textMuted }}>暂时无法读取余药数量，请稍后刷新。</Text></View> : <>
        <View style={[styles.summary, { borderBottomColor: theme.colors.border }]}>
          <Text style={[styles.count, { color: theme.colors.text }]}>{duplicate.total} 枚余药</Text>
          {duplicate.required !== null ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>每 {duplicate.required} 枚相同勋章组成一个完整兑换组合</Text> : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>当前没有可用的完整兑换组合</Text>}
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>可回收 {duplicate.recyclableCount} 枚 · {duplicate.recyclableTypeCount} 种</Text>
          <Text style={[styles.reward, { color: theme.colors.success }]}>预计挂号费 +{duplicate.recyclableReward}</Text>
        </View>
        <Text style={[styles.section, { color: theme.colors.text }]}>按勋章查看</Text>
        {duplicate.byBadge.length ? duplicate.byBadge.map((item) => <View key={item.badgeId} style={[styles.inventoryRow, { borderBottomColor: theme.colors.border }]}>
          {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.badge} resizeMode="contain" accessibilityLabel={item.badgeName} /> : <View style={[styles.badge, styles.badgeFallback]}><Text style={{ color: theme.colors.accent }}>✦</Text></View>}
          <Text style={[styles.badgeName, { color: theme.colors.text }]} numberOfLines={2}>{item.badgeName}</Text>
          <Text style={[styles.quantity, { color: theme.colors.textMuted }]}>× {item.quantity}</Text>
        </View>) : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>目前没有重复勋章。</Text>}
        <Text style={[styles.rule, { color: theme.colors.textMuted }]}>批量回收仅处理当前符合完整组合规则的部分；剩余不足一组的余药会继续保留在架上。</Text>
        {lastResult ? <Text accessibilityLiveRegion="polite" style={[styles.success, { color: theme.colors.success }]}>已回收 {lastResult.recycledCount} 枚 · 挂号费 +{lastResult.rewardAmount} · 当前余额 {lastResult.balance}</Text> : null}
        <ActionButton title={recycling ? '正在回收…' : '批量回收可兑换余药'} onPress={confirmRecycle} disabled={recycling || duplicate.recyclableCount <= 0} loading={recycling} />
      </>}
    </ScrollView>
    {confirmVisible && duplicate ? <Modal visible={confirmVisible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setConfirmVisible(false)}>
      <View style={[styles.dialogScrim, { backgroundColor: theme.colors.modalScrim }]}>
        <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text accessibilityRole="header" style={[styles.dialogTitle, { color: theme.colors.text }]}>回收余药？</Text>
          <Text style={[styles.dialogBody, { color: theme.colors.textMuted }]}>
            本次可回收 {duplicate.recyclableCount} 枚余药，预计获得 {duplicate.recyclableReward} 挂号费。确认后将按照当前回收规则完成兑换。
          </Text>
          <View style={styles.dialogActions}>
            <Pressable accessibilityRole="button" accessibilityState={{ busy: recycling, disabled: recycling }} disabled={recycling} onPress={() => { setConfirmVisible(false); void recycle() }} style={[styles.dialogPrimary, { backgroundColor: theme.isDark ? '#A88E54' : '#E8D9B2', borderColor: theme.isDark ? '#75694D' : '#D9C99E' }]}>
              {recycling ? <ActivityIndicator size="small" color={theme.isDark ? '#17150F' : '#393326'} /> : null}
              <Text style={[styles.dialogButtonText, { color: theme.isDark ? '#17150F' : '#393326' }]}>确认回收</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirmVisible(false)} style={[styles.dialogSecondary, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}>
              <Text style={[styles.dialogButtonText, { color: theme.colors.text }]}>取消</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal> : null}
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 58, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  back: { width: 70, minHeight: 44, justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '700' },
  refresh: { width: 70, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  subtitle: { fontSize: 13, lineHeight: 20, marginTop: 18, marginBottom: 14 },
  summary: { paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, gap: 6 },
  count: { fontSize: 23, fontWeight: '700' },
  meta: { fontSize: 13, lineHeight: 19 },
  reward: { marginTop: 4, fontSize: 15, fontWeight: '700' },
  section: { marginTop: 22, marginBottom: 6, fontSize: 16, fontWeight: '700' },
  inventoryRow: { minHeight: 70, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  badge: { width: 48, height: 48 },
  badgeFallback: { alignItems: 'center', justifyContent: 'center' },
  badgeName: { flex: 1, fontSize: 14, fontWeight: '600' },
  quantity: { fontSize: 14, fontWeight: '700' },
  rule: { marginTop: 18, marginBottom: 16, fontSize: 12, lineHeight: 19 },
  success: { marginBottom: 14, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  error: { marginTop: 14, fontSize: 13, lineHeight: 19 },
  unknown: { marginTop: 10, padding: 14, borderRadius: 8 },
  action: { minHeight: 48, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  actionText: { fontSize: 15, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  dialogScrim: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  dialog: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 20, gap: 12 },
  dialogTitle: { fontSize: 18, fontWeight: '700' },
  dialogBody: { fontSize: 14, lineHeight: 21 },
  dialogActions: { flexDirection: 'column', gap: 8, marginTop: 6 },
  dialogSecondary: { width: '100%', minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  dialogPrimary: { width: '100%', minHeight: 48, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 8, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14 },
  dialogButtonText: { fontSize: 14, fontWeight: '600' },
  dialogPrimaryText: { color: '#FFFFFF' },
})
