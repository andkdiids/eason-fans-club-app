import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { activitiesApi, type TopicActivity, type TopicParticipation } from '@/src/api/activities'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { activityStatusLabel, topicErrorMessage, topicReviewLabel, topicRewardLabel } from '@/src/lib/topic-activity-v2'
import { useAppTheme } from '@/src/theme'

type ViewMode = 'activities' | 'mine'
export default function TopicActivitiesScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, user } = useAuth()
  const [mode, setMode] = useState<ViewMode>('activities')
  const [filter, setFilter] = useState('ALL')
  const [activities, setActivities] = useState<TopicActivity[]>([])
  const [mine, setMine] = useState<TopicParticipation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const request = useRef(0)
  const loadingRef = useRef(false)
  const load = useCallback(async (refresh = false, nextPage = 1) => {
    const sequence = ++request.current
    loadingRef.current = true
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      if (mode === 'activities') {
        const response = await activitiesApi.listTopics(nextPage, filter)
        if (sequence !== request.current) return
        setActivities((current) => nextPage === 1 ? response.activities : [...current, ...response.activities.filter((row) => !current.some((item) => item.id === row.id))])
        setHasMore(nextPage * response.pageSize < response.total)
      } else if (user) {
        const response = await activitiesApi.mine(nextPage)
        if (sequence !== request.current) return
        setMine((current) => nextPage === 1 ? response.participations : [...current, ...response.participations.filter((row) => !current.some((item) => item.activity.id === row.activity.id))])
        setHasMore(response.hasMore)
      } else { setMine([]); setHasMore(false) }
      setPage(nextPage)
    } catch (cause) { if (sequence === request.current) setError(topicErrorMessage(cause)) }
    finally { if (sequence === request.current) { loadingRef.current = false; setLoading(false); setRefreshing(false) } }
  }, [mode, filter, user])
  function invalidateRequests() { request.current++ }
  useEffect(() => {
    setActivities([]); setMine([]); setPage(1); setHasMore(false)
    void load()
    return invalidateRequests
  }, [load])
  const openActivity = (activityId: string) => router.push(`/activities/${activityId}`)
  const dates = (activity: TopicActivity) => [activity.startsAt ? formatServerDate(activity.startsAt) : null, activity.endsAt ? formatServerDate(activity.endsAt) : null].filter(Boolean).join(' — ')
  const visible = mode === 'activities' ? activities : mine
  const needsLogin = mode === 'mine' && status === 'unauthenticated'
  return <Screen edges={['top']}>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable>
      <Text style={[styles.headerTitle, { color: theme.colors.text }]}>话题活动</Text><View style={styles.spacer} />
    </View>
    <View style={styles.tabs}>{([['activities', '活动'], ['mine', '我的参与']] as const).map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: mode === key }} onPress={() => setMode(key)} style={[styles.tab, { borderBottomColor: mode === key ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: mode === key ? theme.colors.accent : theme.colors.textMuted, fontWeight: '600' }}>{label}</Text></Pressable>)}</View>
    {mode === 'activities' ? <View style={styles.filters}>{([['ALL', '全部'], ['ONGOING', '进行中'], ['UPCOMING', '即将开始'], ['ENDED', '已结束']] as const).map(([key, label]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: filter === key }} onPress={() => setFilter(key)} style={styles.filter}><Text style={{ color: filter === key ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text></Pressable>)}</View> : null}
    {needsLogin ? <View style={styles.center}><Text style={{ color: theme.colors.textMuted }}>登录后查看自己的参与记录</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')} style={styles.back}><Text style={{ color: theme.colors.accent }}>去登录</Text></Pressable></View> : loading && !visible.length ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : error && !visible.length ? <ErrorView message={error} onRetry={() => void load()} /> : <ScrollView contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}>
      {error ? <ErrorView message={error} onRetry={() => void load(true, page)} /> : null}
      {mode === 'activities' ? activities.map((activity) => <Pressable key={activity.id} onPress={() => openActivity(activity.id)} style={[styles.item, { borderColor: theme.colors.border }]}>
        <Text style={[styles.meta, { color: theme.colors.accent }]}>{activityStatusLabel(activity.displayStatus)}</Text>
        <Text style={[styles.title, { color: theme.colors.text }]}>{activity.title}</Text>
        {activity.subtitle ? <Text numberOfLines={2} style={[styles.body, { color: theme.colors.textMuted }]}>{activity.subtitle}</Text> : null}
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{dates(activity)}</Text>
        {activity.participationRule ? <Text numberOfLines={2} style={[styles.body, { color: theme.colors.textMuted }]}>{activity.participationRule}</Text> : null}
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>查看活动要求与参与状态 ›</Text>
      </Pressable>) : mine.map((item) => <Pressable key={item.activity.id} onPress={() => openActivity(item.activity.id)} style={[styles.item, { borderColor: theme.colors.border }]}>
        <Text style={[styles.title, { color: theme.colors.text }]}>{item.activity.title}</Text>
        <Text style={[styles.body, { color: theme.colors.textMuted }]}>{item.status === 'NOT_PARTICIPATED' ? '已有参与记录' : topicReviewLabel(item.status)} · 任务 / 评论 {item.submissionCount} 条{item.formSubmissionCount ? ` · 表单 ${item.formSubmissionCount} 次` : ''}{item.pollVoteCount ? ` · 投票 ${item.pollVoteCount} 次` : ''}{item.testAttemptCount ? ` · 测试 ${item.testAttemptCount} 次` : ''}</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>奖励：{topicRewardLabel(item.rewardStatus)}{item.grantedRewardGrantCount ? ` · 已发放 ${item.grantedRewardGrantCount} 项` : ''}{item.pendingRewardGrantCount ? ` · 待处理 ${item.pendingRewardGrantCount} 项` : ''}</Text>
      </Pressable>)}
      {!visible.length ? <View style={styles.center}><Text style={{ color: theme.colors.textMuted }}>{mode === 'mine' ? '还没有参与记录' : '暂无该状态的活动'}</Text></View> : null}
      {hasMore ? <Pressable accessibilityRole="button" disabled={loading || refreshing} onPress={() => { if (!loadingRef.current) void load(true, page + 1) }} style={styles.back}><Text style={{ color: theme.colors.accent }}>{refreshing ? '正在加载…' : '加载更多'}</Text></Pressable> : null}
    </ScrollView>}
  </Screen>
}
const styles = StyleSheet.create({
  header: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  headerTitle: { fontSize: 16, fontWeight: '700' }, spacer: { width: 52 }, back: { minHeight: 44, minWidth: 52, justifyContent: 'center', alignItems: 'center' },
  tabs: { flexDirection: 'row', paddingHorizontal: 16, gap: 20 }, tab: { minHeight: 44, borderBottomWidth: 2, justifyContent: 'center' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12 }, filter: { minHeight: 44, paddingHorizontal: 9, justifyContent: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 28 }, item: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 16, gap: 6 },
  title: { fontSize: 17, fontWeight: '700', lineHeight: 24 }, body: { fontSize: 13, lineHeight: 21 }, meta: { fontSize: 12, lineHeight: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
})
