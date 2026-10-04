import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { activitiesApi, type TopicActivity, type TopicParticipation } from '@/src/api/activities'
import { ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { useAppTheme } from '@/src/theme'

type ViewMode = 'activities' | 'mine'

function participationLabel(status: TopicParticipation['status']) {
  if (status === 'APPROVED') return '已通过'
  if (status === 'PENDING') return '待审核'
  if (status === 'REJECTED') return '未通过'
  return '未参与'
}

function rewardLabel(status: TopicParticipation['rewardStatus']) {
  if (status === 'GRANTED') return '已发放'
  if (status === 'PENDING') return '待发放'
  if (status === 'FAILED' || status === 'PARTIAL' || status === 'PROCESSING') return '处理中'
  if (status === 'NOT_ELIGIBLE') return '无额外奖励'
  return '已取消'
}

export default function TopicActivitiesScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, user } = useAuth()
  const [mode, setMode] = useState<ViewMode>('activities')
  const [activities, setActivities] = useState<TopicActivity[]>([])
  const [mine, setMine] = useState<TopicParticipation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    const [activityResult, mineResult] = await Promise.allSettled([activitiesApi.listTopics(), user ? activitiesApi.mine() : Promise.resolve({ participations: [] })])
    if (activityResult.status === 'fulfilled') setActivities(activityResult.value.activities || [])
    else setError(activityResult.reason instanceof ApiError ? activityResult.reason.message : '话题活动暂时无法加载')
    if (mineResult.status === 'fulfilled') setMine(mineResult.value.participations || [])
    setLoading(false)
    setRefreshing(false)
  }, [user])

  useEffect(() => {
    if (status === 'authenticated') void load()
  }, [load, status])

  const openActivity = (activityId: string) => router.push(`/activities/${activityId}`)
  const dateLine = (activity: TopicActivity) => [activity.startsAt ? formatServerDate(activity.startsAt) : null, activity.endsAt ? formatServerDate(activity.endsAt) : null].filter(Boolean).join(' — ')

  if (status === 'unauthenticated') return <Screen><ErrorView title="需要登录" message="登录后即可查看话题活动和参与记录。" /></Screen>

  return (
    <Screen edges={['top']}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={10}><Text style={{ color: theme.colors.accent, fontSize: 15 }}>‹ 返回</Text></Pressable>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>话题活动</Text>
        <View style={styles.headerSpacer} />
      </View>
      <View style={styles.tabs}>
        {([['activities', '活动'], ['mine', '我的参与']] as const).map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: mode === key }} onPress={() => setMode(key)} style={[styles.tab, { borderColor: mode === key ? theme.colors.accent : theme.colors.border, backgroundColor: mode === key ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: mode === key ? theme.colors.accent : theme.colors.textMuted, fontSize: 13, fontWeight: mode === key ? '700' : '500' }}>{label}</Text></Pressable>)}
      </View>
      {loading ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在加载话题活动…</Text></View> : error && mode === 'activities' && !activities.length ? <ErrorView message={error} onRetry={() => void load()} /> : (
        <ScrollView contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}>
          {error ? <Text style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
          {mode === 'activities' ? activities.length ? activities.map((activity) => (
            <Pressable key={activity.id} onPress={() => openActivity(activity.id)} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              <View style={styles.cardTop}><Text style={[styles.eyebrow, { color: theme.colors.accent }]}>话题活动</Text><Text style={[styles.state, { color: theme.colors.textMuted }]}>{activity.displayStatus === 'ONGOING' ? '进行中' : activity.displayStatus === 'UPCOMING' ? '即将开始' : activity.displayStatus === 'ENDED' ? '已结束' : activity.displayStatus}</Text></View>
              <Text style={[styles.title, { color: theme.colors.text }]}>{activity.title}</Text>
              {activity.subtitle ? <Text numberOfLines={2} style={[styles.subtitle, { color: theme.colors.textMuted }]}>{activity.subtitle}</Text> : null}
              {dateLine(activity) ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{dateLine(activity)}</Text> : null}
              <Text numberOfLines={2} style={[styles.rule, { color: theme.colors.textMuted }]}>{activity.participationRule || '在活动主帖下发布一级评论参与'}</Text>
              <Text style={[styles.reward, { color: theme.colors.text }]}>{[activity.rewardPoints ? `${activity.rewardPoints} 挂号费` : null, activity.rewardBadgeCount ? `${activity.rewardBadgeCount} 枚勋章` : null].filter(Boolean).join(' · ') || '参与讨论'}</Text>
            </Pressable>
          )) : <View style={styles.center}><Text style={{ color: theme.colors.textMuted }}>暂时没有话题活动</Text></View> : mine.length ? mine.map((item) => (
            <Pressable key={item.activity.id} onPress={() => openActivity(item.activity.id)} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              <View style={styles.cardTop}><Text style={[styles.eyebrow, { color: theme.colors.accent }]}>我的参与</Text><Text style={[styles.state, { color: theme.colors.textMuted }]}>{participationLabel(item.status)}</Text></View>
              <Text style={[styles.title, { color: theme.colors.text }]}>{item.activity.title}</Text>
              <Text style={[styles.meta, { color: theme.colors.textMuted }]}>评论 {item.submissionCount} 条 · 通过 {item.approvedSubmissionCount} 条{item.countedInActivity ? ' · 活动参与已计 1 次' : ''}</Text>
              <Text style={[styles.reward, { color: theme.colors.textMuted }]}>奖励：{rewardLabel(item.rewardStatus)}</Text>
            </Pressable>
          )) : <View style={styles.center}><Text style={{ color: theme.colors.textMuted }}>还没有参与记录</Text></View>}
        </ScrollView>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { height: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerSpacer: { width: 45 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  tab: { minHeight: 34, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 28, gap: 10 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 15, gap: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  state: { fontSize: 11, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '700', lineHeight: 23 },
  subtitle: { fontSize: 13, lineHeight: 19 },
  meta: { fontSize: 11, lineHeight: 17 },
  rule: { fontSize: 12, lineHeight: 18 },
  reward: { marginTop: 2, fontSize: 12, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  error: { fontSize: 12, paddingVertical: 4 },
})
