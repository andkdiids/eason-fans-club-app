import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient } from '@/src/api/client'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { displayReadCache, dailyDisplayKey, DAILY_DISPLAY_MAX_AGE } from '@/src/lib/display-read-cache'
import { ErrorView } from '@/src/components/ErrorView'
import { PrescriptionArtwork } from '@/src/components/PrescriptionSleeve'
import { PrescriptionSaveAction } from '@/src/components/PrescriptionSaveAction'
import { PrescriptionShareAction } from '@/src/components/PrescriptionShareAction'
import { Screen } from '@/src/components/Screen'
import { DailyPrescriptionDistribution } from '@/src/components/DailyPrescriptionDistribution'
import { PRESCRIPTION_DESIGN_CANVAS } from '@/src/lib/prescription-design'
import { isMutationRecoveryCandidate, prescriptionMutationCompleted } from '@/src/lib/mutation-recovery'
import { useNativePopupBlocker } from '@/src/lib/native-popup-priority'
import { useAppTheme } from '@/src/theme'
import type { PrescriptionStatus } from '@/src/types/phase5'

export default function DailyPrescriptionScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { width, height } = useWindowDimensions()
  const { status: authStatus, user } = useAuth()
  const [prescription, setPrescription] = useState<PrescriptionStatus | null>(() => authStatus === 'authenticated' ? displayReadCache.peek<PrescriptionStatus>(dailyDisplayKey('prescription'), DAILY_DISPLAY_MAX_AGE) : null)
  const [loading, setLoading] = useState(true)
  const [statusConfirmed, setStatusConfirmed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [distributionRefreshKey, setDistributionRefreshKey] = useState(0)
  const [loadError, setLoadError] = useState(false)
  const [drawError, setDrawError] = useState(false)
  const [pending, setPending] = useState(false)
  const mutationLock = useRef(false)
  const requestEpoch = useRef(0)
  const mounted = useRef(false)
  const [ownerGeneration] = useState(() => apiClient.getSessionGeneration())
  const isCurrent = useCallback(() => mounted.current && apiClient.getSessionGeneration() === ownerGeneration, [ownerGeneration])
  useNativePopupBlocker(pending)
  const artworkWidth = Math.max(0, Math.min(width - 56, 340, Math.max(190, (height - 250) * PRESCRIPTION_DESIGN_CANVAS.aspectRatio)))
  const artworkHeight = artworkWidth / PRESCRIPTION_DESIGN_CANVAS.aspectRatio

  const load = useCallback(async (refresh = false) => {
    if (!isCurrent() || mutationLock.current) return
    const epoch = ++requestEpoch.current
    setStatusConfirmed(false)
    if (refresh) { setRefreshing(true); setDistributionRefreshKey(value => value + 1) }
    else setLoading(true)
    setLoadError(false)
    try {
      const result = await displayReadCache.read(dailyDisplayKey('prescription'), prescriptionApi.status, 0, true)
      if (epoch === requestEpoch.current && isCurrent()) { setPrescription(result); setStatusConfirmed(true) }
    } catch (error) {
      if (epoch === requestEpoch.current && isCurrent()) { setLoadError(true); if (typeof error === 'object' && error && 'status' in error && [401,403,404].includes(Number(error.status))) setPrescription(null) }
    } finally {
      if (epoch === requestEpoch.current && isCurrent()) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [isCurrent])

  useEffect(() => {
    mounted.current = true
    if (authStatus === 'authenticated') void load()
    return () => { mounted.current = false; requestEpoch.current += 1 }
  }, [authStatus, load])

  const drawPrescription = async () => {
    if (!isCurrent() || mutationLock.current || loading || !statusConfirmed || !prescription || prescription.hasDrawn) return
    mutationLock.current = true
    displayReadCache.forget(dailyDisplayKey('prescription'))
    displayReadCache.forget(dailyDisplayKey('points'))
    requestEpoch.current += 1
    setPending(true)
    setDrawError(false)
    try {
      const result = await prescriptionApi.draw()
      if (isCurrent()) { setPrescription(result); setStatusConfirmed(true); displayReadCache.put(dailyDisplayKey('prescription'), result, ownerGeneration); setDistributionRefreshKey(value => value + 1) }
    } catch (error) {
      let recovered = false
      if (isCurrent() && isMutationRecoveryCandidate(error)) {
        try {
          const current = await prescriptionApi.status()
          if (isCurrent()) { setPrescription(current); setStatusConfirmed(true); displayReadCache.put(dailyDisplayKey('prescription'), current, ownerGeneration) }
          recovered = prescriptionMutationCompleted(current)
          if (recovered && isCurrent()) setDistributionRefreshKey(value => value + 1)
        } catch { /* leave the last confirmed state, do not award anything locally */ }
      }
      if (!recovered && isCurrent()) setDrawError(true)
    } finally {
      mutationLock.current = false
      if (isCurrent()) { setPending(false); setLoading(false); setRefreshing(false) }
    }
  }

  if (authStatus !== 'authenticated') return <Screen><ActivityIndicator style={styles.center} color={theme.colors.accent} /></Screen>
  return <Screen>
    <View style={styles.topBar}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.topAction}><Text style={[styles.link, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
      <Text style={[styles.title, { color: theme.colors.text }]}>每日处方</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/prescription-history')} style={[styles.topAction, styles.topRight]}><Text style={[styles.link, { color: theme.colors.accent }]}>历史</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}>
      <View style={styles.header}>
        <View><Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>每日处方 · 私家E院</Text><Text style={[styles.heading, { color: theme.colors.text }]}>给今天的自己，开一首歌。</Text></View>
        <Text style={[styles.date, { color: theme.colors.textMuted }]}>{prescription?.todayDateKey || '今天'}</Text>
      </View>
      {loadError ? <ErrorView message="处方状态暂时无法加载" onRetry={() => void load()} /> : null}
      {loading && !prescription ? <ActivityIndicator style={styles.center} color={theme.colors.accent} /> : null}
      {prescription ? <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <View style={styles.statusRow}>
          <Text style={[styles.status, { color: prescription.hasDrawn ? theme.colors.success : theme.colors.text }]}>{prescription.hasDrawn ? '✓ 今日已领取' : '今日未领取处方'}</Text>
          {prescription.hasDrawn && prescription.draw ? <Text style={[styles.reward, { color: theme.colors.success }]}>+{prescription.draw.points} 挂号费</Text> : null}
        </View>
        {prescription.draw?.lyric ? <>
          <View style={{ width: artworkWidth, height: artworkHeight, alignSelf: 'center', overflow: 'hidden', borderRadius: 4, marginTop: 12 }}>
            <PrescriptionArtwork draw={prescription.draw} width={artworkWidth} height={artworkHeight} uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} />
          </View>
          <View style={styles.actions}>
            <Text numberOfLines={1} style={[styles.songTitle, { color: theme.colors.text }]}>{prescription.draw.lyric.songTitle}</Text>
            <PrescriptionSaveAction draw={prescription.draw} compact uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} />
            <PrescriptionShareAction draw={prescription.draw} compact uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} />
          </View>
        </> : <View style={[styles.placeholder, { backgroundColor: theme.colors.surfaceMuted }]}>
          <View style={[styles.vinyl, { borderColor: theme.colors.textMuted, backgroundColor: theme.isDark ? '#141414' : '#222529' }]}>
            <View style={[styles.vinylRidge, { borderColor: '#494C4E' }]} /><View style={styles.vinylLabel}><View style={styles.vinylHole} /></View>
          </View>
          <Text style={[styles.placeholderTitle, { color: theme.colors.text }]}>{prescription.hasDrawn ? '今日处方暂无歌词内容' : '今天的歌，还在等待你'}</Text>
          {!prescription.hasDrawn ? <Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>领取后查看今日歌词</Text> : null}
        </View>}
        {drawError ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>医生还未上班，请稍后再来</Text> : null}
        {!prescription.hasDrawn ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: pending || loading || !statusConfirmed }} disabled={pending || loading || !statusConfirmed} onPress={() => void drawPrescription()} style={({ pressed }) => [styles.primary, { backgroundColor: theme.colors.accent, opacity: pending || loading || !statusConfirmed ? 0.55 : pressed ? 0.85 : 1 }]}>{pending ? <ActivityIndicator color={theme.colors.background} /> : <Text style={[styles.primaryText, { color: theme.colors.background }]}>领取今日处方</Text>}</Pressable> : null}
      </View> : null}
      {apiClient.getSessionGeneration() === ownerGeneration ? <DailyPrescriptionDistribution refreshKey={distributionRefreshKey} /> : null}
      <Pressable accessibilityRole="button" onPress={() => router.push('/prescription-history')} style={({ pressed }) => [styles.history, { backgroundColor: pressed ? theme.colors.accentSoft : theme.colors.surfaceMuted }]}>
        <View style={styles.historyCopy}><Text style={[styles.historyTitle, { color: theme.colors.text }]}>我的处方唱片架</Text><Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>查看往日处方</Text></View>
        <Text style={[styles.link, { color: theme.colors.accent }]}>查看 ›</Text>
      </Pressable>
    </ScrollView>
  </Screen>
}
const styles = StyleSheet.create({
  topBar: { minHeight: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, topAction: { minWidth: 56, minHeight: 44, justifyContent: 'center' }, topRight: { alignItems: 'flex-end' }, title: { fontSize: 18, fontWeight: '800' }, link: { fontSize: 14, fontWeight: '600' },
  content: { paddingHorizontal: 14, paddingBottom: 24, gap: 10 }, center: { paddingVertical: 24 },
  header: { marginTop: 3, paddingBottom: 3, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5 }, eyebrow: { fontSize: 11, lineHeight: 16 }, heading: { marginTop: 3, fontSize: 18, fontWeight: '800' }, date: { fontSize: 11, lineHeight: 16 },
  card: { padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 }, statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, status: { fontSize: 14, fontWeight: '700' }, reward: { fontSize: 13, fontWeight: '700' },
  actions: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, flexWrap: 'wrap' }, songTitle: { fontSize: 13, fontWeight: '700', flex: 1, minWidth: 60 },
  placeholder: { borderRadius: 6, marginTop: 10, paddingVertical: 18, alignItems: 'center', gap: 4 }, vinyl: { width: 86, height: 86, borderRadius: 43, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 7 }, vinylRidge: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, position: 'absolute' }, vinylLabel: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#E7B750', alignItems: 'center', justifyContent: 'center' }, vinylHole: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#222529' }, placeholderTitle: { fontSize: 14, fontWeight: '700' },
  error: { marginTop: 8, fontSize: 13 }, primary: { minHeight: 44, borderRadius: 7, alignItems: 'center', justifyContent: 'center', marginTop: 12 }, primaryText: { fontSize: 15, fontWeight: '800' },
  history: { minHeight: 58, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }, historyCopy: { flex: 1, gap: 2 }, historyTitle: { fontSize: 15, fontWeight: '700' },
})
