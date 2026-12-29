import { attributeMaterialReminderWithRetry } from '@/src/api/material-reminders'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import QRCode from 'react-native-qrcode-svg'
import { activityCheckinUrl, eventCenterApi, type ActivityLottery, type EventActivityDetail, type EventRegistrationQuestion, type PublicActivityLotteryWinnersPage } from '@/src/api/event-center'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { GlobalShareButton } from '@/src/components/GlobalShareButton'
import { Screen } from '@/src/components/Screen'
import { adminCenterApi, nativeAdminScope } from '@/src/api/admin-center'
import { formatServerDate } from '@/src/lib/date'
import { activityRegistrationBlockedMessage, evaluateActivityRegistration, isTopicActivityType, topicActivityPostPath } from '@/src/lib/event-center-rules'
import { profileRouteForUid } from '@/src/lib/user-identity'
import { useAppTheme } from '@/src/theme'

type Answers = Record<string, string | string[]>

function dateRange(start?: string | null, end?: string | null) {
  const left = start ? formatServerDate(start) : ''
  const right = end ? formatServerDate(end) : ''
  if (left && right && left !== right) return `${left} — ${right}`
  return left || right || '时间待公布'
}

function setMultiAnswer(current: Answers, questionId: string, value: string) {
  const previous = Array.isArray(current[questionId]) ? current[questionId] as string[] : []
  return { ...current, [questionId]: previous.includes(value) ? previous.filter((item) => item !== value) : [...previous, value] }
}

function ActivityPublicWinners({ activityId, lottery }: { activityId: string; lottery: ActivityLottery }) {
  const theme = useAppTheme()
  const router = useRouter()
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<PublicActivityLotteryWinnersPage | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (lottery.status !== 'DRAWN') { setResult(null); return }
    let active = true
    setLoading(true)
    setError(null)
    void eventCenterApi.publicWinners(activityId, lottery.id, page, 20).then((next) => {
      if (active) setResult(next)
    }).catch((cause) => {
      if (active) setError(getUserFacingErrorMessage(cause, '中奖名单暂时无法读取'))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [activityId, lottery.id, lottery.status, page, retry])

  if (lottery.status === 'RESULTS_UNAVAILABLE') return <Text style={[styles.meta, { color: theme.colors.textMuted }]}>开奖记录暂时无法核验，名单未公开。</Text>
  if (lottery.status !== 'DRAWN') return null
  return <View style={styles.publicWinnerList}>
    {!loading && !error && result?.status === 'DRAWN' ? <Text style={[styles.meta, { color: theme.colors.success }]}>中奖名单已公开</Text> : null}
    {!loading && !error && result?.status === 'SCHEDULED' ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>尚未开奖。</Text> : null}
    {!loading && !error && result?.status === 'RESULTS_UNAVAILABLE' ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>开奖记录暂时无法核验，名单未公开。</Text> : null}
    {loading ? <ActivityIndicator color={theme.colors.accent} /> : null}
    {error ? <View style={{ gap: 6 }}><Text accessibilityRole="alert" style={[styles.meta, { color: theme.colors.danger }]}>{error}</Text><Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)}><Text style={{ color: theme.colors.accent }}>重试加载名单</Text></Pressable></View> : null}
    {!loading && !error && result?.status === 'DRAWN' && result.winners.length === 0 ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>本批次暂无可公开的中奖记录。</Text> : null}
    {!loading && !error && result?.status === 'DRAWN' ? result.winners.map((row, index) => {
      const profile = row.uid ? profileRouteForUid(row.uid) : null
      const rowView = <View style={styles.publicWinnerRow}>
        <RemoteImage uri={row.avatarUrl} label={row.nickname} style={styles.publicWinnerAvatar} />
        <View style={styles.prizeCopy}>
          <Text style={[styles.meta, { color: theme.colors.text }]}>{row.nickname}{row.uid ? ` · E院ID ${row.uid}` : ''}</Text>
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{[row.tierName, row.prizeName].filter(Boolean).join(' · ')}{row.wonAt ? ` · ${formatServerDate(row.wonAt)}` : ''}</Text>
          {row.rewardStatus ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{row.rewardStatus}{row.rewardAt ? ` · ${formatServerDate(row.rewardAt)}` : ''}</Text> : null}
        </View>
      </View>
      return profile
        ? <Pressable key={`${row.uid}:${row.wonAt}:${index}`} accessibilityRole="button" accessibilityLabel={`查看中奖用户 ${row.nickname}`} onPress={() => router.push(profile)}>{rowView}</Pressable>
        : <View key={`${row.nickname}:${row.wonAt}:${index}`}>{rowView}</View>
    }) : null}
    {result?.status === 'DRAWN' && result.totalPages > 1 ? <View style={styles.winnerPagination}>
      <Pressable accessibilityRole="button" disabled={page <= 1 || loading} onPress={() => setPage((value) => Math.max(1, value - 1))} style={styles.paginationButton}><Text style={{ color: page <= 1 ? theme.colors.textMuted : theme.colors.accent }}>上一页</Text></Pressable>
      <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{result.page} / {result.totalPages} · 共 {result.total} 人</Text>
      <Pressable accessibilityRole="button" disabled={page >= result.totalPages || loading} onPress={() => setPage((value) => Math.min(result.totalPages, value + 1))} style={styles.paginationButton}><Text style={{ color: page >= result.totalPages ? theme.colors.textMuted : theme.colors.accent }}>下一页</Text></Pressable>
    </View> : null}
  </View>
}

export default function EventCenterDetailScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { activityId, reminder } = useLocalSearchParams<{ activityId: string; reminder?:string }>()
  const exposure=typeof reminder==='string'&&/^[A-Za-z0-9_-]{1,191}$/.test(reminder)?reminder:undefined
  const { status, sessionGeneration } = useAuth()
  const [detail, setDetail] = useState<EventActivityDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Answers>({})
  const [showCheckinCode, setShowCheckinCode] = useState(false)
  const [canManageActivities, setCanManageActivities] = useState(false)
  const loadSequence = useRef(0)
  const operationGeneration = useRef(0)
  const operationInFlight = useRef(false)
  const topicRedirectRef = useRef<string | null>(null)

  const load = useCallback(async () => {
    if (!activityId) { setError('活动不存在'); setLoading(false); return false }
    const sequence = ++loadSequence.current
    setLoading(true); setError(null)
    try {
      const nextDetail = await eventCenterApi.detail(activityId)
      if (sequence === loadSequence.current) { setDetail(nextDetail); return true }
      return false
    } catch (cause) {
      if (sequence === loadSequence.current) setError(getUserFacingErrorMessage(cause, '活动详情暂时无法读取'))
      return false
    } finally {
      if (sequence === loadSequence.current) setLoading(false)
    }
  }, [activityId])
  useFocusEffect(useCallback(() => {
    void sessionGeneration
    operationGeneration.current += 1
    operationInFlight.current = false
    setDetail(null); setAnswers({}); setShowCheckinCode(false); setBusy(false)
    topicRedirectRef.current = null
    if (status === 'authenticated') void load()
    else setLoading(false)
    return () => { loadSequence.current += 1; operationGeneration.current += 1; operationInFlight.current = false }
  }, [load, sessionGeneration, status]))
  useEffect(() => {
    if (!detail || !isTopicActivityType(detail.activity.type) || topicRedirectRef.current === detail.activity.id) return
    topicRedirectRef.current = detail.activity.id
    const path = topicActivityPostPath(detail.activity)
    if (path) router.replace(path as never)
  }, [detail, router])
  useEffect(() => {
    if (status !== 'authenticated') { setCanManageActivities(false); return }
    let active = true
    void adminCenterApi.capabilities().then((modules) => {
      if (active) setCanManageActivities(modules.some((module) => module.id === 'activities' && module.available && module.scopes.includes('activity_manage')))
    }).catch((cause) => {
      if (__DEV__) console.warn('[EventCenter] Unable to load activity management capability', cause)
      if (active) setCanManageActivities(false)
    })
    return () => { active = false }
  }, [sessionGeneration, status])

  const register = async () => {
    if (!detail || operationInFlight.current) return
    const gate = evaluateActivityRegistration(detail.activity, detail.canRegister)
    if (!gate.allowed) { Alert.alert('暂不可报名', activityRegistrationBlockedMessage(gate.reason)); return }
    const missing = detail.questions.find((question) => question.required && !answers[question.id]?.length)
    if (missing) { Alert.alert('请填写报名信息', `请完成“${missing.title}”。`); return }
    operationInFlight.current = true
    const generation = operationGeneration.current
    setBusy(true)
    try {
      const result = await eventCenterApi.register(detail.activity.id, answers)
      if (generation !== operationGeneration.current) return
      setDetail((current) => current ? {
        ...current,
        registration: result.registration || current.registration,
        isRegistered: result.isRegistered || Boolean(result.registration),
        registrationStatus: result.registration?.status || current.registrationStatus,
        registrationCount: result.registrationCount ?? current.registrationCount,
        registrationState: result.registrationState || current.registrationState,
        canRegister: false,
      } : current)
      const redemption = result.registration?.linkedMaterialRedemption
      if(exposure&&result.registration?.status==='ACTIVE'&&redemption?.id)void attributeMaterialReminderWithRetry(exposure,redemption.id)
      if (redemption) {
        Alert.alert('报名成功', `活动物料「${redemption.title}」已加入我的兑换。`, [
          { text: '稍后查看', style: 'cancel' },
          { text: '查看我的兑换', onPress: () => router.push('/material-redemptions/me') },
        ])
      } else {
        Alert.alert('报名已提交', '报名状态已更新。', [{ text: '查看状态', onPress: () => void load() }])
      }
    } catch (cause) {
      if (generation !== operationGeneration.current) return
      const message = getUserFacingErrorMessage(cause, '报名结果暂时无法确认')
      Alert.alert('报名状态待确认', `${message}\n请刷新查看最新状态，暂时不要重复提交。`, [{ text: '知道了' }, { text: '刷新状态', onPress: () => void load() }])
    } finally { if (generation === operationGeneration.current) { operationInFlight.current = false; setBusy(false) } }
  }

  const confirmRegistration = () => {
    if (!detail || operationInFlight.current) return
    const gate = evaluateActivityRegistration(detail.activity, detail.canRegister)
    if (!gate.allowed) { Alert.alert('暂不可报名', activityRegistrationBlockedMessage(gate.reason)); return }
    const confirmationGeneration = operationGeneration.current
    const fee = detail.activity.registrationFee
    const feeText = fee > 0 ? `当前报名费为 ${fee} 挂号费，资格与扣费按活动规则处理。` : '此活动当前可免费报名，具体资格按活动规则处理。'
    Alert.alert('确认报名', `${feeText}\n提交后会按活动规则保存报名资料。`, [{ text: '再看看', style: 'cancel' }, { text: '确认报名', onPress: () => { if (confirmationGeneration === operationGeneration.current) void register() } }])
  }

  const cancelRegistration = () => {
    if (!detail || operationInFlight.current) return
    const confirmationGeneration = operationGeneration.current
    Alert.alert('取消报名', '是否按活动规则取消报名并处理退款？', [{ text: '保留报名', style: 'cancel' }, { text: '确认取消', style: 'destructive', onPress: () => void (async () => {
      if (confirmationGeneration !== operationGeneration.current || operationInFlight.current) return
      operationInFlight.current = true
      const generation = operationGeneration.current
      setBusy(true)
      try {
        await eventCenterApi.cancelRegistration(detail.activity.id)
        if (generation !== operationGeneration.current) return
        const refreshed = await load()
        if (generation !== operationGeneration.current) return
        Alert.alert('已提交取消', refreshed ? '报名状态已更新。' : '取消请求已提交，但最新状态暂时无法读取，请稍后刷新。')
      } catch (cause) {
        if (generation !== operationGeneration.current) return
        const message = getUserFacingErrorMessage(cause, '取消结果暂时无法确认')
        Alert.alert('状态待确认', `${message}\n请刷新查看最新状态，暂时不要重复提交。`, [{ text: '知道了' }, { text: '刷新状态', onPress: () => void load() }])
      } finally { if (generation === operationGeneration.current) { operationInFlight.current = false; setBusy(false) } }
    })() }])
  }

  const renderQuestion = (question: EventRegistrationQuestion) => {
    const current = answers[question.id]
    const choice = question.type === 'SINGLE_SELECT' || question.type === 'SELECT' || question.type === 'MULTI_SELECT'
    return <View key={question.id} style={styles.question}>
      <Text style={[styles.questionTitle, { color: theme.colors.text }]}>{question.title}{question.required ? ' *' : ''}</Text>
      {choice ? <View style={styles.options}>{question.options.map((option) => {
        const selected = Array.isArray(current) ? current.includes(option.value) : current === option.value
        const onPress = () => setAnswers((value) => question.type === 'MULTI_SELECT' ? setMultiAnswer(value, question.id, option.value) : { ...value, [question.id]: option.value })
        return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.option, { borderColor: selected ? theme.colors.accent : theme.colors.border, backgroundColor: selected ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: selected ? theme.colors.accent : theme.colors.text }}>{option.label}</Text></Pressable>
      })}</View> : <TextInput
        accessibilityLabel={question.title}
        value={typeof current === 'string' ? current : ''}
        onChangeText={(value) => setAnswers((previous) => ({ ...previous, [question.id]: value }))}
        placeholder={question.placeholder || '请填写'}
        placeholderTextColor={theme.colors.textMuted}
        keyboardType={question.type === 'NUMBER' ? 'numeric' : question.type === 'PHONE' ? 'phone-pad' : 'default'}
        multiline={question.type === 'TEXTAREA'}
        textAlignVertical={question.type === 'TEXTAREA' ? 'top' : 'center'}
        style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, minHeight: question.type === 'TEXTAREA' ? 92 : 44 }]}
      />}
    </View>
  }

  if (status === 'unauthenticated') return <Screen edges={['top']}><View style={[styles.header, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable><Text style={[styles.headerTitle, { color: theme.colors.text }]}>活动详情</Text><View style={styles.back} /></View><View style={styles.center}><Text style={{ color: theme.colors.textMuted }}>登录后查看详情和报名状态</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')} style={[styles.action, { backgroundColor: theme.colors.accent }]}><Text style={{ color: theme.colors.surface, fontWeight: '700' }}>去登录</Text></Pressable></View></Screen>
  if (loading && !detail) return <Screen edges={['top']}><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取活动详情…</Text></View></Screen>
  if (error && !detail) return <Screen edges={['top']}><ErrorView message={error} onRetry={() => void load()} /></Screen>
  if (!detail) return <Screen edges={['top']}><ErrorView message="活动详情暂不可用" onRetry={() => void load()} /></Screen>

  const { activity, registration, questions } = detail
  if (isTopicActivityType(activity.type)) return <Screen edges={['top']}>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable><Text style={[styles.headerTitle, { color: theme.colors.text }]}>话题活动</Text><View style={styles.back} /></View>
    <View style={styles.center}>
      <Text style={[styles.title, { color: theme.colors.text, textAlign: 'center' }]}>{activity.title}</Text>
      <Text style={{ color: theme.colors.textMuted, textAlign: 'center' }}>{activity.activityPostId ? '正在打开关联帖子…' : '关联帖子不存在或已删除，暂时无法从活动中心进入。'}</Text>
      {!activity.activityPostId ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/activities/[activityId]', params: { activityId: activity.id } })} style={[styles.secondaryAction, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>查看话题活动参与状态</Text></Pressable> : null}
    </View>
  </Screen>
  const registrationGate = evaluateActivityRegistration(activity, detail.canRegister)
  const canRegister = registrationGate.allowed && !registration
  return <Screen edges={['top']}>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable><Text numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>活动详情</Text><GlobalShareButton target={{ kind: 'activity', activityId: activity.id, title: activity.title, description: activity.subtitle || activity.description, date: dateRange(activity.startsAt, activity.endsAt), location: activity.locationName || activity.locationAddress || activity.onlineUrl, imageUrl: activity.bannerUrl || activity.coverUrl, statusLabel: activity.displayStatus }} accessibilityLabel="分享活动" /></View>
    <ScrollView contentContainerStyle={styles.content}>
      <RemoteImage uri={activity.bannerUrl || activity.coverUrl} label={activity.title} resizeMode="contain" style={[styles.banner, { backgroundColor: theme.colors.surfaceMuted }]} />
      <View style={styles.titleLine}>
        <Text style={[styles.title, { color: theme.colors.text }]}>{activity.title}</Text>
        <Text style={[styles.status, { color: theme.colors.accent }]}>{({ UPCOMING: '即将开始', ONGOING: '进行中', ENDED: '已结束', CANCELLED: '已取消' } as Record<string, string>)[activity.displayStatus || activity.status] || activity.displayStatus || activity.status}</Text>
      </View>
      {activity.subtitle ? <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{activity.subtitle}</Text> : null}
      <Text style={[styles.body, { color: theme.colors.text }]}>{activity.description || '暂无活动介绍'}</Text>
      <View style={[styles.info, { borderColor: theme.colors.border }]}>
        <Info label="活动时间" value={dateRange(activity.startsAt, activity.endsAt)} color={theme.colors.text} muted={theme.colors.textMuted} />
        <Info label="报名截止" value={activity.registrationEndAt ? formatServerDate(activity.registrationEndAt) : '以活动页面状态为准'} color={theme.colors.text} muted={theme.colors.textMuted} />
        <Info label="活动地点" value={[activity.locationName, activity.locationAddress, activity.onlineUrl].filter(Boolean).join(' · ') || '待公布'} color={theme.colors.text} muted={theme.colors.textMuted} />
        <Info label="报名人数" value={`${detail.registrationCount}${activity.signupLimit ? ` / ${activity.signupLimit}` : ''}`} color={theme.colors.text} muted={theme.colors.textMuted} />
        <Info label="报名费用" value={activity.registrationFee > 0 ? `${activity.registrationFee} 挂号费${activity.feeDescription ? ` · ${activity.feeDescription}` : ''}` : '免费'} color={theme.colors.text} muted={theme.colors.textMuted} />
        {activity.linkedMaterial ? <View style={styles.linkedMaterialBlock} testID="activity-linked-material">
          <Text style={[styles.infoLabel, { color: theme.colors.textMuted }]}>报名赠送物料</Text>
          <View style={styles.prizeRow}>
            <RemoteImage uri={activity.linkedMaterial.coverImageUrl} label={activity.linkedMaterial.title} style={styles.prizeImage} />
            <View style={styles.prizeCopy}>
              <Text style={[styles.prizeName, { color: theme.colors.text }]}>{activity.linkedMaterial.title}</Text>
              <Text style={[styles.meta, { color: theme.colors.textMuted }]}>数量 ×1</Text>
              <Text style={[styles.meta, { color: activity.linkedMaterial.stockRemaining > 0 ? theme.colors.textMuted : theme.colors.danger }]}>{activity.linkedMaterial.stockRemaining > 0 ? '报名后自动加入我的兑换' : '当前暂无库存'}</Text>
            </View>
          </View>
        </View> : null}
        {activity.organizer ? <Info label="主办方" value={activity.organizer} color={theme.colors.text} muted={theme.colors.textMuted} /> : null}
        {activity.contactInfo ? <Info label="联系信息" value={activity.contactInfo} color={theme.colors.text} muted={theme.colors.textMuted} /> : null}
        {activity.pointsReward !== null && activity.pointsReward !== undefined ? <Info label="积分奖励" value={`${activity.pointsReward}`} color={theme.colors.text} muted={theme.colors.textMuted} /> : null}
      </View>

      {registration?.status === 'ACTIVE' ? <View style={[styles.registration, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>已报名</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>报名时间：{registration.registeredAt ? formatServerDate(registration.registeredAt) : '已确认'}</Text>
        {registration.linkedMaterialRedemption ? <View style={styles.linkedMaterialNotice} testID="activity-linked-material-redemption">
          <Text style={[styles.meta, { color: theme.colors.success }]}>活动物料「{registration.linkedMaterialRedemption.title}」已加入我的兑换</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/material-redemptions/me')} style={[styles.secondaryAction, { borderColor: theme.colors.border }]}>
            <Text style={{ color: theme.colors.accent, fontWeight: '700' }}>查看我的兑换</Text>
          </Pressable>
        </View> : activity.linkedMaterial ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>报名成功后，活动物料将自动加入我的兑换。</Text> : null}
        {activity.verificationMode === 'QR' && registration.verificationToken ? <>
          <Pressable accessibilityRole="button" accessibilityLabel="查看我的核销码" onPress={() => setShowCheckinCode(true)} style={[styles.secondaryAction, { borderColor: theme.colors.border }]} testID="activity-my-checkin-code">
            <Text style={{ color: theme.colors.accent, fontWeight: '700' }}>我的核销码</Text>
          </Pressable>
          <Modal visible={showCheckinCode} transparent animationType="fade" onRequestClose={() => setShowCheckinCode(false)}>
            <View style={styles.modalBackdrop}>
              <View style={[styles.qrCard, styles.qrModal, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Text style={[styles.qrTitle, { color: theme.colors.text }]}>{activity.title}</Text>
                <Text style={[styles.checkedIn, { color: registration.checkedInAt ? theme.colors.success : theme.colors.accent }]}>{registration.checkedInAt ? '已核销' : '待核销'}</Text>
                <View style={styles.qrFrame}>
                  <QRCode value={activityCheckinUrl(registration.verificationToken)} size={216} ecl="M" quietZone={8} backgroundColor="#FFFFFF" color="#171717" />
                </View>
                <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{registration.checkedInAt ? `核销时间：${formatServerDate(registration.checkedInAt)}` : '到场时向工作人员展示此二维码。'}</Text>
                <Pressable accessibilityRole="button" onPress={() => setShowCheckinCode(false)} style={[styles.action, { backgroundColor: theme.colors.accent }]}><Text style={{ color: theme.colors.surface, fontWeight: '700' }}>关闭</Text></Pressable>
              </View>
            </View>
          </Modal>
        </> : null}
        {registration.checkedInAt && activity.verificationMode !== 'QR' ? <Text style={[styles.meta, { color: theme.colors.success }]}>已完成签到 · {formatServerDate(registration.checkedInAt)}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={cancelRegistration} style={[styles.secondaryAction, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>{busy ? '处理中…' : '申请取消报名'}</Text></Pressable>
      </View> : registration?.status === 'CANCELLED' ? <Text style={[styles.notice, { color: theme.colors.textMuted }]}>此活动的报名记录已取消。</Text> : null}

      {nativeAdminScope.activities && canManageActivities ? <Pressable accessibilityRole="button" accessibilityLabel="扫码核销" onPress={() => router.push({ pathname: '/admin/activity-scanner', params: { activityId: activity.id } })} style={[styles.secondaryAction, { borderColor: theme.colors.border }]} testID="activity-admin-scan-entry"><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>扫码核销</Text></Pressable> : null}

      {detail.lotteries.length > 0 ? <View style={[styles.lotterySection, { borderColor: theme.colors.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>活动抽奖</Text>
        {detail.lotteries.map((lottery) => <View key={lottery.id} style={[styles.lotteryCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.lotteryTitle, { color: theme.colors.text }]}>{lottery.title}</Text>
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{lottery.status === 'DRAWN' ? '已开奖' : '待开奖'}{lottery.drawAt ? ` · 开奖时间：${formatServerDate(lottery.drawAt)}` : ''}</Text>
          {lottery.status === 'DRAWN' ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>开奖批次 {lottery.id} · 候选 {lottery.eligibleCount ?? 0} 人 · 中奖 {lottery.winnerCount ?? 0} 人{lottery.drawnAt ? ` · 开奖完成 ${formatServerDate(lottery.drawnAt)}` : ''}</Text> : null}
          {lottery.description ? <Text style={[styles.body, { color: theme.colors.text }]}>{lottery.description}</Text> : null}
          {lottery.prizes.length ? <View style={styles.prizeList}>
            {lottery.prizes.map((prize) => <View key={prize.id} style={styles.prizeRow}>
              {prize.imageUrl ? <RemoteImage uri={prize.imageUrl} label={prize.name} style={styles.prizeImage} /> : prize.badge?.imageUrl ? <RemoteImage uri={prize.badge.imageUrl} label={prize.badge.name} style={styles.prizeImage} /> : null}
              <View style={styles.prizeCopy}>
                {prize.tierName ? <Text style={[styles.prizeTier, { color: theme.colors.accent }]}>{prize.tierName}</Text> : null}
                <Text style={[styles.prizeName, { color: theme.colors.text }]}>{prize.name}</Text>
                <Text style={[styles.meta, { color: theme.colors.textMuted }]}>数量：{prize.quantity}</Text>
                {prize.description ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{prize.description}</Text> : null}
              </View>
            </View>)}
          </View> : null}
          <ActivityPublicWinners activityId={activity.id} lottery={lottery} />
          {lottery.status === 'DRAWN' && lottery.winner ? <View style={[styles.winnerNotice, { backgroundColor: theme.colors.surfaceMuted }]}>
            <Text style={[styles.prizeName, { color: theme.colors.text }]}>我的抽奖结果</Text>
            <Text style={[styles.body, { color: theme.colors.text }]}>{lottery.winner.tierName} · {lottery.winner.prizeName}</Text>
            <Text style={[styles.meta, { color: theme.colors.success }]}>{lottery.winner.redemptionStatus === 'REDEEMED' ? '已领取' : lottery.winner.redeemable ? '可领取' : lottery.winner.fulfillmentStatus === 'FULFILLED' ? '已发放' : lottery.winner.fulfillmentStatus === 'PENDING' ? '处理中' : '请查看活动说明'}</Text>
          </View> : null}
        </View>)}
      </View> : null}

      {canRegister ? <View style={styles.form}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>报名资料</Text>
        {questions.length ? questions.map(renderQuestion) : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>此活动无需填写额外资料。</Text>}
        <Pressable accessibilityRole="button" disabled={busy} onPress={confirmRegistration} style={[styles.action, { backgroundColor: theme.colors.accent, opacity: busy ? 0.65 : 1 }]}>{busy ? <ActivityIndicator color={theme.colors.surface} /> : <Text style={{ color: theme.colors.surface, fontWeight: '700' }}>确认报名</Text>}</Pressable>
      </View> : null}
      {!registration && !canRegister ? <Text style={[styles.notice, { color: theme.colors.textMuted }]}>{activityRegistrationBlockedMessage(registrationGate.reason)}</Text> : null}
      <View style={{ height: 20 }} />
    </ScrollView>
  </Screen>
}

function Info({ label, value, color, muted }: { label: string; value: string; color: string; muted: string }) {
  return <View style={styles.infoRow}><Text style={[styles.infoLabel, { color: muted }]}>{label}</Text><Text style={[styles.infoValue, { color }]}>{value}</Text></View>
}

const styles = StyleSheet.create({
  header: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  back: { width: 64, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  content: { padding: 12, gap: 8 },
  banner: { width: '100%', aspectRatio: 2.2, borderRadius: 7 },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  title: { flex: 1, minWidth: 0, fontSize: 18, fontWeight: '700', lineHeight: 24 },
  subtitle: { fontSize: 15, lineHeight: 22 },
  status: { fontSize: 13, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 22 },
  info: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4, marginTop: 2 },
  infoRow: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  infoLabel: { width: 76, fontSize: 12 },
  infoValue: { flex: 1, fontSize: 13, lineHeight: 19 },
  linkedMaterialBlock: { gap: 8, paddingVertical: 8 },
  registration: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 10, gap: 6 },
  linkedMaterialNotice: { gap: 8, paddingTop: 6 },
  qrCard: { alignItems: 'center', gap: 10, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, marginTop: 6 },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.45)' },
  qrModal: { width: '100%', maxWidth: 360, alignItems: 'center' },
  qrTitle: { fontSize: 15, fontWeight: '700' },
  qrFrame: { padding: 8, backgroundColor: '#FFFFFF' },
  checkedIn: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  lotterySection: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, gap: 10 },
  lotteryCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 14, gap: 8 },
  lotteryTitle: { fontSize: 16, fontWeight: '700' },
  prizeList: { gap: 10, marginTop: 4 },
  prizeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  prizeImage: { width: 56, height: 56, borderRadius: 6 },
  prizeCopy: { flex: 1, gap: 3 },
  prizeTier: { fontSize: 12, fontWeight: '700' },
  prizeName: { fontSize: 14, fontWeight: '700' },
  winnerNotice: { padding: 12, borderRadius: 7, gap: 4, marginTop: 4 },
  publicWinnerList: { gap: 7, marginTop: 6 },
  publicWinnerRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8 },
  publicWinnerAvatar: { width: 34, height: 34, borderRadius: 17 },
  winnerPagination: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 4 },
  paginationButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 },
  form: { gap: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  question: { gap: 7 },
  questionTitle: { fontSize: 14, fontWeight: '600' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 8 },
  action: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, borderRadius: 8, marginTop: 4 },
  secondaryAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, marginTop: 6 },
  notice: { padding: 12, fontSize: 13, lineHeight: 20 },
  meta: { fontSize: 12, lineHeight: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
})
