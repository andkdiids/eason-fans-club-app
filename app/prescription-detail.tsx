import { getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { PrescriptionArtworkViewer } from '@/src/components/PrescriptionArtworkViewer'
import { PrescriptionSaveAction } from '@/src/components/PrescriptionSaveAction'
import { PrescriptionShareAction } from '@/src/components/PrescriptionShareAction'
import { parsePrescriptionDateParam, PRESCRIPTION_DESIGN_CANVAS } from '@/src/lib/prescription-design'
import { Screen } from '@/src/components/Screen'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { prescriptionHistoryRecordToDraw } from '@/src/lib/prescription-history-draw'
import { useAppTheme } from '@/src/theme'

export default function PrescriptionDetailScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { width: screenWidth } = useWindowDimensions()
  const { height: screenHeight } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const { status, user } = useAuth()
  const { date } = useLocalSearchParams<{ date?: string | string[] }>()
  const [draw, setDraw] = useState<PrescriptionDraw | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [fullScreenOpen, setFullScreenOpen] = useState(false)
  const requestId = useRef(0)
  const dateKey = useMemo(() => parsePrescriptionDateParam(date), [date])
  const availableWidth = Number.isFinite(screenWidth) && screenWidth > 0 ? screenWidth : 320
  const artworkWidth = Math.max(1, Math.min(availableWidth - 40, 420))
  const artworkHeight = artworkWidth / PRESCRIPTION_DESIGN_CANVAS.aspectRatio

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current
    setLoading(true)
    setError(null)
    setDraw(null)
    try {
      if (!dateKey) throw new Error('处方记录参数无效。')
      const history = await prescriptionApi.history(1, { date: dateKey, limit: 1 })
      const record = history.records.find((item) => item.dateKey === dateKey)
      if (!record) throw new Error('没有找到这一天的处方记录。')
      const nextDraw = prescriptionHistoryRecordToDraw(record)
      if (!nextDraw.lyric?.text || !nextDraw.lyric.songTitle) throw new Error('这份处方暂无完整的歌曲与正文信息。')
      if (requestId.current !== currentRequest) return
      setDraw(nextDraw)
    } catch (nextError) {
      if (requestId.current === currentRequest) setError(getUserFacingErrorMessage(nextError, '处方详情暂时无法加载。'))
    } finally {
      if (requestId.current === currentRequest) setLoading(false)
    }
  }, [dateKey])

  useEffect(() => {
    if (status !== 'authenticated') return
    void load()
    return () => { requestId.current += 1 }
  }, [load, status])

  const formattedDate = dateKey?.replaceAll('-', '.') || ''


  if (status !== 'authenticated') return <Screen><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View></Screen>
  return <Screen>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        <Text style={[styles.date, { color: theme.colors.text }]}>{formattedDate}</Text>
        <View style={styles.spacer} />
      </View>
      {loading ? <View style={[styles.loadingArtwork, { width: artworkWidth, height: artworkHeight, backgroundColor: theme.colors.surfaceMuted }]}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      {error ? <ErrorView message={error} onRetry={() => void load()} /> : null}
      {draw?.lyric ? <>
        <View style={{ width: artworkWidth, height: artworkHeight, alignSelf: 'center', overflow: 'hidden', borderRadius: 3 }}>
          <PrescriptionArtworkViewer
            draw={draw}
            width={artworkWidth}
            height={artworkHeight}
            title={draw.lyric.songTitle || '每日处方'}
            uid={user?.uid}
            nickname={user?.nickname}
            avatarUrl={user?.avatarUrl}
            onClose={() => router.back()}
            onOpen={() => setFullScreenOpen(true)}
          />
        </View>
        <View style={styles.metadata}>
          {draw.lyric.albumTitle ? <Text style={[styles.album, { color: theme.colors.textMuted }]}>{draw.lyric.albumTitle}</Text> : null}
          <View style={[styles.rule, { backgroundColor: theme.colors.border }]} />
          <View style={styles.recordMeta}>
            <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>领取日期　{draw.dateKey}</Text>
            <Text style={[styles.reward, { color: theme.colors.accent }]}>当日获得 +{draw.points}</Text>
          </View>
          {draw.prescriptionCode ? <Text style={[styles.code, { color: theme.colors.textMuted }]}>RX {draw.prescriptionCode}</Text> : null}
          <PrescriptionSaveAction draw={draw} uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} />
          <PrescriptionShareAction draw={draw} uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} />
        </View>
      </> : null}
    </ScrollView>
    {draw?.lyric ? <Modal visible={fullScreenOpen} animationType="fade" onRequestClose={() => setFullScreenOpen(false)} statusBarTranslucent>
      <View style={[styles.fullScreen, { backgroundColor: theme.colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.fullScreenHeader, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="关闭处方图片" onPress={() => setFullScreenOpen(false)} style={styles.fullScreenClose}><Text style={{ color: theme.colors.accent, fontSize: 26, lineHeight: 30 }}>×</Text></Pressable>
          <Text numberOfLines={1} style={[styles.fullScreenTitle, { color: theme.colors.text }]}>{draw.lyric.songTitle}</Text>
          <View style={styles.fullScreenActions}>
            <PrescriptionSaveAction compact draw={draw} uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} />
            <PrescriptionShareAction compact draw={draw} uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} />
          </View>
        </View>
        <View style={styles.fullScreenImageArea}>
          <PrescriptionArtworkViewer draw={draw} width={Math.min(screenWidth - 28, (screenHeight - insets.top - insets.bottom - 64) * PRESCRIPTION_DESIGN_CANVAS.aspectRatio)} height={Math.min((screenWidth - 28) / PRESCRIPTION_DESIGN_CANVAS.aspectRatio, screenHeight - insets.top - insets.bottom - 64)} title={draw.lyric.songTitle || '每日处方'} uid={user?.uid} nickname={user?.nickname} avatarUrl={user?.avatarUrl} onClose={() => setFullScreenOpen(false)} />
        </View>
      </View>
    </Modal> : null}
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
  fullScreen: { flex: 1 },
  fullScreenHeader: { minHeight: 52, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center' },
  fullScreenClose: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center' },
  fullScreenTitle: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '700' },
  fullScreenActions: { width: 138, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  fullScreenImageArea: { flex: 1, justifyContent: 'center', alignItems: 'center' },
})
