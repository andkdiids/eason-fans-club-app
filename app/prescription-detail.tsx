import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import type { View as NativeView } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { PrescriptionArtwork } from '@/src/components/PrescriptionSleeve'
import { PrescriptionSaveAction } from '@/src/components/PrescriptionSaveAction'
import { Screen } from '@/src/components/Screen'
import type { PrescriptionDraw, PrescriptionHistoryRecord } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'

function asDraw(item: PrescriptionHistoryRecord): PrescriptionDraw {
  return {
    id: item.id,
    userId: null,
    dateKey: item.dateKey,
    points: item.points,
    totalPoints: 0,
    prescriptionCode: item.prescriptionCode,
    issuedAt: item.issuedAtBeijing,
    issuedAtBeijing: item.issuedAtBeijing,
    lyric: item.lyric,
  }
}

export default function PrescriptionDetailScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { width: screenWidth } = useWindowDimensions()
  const { status, user } = useAuth()
  const { date } = useLocalSearchParams<{ date?: string }>()
  const artworkCaptureRef = useRef<NativeView>(null)
  const [artworkAvatarReady, setArtworkAvatarReady] = useState(false)
  const onArtworkAvatarReady = useCallback(() => setArtworkAvatarReady(true), [])
  const [draw, setDraw] = useState<PrescriptionDraw | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const artworkWidth = Math.min(screenWidth - 40, 420)
  const artworkHeight = artworkWidth * 4 / 3

  useEffect(() => {
    if (status !== 'authenticated' || !date) return
    let active = true
    setLoading(true)
    setError(null)
    void prescriptionApi.history(1, { date, limit: 1 }).then((history) => {
      if (!active) return
      const record = history.records.find((item) => item.dateKey === date)
      if (!record) throw new Error('没有找到这一天的处方记录。')
      setDraw(asDraw(record))
    }).catch((nextError: unknown) => {
      if (active) setError(nextError instanceof Error ? nextError.message : '处方详情暂时无法加载。')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [date, status])

  const formattedDate = useMemo(() => date?.replaceAll('-', '.') || '', [date])

  useEffect(() => {
    setArtworkAvatarReady(!user?.avatarUrl)
  }, [user?.avatarUrl])

  if (status !== 'authenticated') return <Screen><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View></Screen>
  return <Screen>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        <Text style={[styles.date, { color: theme.colors.text }]}>{formattedDate}</Text>
        <View style={styles.spacer} />
      </View>
      {loading ? <View style={[styles.loadingArtwork, { width: artworkWidth, height: artworkHeight, backgroundColor: theme.colors.surfaceMuted }]}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      {error ? <ErrorView message={error} onRetry={() => {
        if (!date) return
        setLoading(true)
        setError(null)
        void prescriptionApi.history(1, { date, limit: 1 }).then((history) => {
          const record = history.records.find((item) => item.dateKey === date)
          if (!record) throw new Error('没有找到这一天的处方记录。')
          setDraw(asDraw(record))
        }).catch((nextError: unknown) => setError(nextError instanceof Error ? nextError.message : '处方详情暂时无法加载。')).finally(() => setLoading(false))
      }} /> : null}
      {draw?.lyric ? <>
        <View ref={artworkCaptureRef} collapsable={false} style={{ width: artworkWidth, height: artworkHeight, alignSelf: 'center', overflow: 'hidden', borderRadius: 3 }}>
          <PrescriptionArtwork draw={draw} width={artworkWidth} height={artworkHeight} uid={user?.uid} avatarUrl={user?.avatarUrl} onAvatarReady={onArtworkAvatarReady} />
        </View>
        <View style={styles.metadata}>
          {draw.lyric.albumTitle ? <Text style={[styles.album, { color: theme.colors.textMuted }]}>{draw.lyric.albumTitle}</Text> : null}
          <View style={[styles.rule, { backgroundColor: theme.colors.border }]} />
          <View style={styles.recordMeta}>
            <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>领取日期　{draw.dateKey}</Text>
            <Text style={[styles.reward, { color: theme.colors.accent }]}>当日获得 +{draw.points}</Text>
          </View>
          {draw.prescriptionCode ? <Text style={[styles.code, { color: theme.colors.textMuted }]}>RX {draw.prescriptionCode}</Text> : null}
          <PrescriptionSaveAction draw={draw} uid={user?.uid} avatarUrl={user?.avatarUrl} captureTarget={artworkCaptureRef} captureReady={artworkAvatarReady} />
        </View>
      </> : null}
    </ScrollView>
  </Screen>
}

const styles = StyleSheet.create({
  content: { paddingBottom: 30 },
  topBar: { minHeight: 54, marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 60, fontSize: 14, fontWeight: '600' },
  date: { fontSize: 14, fontWeight: '700' },
  spacer: { width: 60 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingArtwork: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  metadata: { marginHorizontal: 20, marginTop: 20 },
  album: { marginTop: 3, fontSize: 12 },
  rule: { height: StyleSheet.hairlineWidth, marginTop: 18, marginBottom: 12 },
  recordMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metaText: { fontSize: 12 },
  reward: { fontSize: 13, fontWeight: '700' },
  code: { marginTop: 8, marginBottom: 15, fontSize: 10, letterSpacing: 0.6 },
})
