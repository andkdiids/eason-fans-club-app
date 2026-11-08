import { TopicActionButton, TopicChoice } from '@/src/components/TopicActivityControls'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { randomUUID } from 'expo-crypto'
import { useRouter } from 'expo-router'
import { topicActivityV2Api as api } from '@/src/api/topic-activity-v2'
import { topicActionMessage, topicErrorMessage, togglePollChoice } from '@/src/lib/topic-activity-v2'
import { formatServerDate } from '@/src/lib/date'
import { profileRouteForUid } from '@/src/lib/user-identity'
import { RemoteImage } from '@/src/components/RemoteImage'
import { useAppTheme } from '@/src/theme'
import type { TopicAddress, TopicAddressView, TopicAttempt, TopicLotteryView, TopicPollView, TopicV2View } from '@/src/types/topic-activity-v2'

const emptyAddress: TopicAddress = { recipient: '', phone: '', province: '', city: '', district: '', address: '', remark: '' }
export function TopicActivityInteractive({ view, authenticated, onChanged }: { view: TopicV2View; authenticated: boolean; onChanged: () => Promise<void> }) {
  const theme = useAppTheme()
  const router = useRouter()
  const activityId = view.activity.id
  const [poll, setPoll] = useState<TopicPollView | null>(null)
  const [choices, setChoices] = useState<string[]>([])
  const [attempts, setAttempts] = useState<TopicAttempt[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [testOpen, setTestOpen] = useState(false)
  const [lottery, setLottery] = useState<TopicLotteryView | null>(null)
  const [winnerPage, setWinnerPage] = useState(1)
  const [addressView, setAddressView] = useState<TopicAddressView | null>(null)
  const [address, setAddress] = useState(emptyAddress)
  const [addressOpen, setAddressOpen] = useState(false)
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  // One key for an unchanged answer set, including a retry after a timeout.
  const testKey = useRef<{ signature: string; key: string } | null>(null)
  const program = view.program
  const load = useCallback(async () => {
    setError('')
    const jobs: Promise<void>[] = []
    if (program?.poll.enabled) jobs.push(api.poll(activityId).then((next) => { setPoll(next); setChoices(next.myChoices) }))
    if (program?.test.enabled && authenticated) jobs.push(api.attempts(activityId).then((next) => setAttempts(next.attempts)))
    jobs.push(api.lottery(activityId, winnerPage, 20).then(setLottery))
    const result = await Promise.allSettled(jobs)
    const failed = result.find((row) => row.status === 'rejected')
    if (failed?.status === 'rejected') throw failed.reason
  }, [activityId, authenticated, program?.poll, program?.test, winnerPage])
  useEffect(() => { void load().catch((cause) => setError(topicErrorMessage(cause, '互动内容暂时无法加载'))) }, [load])

  async function run(operation: () => Promise<void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { await operation() }
    catch (cause) { setError(topicErrorMessage(cause, '操作失败，请重试')) }
    finally { lock.current = false; setBusy(false) }
  }
  const text = { color: theme.colors.text }
  const muted = { color: theme.colors.textMuted }
  const line = { borderColor: theme.colors.border }
  const test = program?.test
  const winner = lottery?.myWinner
  const addressEditable = addressView && ['WAITING_ADDRESS', 'TO_SHIP'].includes(addressView.winner.shippingStatus)
  const stateLabels: Record<string, string> = { LOGIN_REQUIRED: '登录后查看资格', WON: '已中奖', SUBMITTED_PENDING: '参与记录审核中', MISSED_DEADLINE: '已错过资格截止时间', FROZEN: '资格已锁定，待开奖', DRAWING: '开奖中', FAILED: '开奖处理中', NOT_ENABLED: '抽奖未开放', EXCEPTION: '物流异常，请联系管理员', UPCOMING: '尚未开始', OPEN: '待开奖', COLLECTING: '资格收集中', PENDING: '待开奖', READY: '待开奖', DRAWN: '已开奖', CLOSED: '已截止', DISABLED: '未开放', CANCELLED: '已取消', PUBLISHED: '已公布', WAITING_ADDRESS: '待填写收件信息', TO_SHIP: '待发货', SHIPPED: '已发货', RECEIVED: '已收货', COMPLETED: '已完成', EXPIRED: '已截止', NOT_ELIGIBLE: '尚无抽奖资格', ELIGIBLE: '已获得抽奖资格', WINNER: '已中奖', NOT_WON: '本次未中奖' }
  return <View style={styles.root}>
    {poll ? <View style={[styles.section, line]}>
      <Text style={[styles.heading, text]}>{poll.poll.title || '活动投票'}</Text>
      {poll.poll.description ? <Text style={[styles.body, muted]}>{poll.poll.description}</Text> : null}
      <Text style={[styles.meta, muted]}>{poll.poll.mode === 'SINGLE' ? '单选' : `最多选择 ${poll.poll.maxChoices} 项`}{poll.poll.allowChange ? ' · 可修改' : ' · 提交后不可修改'}</Text>
      {poll.poll.options.map((option) => <View key={option.id}>{<TopicChoice label={option.label} selected={choices.includes(option.id)} onPress={() => setChoices((current) => togglePollChoice(current, option.id, poll.poll.mode, poll.poll.maxChoices))} disabled={busy || !authenticated || !view.availability?.poll.canSubmit} />}</View>)}
      {authenticated ? <TopicActionButton label={'提交投票'} onPress={() => void run(async () => { await api.vote(activityId, choices); await load(); await onChanged() })} disabled={busy || !choices.length || !view.availability?.poll.canSubmit} /> : null}
      {!view.availability?.poll.canSubmit ? <Text style={[styles.meta, muted]}>{topicActionMessage(view.availability?.poll)}</Text> : null}
      {poll.results ? <View style={styles.group}><Text style={[styles.meta, muted]}>{poll.results.participantCount} 人参与</Text>{poll.results.options.map((option) => <Text key={option.id} style={[styles.body, text]}>{option.label} · {option.count} 票 · {option.percentage}%</Text>)}</View> : <Text style={[styles.meta, muted]}>结果暂未公布</Text>}
    </View> : null}
    {test?.enabled ? <View style={[styles.section, line]}>
      <Text style={[styles.heading, text]}>{test.title || '活动测试'}</Text>
      {test.description ? <Text style={[styles.body, muted]}>{test.description}</Text> : null}
      {authenticated && view.availability?.test.canSubmit ? <TopicActionButton label={testOpen ? '收起题目' : attempts.length ? '再次测试' : '开始测试'} onPress={() => setTestOpen(!testOpen)} disabled={busy} /> : <Text style={[styles.meta, muted]}>{topicActionMessage(view.availability?.test)}</Text>}
      {testOpen ? <View style={styles.group}>{test.questions.map((question, index) => <View style={styles.question} key={question.id}>
        <Text style={[styles.body, text]}>{index + 1}. {question.prompt}</Text>
        {question.options.map((option) => <View key={option.id}>{<TopicChoice label={option.label} selected={answers[question.id] === option.id} onPress={() => { testKey.current = null; setAnswers((current) => ({ ...current, [question.id]: option.id })) }} disabled={busy} />}</View>)}
      </View>)}
      {<TopicActionButton label={'完成测试'} onPress={() => void run(async () => {
        const signature = JSON.stringify(answers)
        if (testKey.current?.signature !== signature) testKey.current = { signature, key: randomUUID() }
        const result = await api.submitTest(activityId, answers, testKey.current.key)
        setAttempts((current) => [result.attempt, ...current.filter((item) => item.id !== result.attempt.id)])
        setTestOpen(false); setAnswers({}); testKey.current = null
        await load(); await onChanged()
      })} disabled={busy || test.questions.some((question) => !answers[question.id]) || !view.availability?.test.canSubmit} />}</View> : null}
      {attempts.map((attempt) => <View style={[styles.result, line]} key={attempt.id}>
        <Text style={[styles.heading, text]}>{attempt.resultSnapshot.title}</Text>
        <Text style={[styles.body, text]}>{attempt.resultSnapshot.description}</Text>
        {attempt.resultSnapshot.score !== null && attempt.resultSnapshot.score !== undefined ? <Text style={[styles.meta, muted]}>得分 {attempt.resultSnapshot.score} / {attempt.resultSnapshot.maxScore}</Text> : null}
        <Text style={[styles.meta, muted]}>{formatServerDate(attempt.completedAt)}</Text>
        {attempt.resultSnapshot.imageUrl ? <Image accessibilityLabel="测试结果图片" source={{ uri: attempt.resultSnapshot.imageUrl }} style={styles.resultImage} resizeMode="contain" /> : null}
      </View>)}
    </View> : null}
    {lottery?.enabled && lottery.config ? <View style={[styles.section, line]}>
      <Text style={[styles.heading, text]}>{lottery.config.title || '实物抽奖'}</Text>
      <Text style={[styles.body, muted]}>{lottery.config.description}</Text>
      <Text style={[styles.meta, muted]}>{stateLabels[lottery.state || ''] || '状态待更新'}{lottery.myStatus ? ` · ${stateLabels[lottery.myStatus] || '请查看抽奖进度'}` : ''}</Text>
      {lottery.myEligibility ? <Text style={[styles.meta, muted]}>有效资格 {lottery.myEligibility.count} 次</Text> : null}
      {lottery.config.drawAt ? <Text style={[styles.meta, muted]}>开奖 {formatServerDate(lottery.config.drawAt)}</Text> : null}
      {lottery.config.eligibilityDeadline ? <Text style={[styles.meta, muted]}>资格截止 {formatServerDate(lottery.config.eligibilityDeadline)}</Text> : null}
      {lottery.state === 'DRAWN' && lottery.draw ? <Text style={[styles.meta, muted]}>开奖批次 {lottery.draw.id} · 候选 {lottery.draw.candidateCount ?? 0} 人 · 中奖 {lottery.draw.winnerCount ?? 0} 人{lottery.draw.drawnAt ? ` · 开奖完成 ${formatServerDate(lottery.draw.drawnAt)}` : ''}</Text> : null}
      {lottery.config.prizes.map((prize) => <View key={prize.id} style={styles.group}><Text style={[styles.body, text]}>{prize.name} × {prize.quantity}</Text><Text style={[styles.meta, muted]}>{prize.description}</Text>{prize.imageUrl ? <Image accessibilityLabel={prize.name} source={{ uri: prize.imageUrl }} style={styles.prizeImage} /> : null}</View>)}
      {winner ? <View style={[styles.result, line]}><Text style={[styles.heading, text]}>你获得了：{winner.prize.name}</Text><Text style={[styles.meta, muted]}>收件信息截止 {formatServerDate(winner.addressDeadline)} · {stateLabels[winner.shippingStatus] || '状态待更新'}</Text>
        {<TopicActionButton label={'查看 / 填写收件信息'} onPress={() => void run(async () => {
          const result = await api.address(activityId, winner.id)
          setAddressView(result); setAddress(result.address || { ...emptyAddress }); setConsent(false); setAddressOpen(true)
        })} disabled={busy} />}
      </View> : null}
      {addressOpen && addressView ? <View style={[styles.result, line]}>
        <Text style={[styles.heading, text]}>中奖收件信息</Text>
        {addressView.shipment ? <Text style={[styles.body, text]}>物流：{addressView.shipment.carrier || '待更新'} {addressView.shipment.trackingNumber || ''}</Text> : null}
        {(['recipient', 'phone', 'province', 'city', 'district', 'address', 'remark'] as const).map((key) => {
          const labels = { recipient: '收件人', phone: '联系电话', province: '省份', city: '城市', district: '区县', address: '详细地址', remark: '备注（可选）' }
          return <TextInput key={key} accessibilityLabel={labels[key]} placeholder={labels[key]} placeholderTextColor={theme.colors.textMuted} value={address[key]} editable={!busy && Boolean(addressEditable)} onChangeText={(value) => setAddress((current) => ({ ...current, [key]: value }))} autoComplete="off" maxLength={key === 'remark' ? 500 : key === 'address' ? 300 : key === 'phone' ? 32 : 80} keyboardType={key === 'phone' ? 'phone-pad' : 'default'} style={[styles.input, text, line]} />
        })}
        {addressEditable ? <>
          {<TopicChoice label={'同意将以上收件信息用于本次奖品寄送'} selected={consent} onPress={() => setConsent(!consent)} disabled={busy} />}
          {<TopicActionButton label={'保存收件信息'} onPress={() => void run(async () => {
            if (!winner || !consent) return
            const result = await api.saveAddress(activityId, winner.id, address, true)
            setAddressView(result); setAddress({ ...emptyAddress }); setAddressOpen(false); setConsent(false)
            await load()
          })} disabled={busy || !consent || Object.entries(address).some(([key, value]) => key !== 'remark' && !value.trim())} />}
        </> : <Text style={[styles.meta, muted]}>当前状态不允许修改收件信息</Text>}
        {<TopicActionButton label={'关闭'} onPress={() => { setAddress({ ...emptyAddress }); setAddressView(null); setAddressOpen(false); setConsent(false) }} disabled={busy} />}
      </View> : null}
      {lottery.state === 'DRAWN' && lottery.winners?.length ? <View style={styles.group}>
        <Text style={[styles.heading, text]}>已公布中奖名单</Text>
        {lottery.winners.map((row, index) => {
          const profile = profileRouteForUid(row.uid)
          const winnerRow = <View style={styles.publicWinnerRow}>
            <RemoteImage uri={row.avatarUrl} label={row.nickname} style={styles.publicWinnerAvatar} />
            <View style={styles.group}>
              <Text style={[styles.body, text]}>{row.nickname} · E院ID {row.uid}</Text>
              <Text style={[styles.meta, muted]}>{row.prizeName} · {formatServerDate(row.wonAt)}</Text>
            </View>
          </View>
          return profile ? <Pressable key={`${row.uid}:${row.wonAt}:${index}`} accessibilityRole="button" accessibilityLabel={`查看中奖用户 ${row.nickname}`} onPress={() => router.push(profile)}>{winnerRow}</Pressable> : <View key={`${row.nickname}:${row.wonAt}:${index}`}>{winnerRow}</View>
        })}
        {lottery.winnerPage && lottery.winnerPage.totalPages > 1 ? <View style={styles.pagination}>
          <TopicActionButton label="上一页" disabled={winnerPage <= 1 || busy} onPress={() => setWinnerPage((page) => Math.max(1, page - 1))} />
          <Text style={[styles.meta, muted]}>{lottery.winnerPage.page} / {lottery.winnerPage.totalPages}</Text>
          <TopicActionButton label="下一页" disabled={winnerPage >= lottery.winnerPage.totalPages || busy} onPress={() => setWinnerPage((page) => Math.min(lottery.winnerPage!.totalPages, page + 1))} />
        </View> : null}
      </View> : null}
    </View> : null}
    {busy ? <ActivityIndicator color={theme.colors.accent} /> : null}
    {error ? <View><Text accessibilityRole="alert" style={[styles.body, { color: theme.colors.danger }]}>{error}</Text>{<TopicActionButton label={'重新加载互动内容'} onPress={() => void run(load)} disabled={busy} />}</View> : null}
  </View>
}
const styles = StyleSheet.create({
  root: { gap: 16 }, section: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, gap: 10 },
  group: { gap: 7 }, question: { gap: 8, marginBottom: 12 },
  heading: { fontSize: 15, fontWeight: '700', lineHeight: 23 }, body: { fontSize: 14, lineHeight: 22 }, meta: { fontSize: 12, lineHeight: 19 },
  button: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, padding: 11, alignItems: 'center', justifyContent: 'center' },
  option: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, padding: 11, justifyContent: 'center' },
  input: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, padding: 10, fontSize: 14 },
  result: { gap: 8, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  resultImage: { width: '100%', height: 240 }, prizeImage: { width: 100, height: 100 },
  publicWinnerRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }, publicWinnerAvatar: { width: 38, height: 38, borderRadius: 19 },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
})
