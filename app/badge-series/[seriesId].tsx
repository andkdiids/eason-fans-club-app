import { useCallback, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { badgesApi } from '@/src/api/badges'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { BadgeCard } from '@/src/components/BadgeCard'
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
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!seriesId || Array.isArray(seriesId)) return
    setLoading(true)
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

  const header = (
    <View>
      <View style={styles.topBar}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.topTitle, { color: theme.colors.text }]}>勋章系列</Text><View style={styles.topSpacer} /></View>
      <View style={[styles.hero, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.name, { color: theme.colors.text }]}>{data.series.name}</Text>
        {data.series.description ? <Text style={[styles.description, { color: theme.colors.textMuted }]}>{data.series.description}</Text> : null}
        <View style={styles.stats}><Text style={[styles.stat, { color: theme.colors.text }]}>{data.collected}/{data.total} <Text style={{ color: theme.colors.textMuted }}>已收集</Text></Text><Text style={[styles.stat, { color: theme.colors.text }]}>{data.percentage}% <Text style={{ color: theme.colors.textMuted }}>完成度</Text></Text><Text style={[styles.stat, { color: data.completed ? theme.colors.success : theme.colors.textMuted }]}>{data.completed ? '已完成' : '进行中'}</Text></View>
        <View style={[styles.progressTrack, { backgroundColor: theme.colors.surfaceMuted }]}><View style={[styles.progressFill, { backgroundColor: theme.colors.accent, width: `${Math.max(0, Math.min(100, data.percentage))}%` }]} /></View>
      </View>
      {data.reward ? <View style={[styles.reward, { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.border }]}><BadgeImage badge={data.reward} size={48} /><View style={styles.rewardCopy}><Text style={[styles.rewardLabel, { color: theme.colors.accent }]}>系列奖励</Text><Text style={[styles.rewardName, { color: theme.colors.text }]}>{data.reward.name}</Text><Text style={[styles.rewardStatus, { color: theme.colors.textMuted }]}>{data.completed ? '已完成并获得' : '完成系列后获得'}</Text></View></View> : null}
      {errorMessage ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>系列成员</Text>
    </View>
  )

  return (
    <Screen edges={['top']}>
      <FlatList
        contentContainerStyle={styles.list}
        data={data.items}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={[styles.empty, { color: theme.colors.textMuted }]}>当前系列没有可见成员</Text>}
        ListFooterComponent={<View style={styles.footer}><Text style={[styles.footerText, { color: theme.colors.textMuted }]}>查看系列完成进度与成员可见范围。</Text></View>}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item }) => <BadgeCard badge={item} onPress={() => router.push({ pathname: '/badges/[badgeId]', params: { badgeId: item.id } })} />}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingBottom: 28 },
  topBar: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { fontSize: 17, fontWeight: '800' },
  topSpacer: { width: 48 },
  hero: { padding: 18, borderWidth: 1, borderRadius: 4 },
  name: { fontSize: 23, fontWeight: '800' },
  description: { marginTop: 6, fontSize: 14, lineHeight: 22 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 16 },
  stat: { fontSize: 13, fontWeight: '800' },
  progressTrack: { height: 8, overflow: 'hidden', marginTop: 12, borderRadius: 4 },
  progressFill: { height: '100%', borderRadius: 4 },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, padding: 12, borderWidth: 1, borderRadius: 4 },
  rewardCopy: { flex: 1 },
  rewardLabel: { fontSize: 12, fontWeight: '800' },
  rewardName: { marginTop: 3, fontSize: 15, fontWeight: '800' },
  rewardStatus: { marginTop: 3, fontSize: 12 },
  inlineError: { marginTop: 10, fontSize: 13 },
  sectionTitle: { marginTop: 20, marginBottom: 9, fontSize: 17, fontWeight: '800' },
  empty: { paddingVertical: 28, textAlign: 'center', fontSize: 13 },
  footer: { paddingVertical: 16 },
  footerText: { textAlign: 'center', fontSize: 12 },
})
