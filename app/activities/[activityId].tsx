import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { activitiesApi, type TopicActivityDetailResponse } from '@/src/api/activities'
import { topicActivityV2Api } from '@/src/api/topic-activity-v2'
import { TopicActivityV2Section } from '@/src/components/TopicActivityV2Section'
import { useAuth } from '@/src/auth/AuthProvider'
import { activityStatusLabel, topicErrorMessage } from '@/src/lib/topic-activity-v2'
import type { TopicV2View } from '@/src/types/topic-activity-v2'
import { TopicActivityFormSection } from '@/src/components/TopicActivityFormSection'
import { GlobalShareButton } from '@/src/components/GlobalShareButton'

import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { useAppTheme } from '@/src/theme'

function reviewLabel(status?: string) {
  if (status === 'APPROVED') return '已通过'
  if (status === 'PENDING') return '待审核'
  if (status === 'REJECTED') return '未通过'
  return '尚未参与'
}

function rewardLabel(status?: string) {
  if (status === 'GRANTED') return '已发放'
  if (status === 'PENDING') return '待发放'
  if (status === 'FAILED' || status === 'PARTIAL' || status === 'PROCESSING') return '发放处理中'
  if (status === 'NOT_ELIGIBLE') return '无额外奖励'
  return status === 'CANCELLED' ? '已取消' : '尚未获得奖励资格'
}

function TopicActivityDetailContent() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, user } = useAuth()
  const [v2, setV2] = useState<TopicV2View | null>(null)
  const params = useLocalSearchParams<{ activityId: string; submissionId?: string | string[] }>()
  const activityId = Array.isArray(params.activityId) ? params.activityId[0] : params.activityId
  const focusSubmissionId = Array.isArray(params.submissionId) ? params.submissionId[0] : params.submissionId
  const scrollRef = useRef<ScrollView>(null)
  const [data, setData] = useState<TopicActivityDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    if (!activityId) { setError('活动不存在'); setLoading(false); return }
    setLoading(true)
    setError(null)
    try { const [detail, program] = await Promise.all([activitiesApi.detail(activityId), topicActivityV2Api.view(activityId)]); setData(detail); setV2(program) }
    catch (cause) { setError(topicErrorMessage(cause, '活动详情暂时无法加载')) }
    finally { setLoading(false) }
  }, [activityId])
  useEffect(() => { void load() }, [load])

  const activity = data?.activity
  const participation = data?.topicParticipation
  const dates = [activity?.startsAt ? `开始 ${formatServerDate(activity.startsAt)}` : null, activity?.endsAt ? `截止 ${formatServerDate(activity.endsAt)}` : null].filter(Boolean)
  const rewards = [activity?.rewardPoints ? `${activity.rewardPoints} 挂号费` : null, activity?.rewardBadgeCount ? `${activity.rewardBadgeCount} 枚指定勋章` : null].filter(Boolean)

  return (
    <Screen edges={['top']}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={10}><Text style={{ color: theme.colors.accent, fontSize: 15 }}>‹ 返回</Text></Pressable>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>话题活动</Text>
        {activity ? <GlobalShareButton target={{ kind: 'topicActivity', activityId: activity.id, title: activity.title, description: activity.description, date: dates.join(' — '), imageUrl: activity.bannerUrl || activity.coverUrl, statusLabel: activityStatusLabel(activity.displayStatus) }} accessibilityLabel="分享话题活动" /> : <View style={styles.headerSpacer} />}
      </View>
      {loading ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在加载活动…</Text></View> : error || !activity ? <ErrorView message={error || '活动不存在或不可查看'} onRetry={() => void load()} /> : (
        <ScrollView ref={scrollRef} contentContainerStyle={styles.body}>
          <Text style={[styles.eyebrow, { color: theme.colors.accent }]}>话题活动 · {activityStatusLabel(activity.displayStatus)}</Text>
          <Text style={[styles.title, { color: theme.colors.text }]}>{activity.title}</Text>
          {activity.subtitle ? <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{activity.subtitle}</Text> : null}
          {dates.length ? <View style={[styles.metaBox, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>{dates.map((date) => <Text key={date} style={[styles.meta, { color: theme.colors.textMuted }]}>{date}</Text>)}</View> : null}
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>活动说明</Text>
          <Text style={[styles.description, { color: theme.colors.text }]}>{activity.description || '暂无活动说明'}</Text>
          <View style={[styles.section, { borderColor: theme.colors.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>参与方式</Text>
            <Text style={[styles.description, { color: theme.colors.textMuted }]}>{activity.participationRule || (v2?.program?.enabled ? '按下方活动配置参与' : '在活动主帖下发布一级评论参与。楼中楼回复不计为参与提交。')}</Text>
          </View>
          <View style={[styles.section, { borderColor: theme.colors.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>活动奖励</Text>
            <Text style={[styles.description, { color: theme.colors.text }]}>{v2?.program?.enabled ? '奖励按下方活动配置及审核结果发放' : rewards.join(' · ') || '本活动暂无额外奖励'}</Text>
            <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{activity.rewardGrantMode === 'SCHEDULED' ? `统一发放：${activity.rewardGrantAt ? formatServerDate(activity.rewardGrantAt) : '待定'}` : '符合活动规则后由服务器发放'}</Text>
          </View>
          {v2?.program?.enabled ? <TopicActivityV2Section key={user?.id || 'public'} initialView={v2} authenticated={status === 'authenticated'} /> : null}
          {status === 'authenticated' && activity.participationMode && activity.participationMode !== 'COMMENT' ? <TopicActivityFormSection activityId={activity.id} mode={activity.participationMode} allowImages={activity.allowImageAttachments === true} canManage={false} canSubmit={activity.displayStatus === 'ONGOING'} focusSubmissionId={focusSubmissionId} onFocusSectionLayout={(y) => { if (focusSubmissionId) scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }) }} /> : null}
          {!v2?.program?.enabled && participation ? <View style={[styles.statusBox, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
            <View style={styles.statusLine}><Text style={[styles.statusLabel, { color: theme.colors.textMuted }]}>参与状态</Text><Text style={[styles.statusValue, { color: theme.colors.accent }]}>{reviewLabel(participation.status)}</Text></View>
            <View style={styles.statusLine}><Text style={[styles.statusLabel, { color: theme.colors.textMuted }]}>提交内容</Text><Text style={[styles.statusValue, { color: theme.colors.text }]}>{participation.submissionCount} 条（通过 {participation.approvedSubmissionCount} 条）</Text></View>
            <View style={styles.statusLine}><Text style={[styles.statusLabel, { color: theme.colors.textMuted }]}>活动累计</Text><Text style={[styles.statusValue, { color: theme.colors.text }]}>{participation.countedInActivity ? '已计入 1 次' : '尚未计入'}</Text></View>
            <View style={styles.statusLine}><Text style={[styles.statusLabel, { color: theme.colors.textMuted }]}>奖励状态</Text><Text style={[styles.statusValue, { color: theme.colors.text }]}>{rewardLabel(participation.rewardStatus)}</Text></View>
          </View> : null}
          {(!v2?.program?.enabled || v2.program.discussionEnabled) && activity.participationMode !== 'FORM' ? <Pressable disabled={!activity.activityPostId} onPress={() => activity.activityPostId && router.push(`/post/${activity.activityPostId}`)} style={[styles.button, { backgroundColor: theme.colors.accent, opacity: activity.activityPostId ? 1 : 0.5 }]}><Text style={styles.buttonText}>{activity.participationMode === 'BOTH' ? '去参与 · 查看活动讨论' : '去活动讨论'}</Text></Pressable> : activity.participationMode === 'FORM' ? <Text style={[styles.meta, { color: theme.colors.textMuted, marginTop: 20 }]}>请使用上方参与表单提交内容。</Text> : null}
        </ScrollView>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { height: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerSpacer: { width: 45 },
  body: { padding: 20, paddingBottom: 36 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { marginTop: 8, fontSize: 26, fontWeight: '800', lineHeight: 34 },
  subtitle: { marginTop: 7, fontSize: 14, lineHeight: 21 },
  metaBox: { marginTop: 16, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, gap: 5 },
  meta: { fontSize: 12, lineHeight: 18 },
  sectionTitle: { marginTop: 20, marginBottom: 7, fontSize: 16, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 23 },
  section: { marginTop: 17, paddingTop: 1, borderTopWidth: StyleSheet.hairlineWidth },
  statusBox: { marginTop: 20, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, gap: 9 },
  statusLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  statusLabel: { fontSize: 12 },
  statusValue: { flexShrink: 1, textAlign: 'right', fontSize: 12, fontWeight: '700' },
  button: { minHeight: 48, marginTop: 22, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
})

export default function TopicActivityDetailScreen() {
  const { user } = useAuth()
  return <TopicActivityDetailContent key={user?.id || 'public'} />
}
