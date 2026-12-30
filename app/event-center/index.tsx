import { getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { eventCenterApi, type EventCenterActivity, type MyActivityRegistration } from '@/src/api/event-center'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { HorizontalTabSwipe } from '@/src/components/HorizontalTabSwipe'
import { formatServerDate } from '@/src/lib/date'
import { isTopicActivityType, mergeRegistrationPages, topicActivityPostPath } from '@/src/lib/event-center-rules'
import { useAppTheme } from '@/src/theme'

type Mode = 'all' | 'mine'
type Filter = 'ALL' | 'ONGOING' | 'UPCOMING' | 'ENDED'
type ListEntry = { kind: 'activity'; activity: EventCenterActivity } | { kind: 'registration'; value: MyActivityRegistration }

const FILTERS: readonly [Filter, string][] = [['ALL', '全部'], ['ONGOING', '进行中'], ['UPCOMING', '即将开始'], ['ENDED', '已结束']]

function statusLabel(status: string) {
  if (status === 'ONGOING') return '进行中'
  if (status === 'UPCOMING') return '即将开始'
  if (status === 'ENDED') return '已结束'
  if (status === 'CANCELLED') return '已取消'
  return status || '状态待更新'
}

function activityDate(activity: EventCenterActivity) {
  const start = activity.startsAt ? formatServerDate(activity.startsAt) : ''
  const end = activity.endsAt ? formatServerDate(activity.endsAt) : ''
  if (start && end && start !== end) return `${start} — ${end}`
  return start || end || '时间待公布'
}

export default function EventCenterScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, sessionGeneration } = useAuth()
  const [mode, setMode] = useState<Mode>('all')
  const [filter, setFilter] = useState<Filter>('ALL')
  const [activities, setActivities] = useState<EventCenterActivity[]>([])
  const [registrations, setRegistrations] = useState<MyActivityRegistration[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sequence = useRef(0)
  const loadInFlight = useRef(false)
  const mineSources = useRef<{ ordinary: number | null; topic: number | null }>({ ordinary: 1, topic: 1 })
  const list = mode === 'all' ? activities.map((activity): ListEntry => ({ kind: 'activity', activity })) : registrations.map((value): ListEntry => ({ kind: 'registration', value }))

  const load = useCallback(async (nextPage = 1, refresh = false) => {
    if (nextPage > 1 && loadInFlight.current) return
    loadInFlight.current = true
    const requestId = ++sequence.current
    if (refresh) setRefreshing(true)
    else if (nextPage > 1) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      if (mode === 'mine') {
        if (status !== 'authenticated') {
          setRegistrations([]); setHasMore(false); setPage(1)
        } else {
          const sources = nextPage === 1 ? { ordinary: 1, topic: 1 } : mineSources.current
          const response = await eventCenterApi.mine({ page: nextPage, sources })
          if (requestId !== sequence.current) return
          mineSources.current = response.nextSources
          if (response.partialFailure) setError('部分报名记录暂时无法读取，请继续加载以重试。')
          setRegistrations((current) => mergeRegistrationPages(nextPage === 1 ? [] : current, response.registrations))
          setHasMore(response.hasMore)
          setPage(response.page)
        }
      } else {
        const response = await eventCenterApi.list({ page: nextPage, status: filter })
        if (requestId !== sequence.current) return
        setActivities((current) => nextPage === 1 ? response.activities : [...current, ...response.activities.filter((item) => !current.some((row) => row.id === item.id))])
        setHasMore(nextPage * response.pageSize < response.total)
        setPage(response.page)
      }
    } catch (cause) {
      if (requestId === sequence.current) setError(getUserFacingErrorMessage(cause, '活动信息暂时无法读取'))
    } finally {
      if (requestId === sequence.current) { loadInFlight.current = false; setLoading(false); setRefreshing(false); setLoadingMore(false) }
    }
  }, [filter, mode, status])

  useFocusEffect(useCallback(() => {
    void sessionGeneration
    mineSources.current = { ordinary: 1, topic: 1 }
    setActivities([]); setRegistrations([]); setPage(1); setHasMore(false)
    void load(1)
    return () => { sequence.current += 1; loadInFlight.current = false }
  }, [load, sessionGeneration]))

  const open = (activity: EventCenterActivity) => {
    if (isTopicActivityType(activity.type)) {
      const path = topicActivityPostPath(activity)
      if (path) { router.push(path as never); return }
      Alert.alert('话题活动帖子暂不可用', '关联帖子不存在或已删除，暂时无法进入参与流程。')
      return
    }
    router.push({ pathname: '/event-center/[activityId]', params: { activityId: activity.id } })
  }
  const needsLogin = mode === 'mine' && status === 'unauthenticated'
  const tabIndex = mode === 'all' ? 0 : 1
  const changeMode = useCallback((next: number) => setMode(next === 0 ? 'all' : 'mine'), [])
  const header = <View>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable><Text style={[styles.headerTitle, { color: theme.colors.text }]}>活动中心</Text><View style={styles.back} /></View>
    <HorizontalTabSwipe index={tabIndex} count={2} onChange={changeMode}><View style={styles.tabs}>{([['all', '活动'], ['mine', '我的报名']] as const).map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: mode === key }} onPress={() => setMode(key)} style={[styles.tab, { borderBottomColor: mode === key ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: mode === key ? theme.colors.accent : theme.colors.textMuted, fontWeight: '600' }}>{label}</Text></Pressable>)}</View></HorizontalTabSwipe>
    {mode === 'all' ? <View style={styles.filters}>{FILTERS.map(([key, label]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: filter === key }} onPress={() => setFilter(key)} style={[styles.filter, { backgroundColor: filter === key ? theme.colors.accentSoft : 'transparent' }]}><Text style={{ color: filter === key ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text></Pressable>)}</View> : null}
    {error ? <View><Text accessibilityRole="alert" style={[styles.inlineError, { color: theme.colors.danger }]}>{error}</Text>{mode === 'mine' && hasMore && list.length > 0 ? <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => void load(page + 1)} style={{ paddingHorizontal: 16, paddingBottom: 10 }}><Text style={{ color: theme.colors.accent }}>重试未完成的记录</Text></Pressable> : null}</View> : null}
  </View>

  return <Screen edges={['top']}>
    {header}
    <HorizontalTabSwipe index={tabIndex} count={2} onChange={changeMode} style={styles.viewport}>
    {needsLogin ? <View style={styles.center}><Text style={{ color: theme.colors.textMuted }}>登录后查看自己的报名记录</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')} style={[styles.action, { backgroundColor: theme.colors.accent }]}><Text style={{ color: theme.colors.surface, fontWeight: '700' }}>去登录</Text></Pressable></View>
    : loading && !list.length ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取活动…</Text></View>
    : error && !list.length && !hasMore ? <ErrorView message={error} onRetry={() => void load(1, true)} />
    : <FlatList
      key={`${mode}:${filter}`}
      data={list}
      keyExtractor={(item) => item.kind === 'activity'
        ? `activity:${item.activity.id}`
        : item.value.kind === 'registration'
          ? `registration:${item.value.registration.id}`
          : `topic-participation:${item.value.activity.id}`}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(1, true)} tintColor={theme.colors.accent} />}
      onEndReached={() => { if (!loading && !refreshing && !loadingMore && hasMore) void load(page + 1) }}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={<View style={styles.empty}><Text style={{ color: theme.colors.textMuted }}>{mode === 'mine' && hasMore ? '本页没有符合条件的记录' : mode === 'mine' ? '暂无活动报名记录' : '目前没有可展示的活动'}</Text>{mode === 'mine' && hasMore && !loadingMore ? <Pressable accessibilityRole="button" onPress={() => void load(page + 1)}><Text style={{ color: theme.colors.accent }}>继续加载</Text></Pressable> : null}</View>}
      ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} style={{ padding: 18 }} /> : <View style={{ height: 20 }} />}
      renderItem={({ item }) => {
        const activity = item.kind === 'activity' ? item.activity : item.value.activity
        const registration = item.kind === 'registration' && item.value.kind === 'registration' ? item.value.registration : null
        const topicParticipation = item.kind === 'registration' && item.value.kind === 'topic-participation' ? item.value.participation : null
        const topic = isTopicActivityType(activity.type)
        return <Pressable accessibilityRole="button" onPress={() => open(activity)} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <RemoteImage uri={activity.coverUrl || activity.bannerUrl} label={activity.title} resizeMode="contain" style={[styles.cover, { backgroundColor: theme.colors.surfaceMuted }]} />
          <View style={styles.cardBody}>
            <View style={styles.titleRow}><Text numberOfLines={2} style={[styles.title, { color: theme.colors.text }]}>{activity.title}</Text><Text style={[styles.status, { color: registration?.status === 'ACTIVE' || topicParticipation ? theme.colors.success : theme.colors.accent }]}>{topicParticipation ? '审核通过 · 已参与' : registration ? registration.status === 'ACTIVE' ? '已报名' : '已取消' : statusLabel(activity.displayStatus)}</Text></View>
            <Text numberOfLines={1} style={[styles.description, { color: theme.colors.textMuted }]}>{activity.subtitle || activity.description || '查看活动详情与参加规则'}</Text>
            <Text numberOfLines={2} style={[styles.meta, { color: theme.colors.textMuted }]}>{activityDate(activity)}{activity.locationName ? ` · ${activity.locationName}` : ''}</Text>
            {topic ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{topicParticipation ? `审核通过投稿 ${topicParticipation.approvedSubmissionCount} 项` : '话题活动 · 点击进入关联帖子'}</Text> : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{activity.signupCount}{activity.signupLimit ? ` / ${activity.signupLimit}` : ''} 人报名 · {activity.registrationFee > 0 ? `${activity.registrationFee} 挂号费` : '免费报名'}</Text>}
          </View>
        </Pressable>
      }}
    />}
    </HorizontalTabSwipe>
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  back: { width: 64, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E7EB' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderBottomWidth: 2 },
  filters: { flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 6, gap: 4 },
  filter: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 6 },
  inlineError: { paddingHorizontal: 16, paddingVertical: 10, fontSize: 12 },
  viewport: { flex: 1 },
  list: { paddingBottom: 16 },
  card: { marginHorizontal: 10, marginTop: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', padding: 8, gap: 9 },
  cover: { width: 94, height: 74, borderRadius: 5 },
  cardBody: { flex: 1, minWidth: 0, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6, rowGap: 2 },
  title: { flexBasis: '100%', fontSize: 14, fontWeight: '700', lineHeight: 19 },
  status: { fontSize: 11, fontWeight: '600' },
  description: { fontSize: 12, lineHeight: 16 },
  meta: { fontSize: 11, lineHeight: 16 },
  empty: { alignItems: 'center', padding: 36 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 8 },
})
