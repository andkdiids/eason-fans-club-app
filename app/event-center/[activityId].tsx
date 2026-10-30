import { getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { eventCenterApi, type EventActivityDetail, type EventRegistrationQuestion } from '@/src/api/event-center'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { GlobalShareButton } from '@/src/components/GlobalShareButton'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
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

export default function EventCenterDetailScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { activityId } = useLocalSearchParams<{ activityId: string }>()
  const { status } = useAuth()
  const [detail, setDetail] = useState<EventActivityDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Answers>({})

  const load = useCallback(async () => {
    if (!activityId) { setError('活动不存在'); setLoading(false); return }
    setLoading(true); setError(null)
    try { setDetail(await eventCenterApi.detail(activityId)) }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '活动详情暂时无法读取')) }
    finally { setLoading(false) }
  }, [activityId])
  useEffect(() => { void load() }, [load])

  const register = async () => {
    if (!detail || busy) return
    const missing = detail.questions.find((question) => question.required && !answers[question.id]?.length)
    if (missing) { Alert.alert('请填写报名信息', `请完成“${missing.title}”。`); return }
    setBusy(true)
    try {
      await eventCenterApi.register(detail.activity.id, answers)
      Alert.alert('报名已提交', '报名状态已更新。', [{ text: '查看状态', onPress: () => void load() }])
    } catch (cause) {
      const message = getUserFacingErrorMessage(cause, '报名结果暂时无法确认')
      Alert.alert('报名状态待确认', `${message}\n请刷新查看最新状态，暂时不要重复提交。`, [{ text: '知道了' }, { text: '刷新状态', onPress: () => void load() }])
    } finally { setBusy(false) }
  }

  const confirmRegistration = () => {
    if (!detail) return
    const fee = detail.activity.registrationFee
    const feeText = fee > 0 ? `当前报名费为 ${fee} 挂号费，资格与扣费按活动规则处理。` : '此活动当前可免费报名，具体资格按活动规则处理。'
    Alert.alert('确认报名', `${feeText}\n提交后会按活动规则保存报名资料。`, [{ text: '再看看', style: 'cancel' }, { text: '确认报名', onPress: () => void register() }])
  }

  const cancelRegistration = () => {
    if (!detail || busy) return
    Alert.alert('取消报名', '是否按活动规则取消报名并处理退款？', [{ text: '保留报名', style: 'cancel' }, { text: '确认取消', style: 'destructive', onPress: () => void (async () => {
      setBusy(true)
      try {
        await eventCenterApi.cancelRegistration(detail.activity.id)
        Alert.alert('已提交取消', '报名状态已更新。', [{ text: '查看状态', onPress: () => void load() }])
      } catch (cause) {
        const message = getUserFacingErrorMessage(cause, '取消结果暂时无法确认')
        Alert.alert('状态待确认', `${message}\n请刷新查看最新状态，暂时不要重复提交。`, [{ text: '知道了' }, { text: '刷新状态', onPress: () => void load() }])
      } finally { setBusy(false) }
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
  const canRegister = detail.canRegister && !registration
  return <Screen edges={['top']}>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable><Text numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>活动详情</Text><GlobalShareButton target={{ kind: 'activity', activityId: activity.id, title: activity.title, description: activity.subtitle || activity.description, date: dateRange(activity.startsAt, activity.endsAt), location: activity.locationName || activity.locationAddress || activity.onlineUrl, imageUrl: activity.bannerUrl || activity.coverUrl, statusLabel: activity.displayStatus }} accessibilityLabel="分享活动" /></View>
    <ScrollView contentContainerStyle={styles.content}>
      <RemoteImage uri={activity.bannerUrl || activity.coverUrl} label={activity.title} style={styles.banner} />
      <Text style={[styles.title, { color: theme.colors.text }]}>{activity.title}</Text>
      {activity.subtitle ? <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{activity.subtitle}</Text> : null}
      <Text style={[styles.status, { color: theme.colors.accent }]}>{activity.displayStatus || activity.status}</Text>
      <Text style={[styles.body, { color: theme.colors.text }]}>{activity.description || '暂无活动介绍'}</Text>
      <View style={[styles.info, { borderColor: theme.colors.border }]}>
        <Info label="活动时间" value={dateRange(activity.startsAt, activity.endsAt)} color={theme.colors.text} muted={theme.colors.textMuted} />
        <Info label="报名截止" value={activity.registrationEndAt ? formatServerDate(activity.registrationEndAt) : '以活动页面状态为准'} color={theme.colors.text} muted={theme.colors.textMuted} />
        <Info label="活动地点" value={[activity.locationName, activity.locationAddress, activity.onlineUrl].filter(Boolean).join(' · ') || '待公布'} color={theme.colors.text} muted={theme.colors.textMuted} />
        <Info label="报名人数" value={`${detail.registrationCount}${activity.signupLimit ? ` / ${activity.signupLimit}` : ''}`} color={theme.colors.text} muted={theme.colors.textMuted} />
        <Info label="报名费用" value={activity.registrationFee > 0 ? `${activity.registrationFee} 挂号费${activity.feeDescription ? ` · ${activity.feeDescription}` : ''}` : '免费'} color={theme.colors.text} muted={theme.colors.textMuted} />
        {activity.organizer ? <Info label="主办方" value={activity.organizer} color={theme.colors.text} muted={theme.colors.textMuted} /> : null}
        {activity.contactInfo ? <Info label="联系信息" value={activity.contactInfo} color={theme.colors.text} muted={theme.colors.textMuted} /> : null}
        {activity.pointsReward !== null && activity.pointsReward !== undefined ? <Info label="积分奖励" value={`${activity.pointsReward}`} color={theme.colors.text} muted={theme.colors.textMuted} /> : null}
      </View>

      {registration?.status === 'ACTIVE' ? <View style={[styles.registration, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>已报名</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>报名时间：{registration.registeredAt ? formatServerDate(registration.registeredAt) : '已确认'}</Text>
        {registration.verificationToken ? <><Text style={[styles.meta, { color: theme.colors.textMuted }]}>参与凭证</Text><Text selectable style={[styles.token, { color: theme.colors.text }]}>{registration.verificationToken}</Text></> : null}
        {registration.checkedInAt ? <Text style={[styles.meta, { color: theme.colors.success }]}>已核销 · {formatServerDate(registration.checkedInAt)}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={cancelRegistration} style={[styles.secondaryAction, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>{busy ? '处理中…' : '申请取消报名'}</Text></Pressable>
      </View> : registration?.status === 'CANCELLED' ? <Text style={[styles.notice, { color: theme.colors.textMuted }]}>此活动的报名记录已取消。</Text> : null}

      {canRegister ? <View style={styles.form}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>报名资料</Text>
        {questions.length ? questions.map(renderQuestion) : <Text style={[styles.meta, { color: theme.colors.textMuted }]}>此活动无需填写额外资料。</Text>}
        <Pressable accessibilityRole="button" disabled={busy} onPress={confirmRegistration} style={[styles.action, { backgroundColor: theme.colors.accent, opacity: busy ? 0.65 : 1 }]}>{busy ? <ActivityIndicator color={theme.colors.surface} /> : <Text style={{ color: theme.colors.surface, fontWeight: '700' }}>确认报名</Text>}</Pressable>
      </View> : null}
      {!registration && !detail.canRegister ? <Text style={[styles.notice, { color: theme.colors.textMuted }]}>当前活动暂不可报名。</Text> : null}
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
  content: { padding: 16, gap: 12 },
  banner: { width: '100%', aspectRatio: 1.9, borderRadius: 8 },
  title: { fontSize: 22, fontWeight: '700', lineHeight: 29 },
  subtitle: { fontSize: 15, lineHeight: 22 },
  status: { fontSize: 13, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 22 },
  info: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8, marginTop: 4 },
  infoRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 5 },
  infoLabel: { width: 76, fontSize: 12 },
  infoValue: { flex: 1, fontSize: 13, lineHeight: 19 },
  registration: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 14, gap: 8 },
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
  token: { fontSize: 13, fontWeight: '700', lineHeight: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
})
