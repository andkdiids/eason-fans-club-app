import { useCallback, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { badgesApi } from '@/src/api/badges'
import { badgeSeriesProgressUi } from '@/src/lib/badge-series-progress'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { BadgeGalleryCard, OwnedBadgeViewer } from '@/src/components/angel-gift/BadgeMaterial'
import { useAngelGiftMotion } from '@/src/components/angel-gift/useAngelGiftMotion'
import { badgeGalleryDisplay } from '@/src/lib/badges'
import { BadgeImage } from '@/src/components/BadgeImage'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import type { BadgeSeriesResponse } from '@/src/types/badges'
import { useAppTheme } from '@/src/theme'

export default function BadgeSeriesScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { seriesId } = useLocalSearchParams<{ seriesId: string }>()
  const [data, setData] = useState<BadgeSeriesResponse | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { width, fontScale } = useWindowDimensions()
  const reduced = Boolean(useReducedMotion())
  const motion = useAngelGiftMotion(false, reduced, Boolean(selectedId), Boolean(selectedId))
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!seriesId || Array.isArray(seriesId)) return
    setLoading(true)
    setSelectedId(null)
    setErrorMessage(null)
    try {
      setData(await badgesApi.series(seriesId))
    } catch (error) {
      setErrorMessage(getUserFacingErrorMessage(error, '勋章系列暂时无法加载'))
    } finally {
      setLoading(false)
    }
  }, [seriesId])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  if (loading && !data) return <LoadingView label="正在加载勋章系列…" />
  if (errorMessage && !data) return <Screen><ErrorView message={errorMessage} onRetry={() => void load()} /></Screen>
  if (!data) return <Screen><ErrorView title="系列不可见" message="这个勋章系列不存在或当前账号无权查看。" onRetry={() => void load()} /></Screen>

  const progress = badgeSeriesProgressUi(data)
  const columns = width >= 360 && fontScale < 1.2 ? 3 : 2
  const cardWidth = Math.max(1, (Math.min(width, 680) - 32 - (columns - 1) * 8) / columns)
  const selected = data.items.find(item => item.id === selectedId)
  const selectedDisplay = selected ? badgeGalleryDisplay(selected) : null
  const header = (
    <View>
      <View style={styles.topBar}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.topTitle, { color: theme.colors.text }]}>勋章系列</Text><View style={styles.topSpacer} /></View>
      <View style={[styles.hero, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.name, { color: theme.colors.text }]}>{data.series.name}</Text>
        {data.series.description ? <Text style={[styles.description, { color: theme.colors.textMuted }]}>{data.series.description}</Text> : null}
        <View style={styles.stats}><Text style={[styles.stat, { color: theme.colors.text }]}>{progress.summary}</Text>{progress.status?<Text style={[styles.stat, { color: progress.complete ? theme.colors.success : theme.colors.textMuted }]}>{progress.status}</Text>:null}</View>
        {progress.percentage!==null?<View style={[styles.progressTrack, { backgroundColor: theme.colors.surfaceMuted }]}><View style={[styles.progressFill, { backgroundColor: theme.colors.accent, width: `${progress.percentage}%` }]} /></View>:null}
      </View>
      {data.reward ? <View style={[styles.reward, { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.border }]}><BadgeImage badge={data.reward} size={48} /><View style={styles.rewardCopy}><Text style={[styles.rewardLabel, { color: theme.colors.accent }]}>系列奖励</Text><Text style={[styles.rewardName, { color: theme.colors.text }]}>{data.reward.name}</Text><Text style={[styles.rewardStatus, { color: theme.colors.textMuted }]}>{progress.complete ? '已完成并获得' : '完成系列后获得'}</Text></View></View> : null}
      {errorMessage ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>系列成员</Text>
    </View>
  )

  return (
    <Screen edges={['top']}>
      <FlatList
        contentContainerStyle={styles.list}
        data={data.items}
        numColumns={columns}
        key={'series-grid-' + columns}
        columnWrapperStyle={{ gap: 8 }}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={[styles.empty, { color: theme.colors.textMuted }]}>当前系列没有可见成员</Text>}
        ListFooterComponent={<View style={styles.footer}><Text style={[styles.footerText, { color: theme.colors.textMuted }]}>查看系列完成进度与成员可见范围。</Text></View>}
        ItemSeparatorComponent={() => <View style={{ height: 5 }} />}
        renderItem={({ item }) => {
          const display = badgeGalleryDisplay(item)
          return <BadgeGalleryCard badge={display.badge} width={cardWidth} compact={columns === 3} active={false} quality={2} clock={motion.clock} reduced={reduced} allowUnownedPress={!display.badge.isOwned && display.canOpenDetails} allowHiddenPress statusLabel={display.statusLabel} onPress={() => setSelectedId(item.id)} />
        }}
      />
      {selected && selectedDisplay ? <OwnedBadgeViewer badge={selectedDisplay.badge} reduced={reduced} enabled={motion.sensorActive} clock={motion.clock} statusLabel={selectedDisplay.statusLabel} description={selectedDisplay.description} onClose={() => setSelectedId(null)}
        controls={selectedDisplay.canOpenDetails ? <Pressable accessibilityRole="button" accessibilityLabel="查看勋章详情" style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }} onPress={() => { setSelectedId(null); router.push({ pathname: '/badges/[badgeId]', params: { badgeId: selected.id } }) }}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>查看详情</Text></Pressable> : null} /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingBottom: 28 },
  topBar: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  topSpacer: { width: 48 },
  hero: { padding: 12, borderWidth: 1, borderRadius: 8 },
  name: { fontSize: 19, fontWeight: '800' },
  description: { marginTop: 4, fontSize: 12, lineHeight: 17 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  stat: { fontSize: 13, fontWeight: '800' },
  progressTrack: { height: 4, overflow: 'hidden', marginTop: 7, borderRadius: 2 },
  progressFill: { height: '100%', borderRadius: 4 },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 7, padding: 8, borderWidth: 1, borderRadius: 7 },
  rewardCopy: { flex: 1 },
  rewardLabel: { fontSize: 12, fontWeight: '800' },
  rewardName: { marginTop: 3, fontSize: 15, fontWeight: '800' },
  rewardStatus: { marginTop: 3, fontSize: 12 },
  inlineError: { marginTop: 10, fontSize: 13 },
  sectionTitle: { marginTop: 12, marginBottom: 6, fontSize: 16, fontWeight: '800' },
  empty: { paddingVertical: 28, textAlign: 'center', fontSize: 13 },
  footer: { paddingVertical: 16 },
  footerText: { textAlign: 'center', fontSize: 12 },
})
