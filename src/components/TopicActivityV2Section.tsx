import { TopicActionButton } from '@/src/components/TopicActivityControls'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { topicActivityV2Api as api } from '@/src/api/topic-activity-v2'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import type { TopicActivityUploadedAsset } from '@/src/api/activities'
import { prepareTopicActivityImage, selectTopicActivityImages } from '@/src/lib/topic-activity-image-upload'
import { entryAction, entryProgress, topicActionMessage, topicErrorMessage, topicReviewLabel, topicRewardLabel, validateTaskProof } from '@/src/lib/topic-activity-v2'
import { formatServerDate } from '@/src/lib/date'
import { useAppTheme } from '@/src/theme'
import type { TopicEntry, TopicTask, TopicV2View } from '@/src/types/topic-activity-v2'
import { TopicActivityInteractive } from '@/src/components/TopicActivityInteractive'

export function TopicActivityV2Section({ initialView, authenticated }: { initialView: TopicV2View; authenticated: boolean }) {
  const theme = useAppTheme()
  const router = useRouter()
  const [view, setView] = useState(initialView)
  const [tasks, setTasks] = useState<TopicTask[]>(initialView.myProgress?.submissions || [])
  const [selected, setSelected] = useState<string | null>(null)
  const [assets, setAssets] = useState<TopicActivityUploadedAsset[]>([])
  const [remark, setRemark] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const lock = useRef(false)
  const activityId = initialView.activity.id
  const refresh = useCallback(async () => {
    setError('')
    const next = await api.view(activityId)
    setView(next)
    if (authenticated) {
      const history = await api.tasks(activityId)
      setTasks(history.submissions)
    }
  }, [activityId, authenticated])
  useEffect(() => { void refresh().catch((cause) => setError(topicErrorMessage(cause))) }, [refresh])
  const program = view.program
  if (!program?.enabled) return null

  const text = { color: theme.colors.text }
  const muted = { color: theme.colors.textMuted }
  const line = { borderColor: theme.colors.border }
  const entry = view.entries.find((row) => row.id === selected)
  const progress = entry ? entryProgress(view, entry.id) : null
  const action = entry ? entryAction(view, entry) : undefined
  const login = () => router.push('/(auth)/login')

  async function upload(chosen: TopicEntry) {
    const generation = apiClient.getSessionGeneration()
    const isCurrent = () => generation === apiClient.getSessionGeneration()
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      const picked = await selectTopicActivityImages(Math.max(1, chosen.maxImages - assets.length))
      if (!isCurrent() || picked.canceled) return
      const incoming = picked.assets.slice(0, chosen.maxImages - assets.length)
      for (let index = 0; index < incoming.length; index++) {
        const image = incoming[index]
        setUploadProgress(`正在上传 ${index + 1}/${incoming.length}`)
        const prepared = await prepareTopicActivityImage(image.uri, image.fileName || '', image.mimeType || '')
        if (!isCurrent()) return
        const result = await api.uploadProof(activityId, chosen.id, prepared.uri, prepared.name, prepared.mimeType)
        if (!isCurrent()) return
        // Keep successful uploads if a later image fails; retry does not re-upload them.
        setAssets((current) => [...current, result.asset])
      }
    } catch (cause) { setError(getUserFacingErrorMessage(cause, topicErrorMessage(cause, '图片上传失败，请重试'))) }
    finally { lock.current = false; setBusy(false); setUploadProgress('') }
  }

  async function submit(chosen: TopicEntry) {
    if (lock.current) return
    const validation = validateTaskProof(chosen, assets.map((asset) => asset.assetId), remark)
    if (validation) { setError(validation); return }
    lock.current = true; setBusy(true); setError(''); setNotice('')
    try {
      // Re-read before submission. The service rechecks every rule inside its transaction.
      const fresh = await api.view(activityId)
      setView(fresh)
      if (!entryAction(fresh, chosen).canSubmit) { setError(topicActionMessage(entryAction(fresh, chosen))); return }
      await api.submit(activityId, chosen.id, assets.map((asset) => asset.assetId), remark.trim())
      setAssets([]); setRemark(''); setSelected(null); setNotice('提交成功，等待审核')
      await refresh()
    } catch (cause) {
      setError(topicErrorMessage(cause, '提交失败，请稍后重试'))
      // A timeout may have committed. Read progress before offering another attempt.
      await refresh().catch(() => undefined)
    } finally { lock.current = false; setBusy(false) }
  }

  async function claim() {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      const result = await api.claimFixed(activityId)
      setNotice(result.pendingReview ? '申请已提交，等待审核' : '奖励状态已更新')
      await refresh()
    } catch (cause) { setError(topicErrorMessage(cause, '奖励申请暂时不可用')) }
    finally { lock.current = false; setBusy(false) }
  }

  return <View style={[styles.section, line]}>
    <View style={styles.row}><Text style={[styles.heading, text]}>参与活动</Text>{<TopicActionButton label={'刷新进度'} onPress={() => { if (!lock.current) void refresh().catch((cause) => setError(topicErrorMessage(cause))) }} disabled={busy} />}</View>
    {program.showRules && program.materials ? <Text style={[styles.body, text]}>{program.materials}</Text> : null}
    {!authenticated ? <TopicActionButton label={'登录后参与'} onPress={login} disabled={false} /> : null}
    {!view.availability ? <Text style={[styles.body, muted]}>活动服务待更新，仍可查看活动内容。</Text> : null}
    {view.myProgress ? <View style={[styles.summary, line]}>
      <Text style={[styles.body, text]}>已提交 {view.myProgress.submittedCount} 次 · 已通过 {view.myProgress.approvedCount} 次</Text>
      {program.showRewards ? <Text style={[styles.body, muted]}>已发放 {view.myProgress.totalGrantedPoints} 挂号费 · {view.myProgress.medal ? '已获得活动勋章' : '尚未获得活动勋章'}</Text> : null}
      <Text style={[styles.body, muted]}>{view.myProgress.remainingPlatformCount === null ? '平台数量不设上限' : `剩余可领奖平台数量：${view.myProgress.remainingPlatformCount}`}</Text>
    </View> : null}
    {program.showRewards && program.fixedReward.enabled ? <View style={styles.group}>
      <Text style={[styles.subheading, text]}>固定奖励 · {program.fixedReward.points} 挂号费</Text>
      <Text style={[styles.body, muted]}>{program.fixedReward.description}</Text>
      {view.myProgress?.grants.filter((grant) => grant.origin === 'FIXED').map((grant) => <Text key={grant.id} style={[styles.body, text]}>{topicRewardLabel(grant.status)}</Text>)}
      {authenticated ? <TopicActionButton label={'领取 / 申请固定奖励'} onPress={() => void claim()} disabled={busy || !view.availability?.fixedReward.canSubmit} /> : null}
      {authenticated && !view.availability?.fixedReward.canSubmit ? <Text style={[styles.meta, muted]}>{topicActionMessage(view.availability?.fixedReward)}</Text> : null}
    </View> : null}
    {program.showRewards && program.medal.enabled ? <View style={styles.group}><Text style={[styles.subheading, text]}>活动勋章</Text><Text style={[styles.body, muted]}>{program.medal.description}</Text></View> : null}
    {program.platformRewards.enabled ? <View style={styles.group}>
      <Text style={[styles.subheading, text]}>平台任务</Text>
      <Text style={[styles.meta, muted]}>{program.platformRewards.allowStacking ? '可按配置参与多个平台' : '仅一个平台可获得奖励'}{program.platformRewards.maxEntries !== null ? ` · 最多 ${program.platformRewards.maxEntries} 个奖励入口` : ''}</Text>
      {view.entries.filter((row) => row.enabled).map((row) => {
        const state = entryProgress(view, row.id)
        return <Pressable accessibilityRole="button" accessibilityState={{ expanded: selected === row.id }} key={row.id} disabled={busy} onPress={() => { setSelected(selected === row.id ? null : row.id); setAssets([]); setRemark(''); setError('') }} style={[styles.entry, line]}>
          <Text style={[styles.subheading, text]}>{row.platformName} · {row.title}</Text>
          <Text style={[styles.body, muted]}>{topicReviewLabel(state.status)}{state.status === 'GRANTED' && program.showRewards ? ` · 已发放 ${state.points} 挂号费` : ''}</Text>
        </Pressable>
      })}
      {entry ? <View style={[styles.editor, line]}>
        <Text style={[styles.subheading, text]}>{entry.title}</Text>
        <Text style={[styles.body, text]}>{entry.instructions}</Text>
        {entry.materialRequirement ? <Text style={[styles.body, muted]}>素材要求：{entry.materialRequirement}</Text> : null}
        <Text style={[styles.meta, muted]}>截图 {entry.minImages}—{entry.maxImages} 张{program.showRewards ? ` · ${entry.points} 挂号费` : ''}</Text>
        {entry.startsAt ? <Text style={[styles.meta, muted]}>开始 {formatServerDate(entry.startsAt)}</Text> : null}
        {entry.endsAt ? <Text style={[styles.meta, muted]}>截止 {formatServerDate(entry.endsAt)}</Text> : null}
        {progress?.submission?.rejectReason ? <Text style={[styles.body, { color: theme.colors.danger }]}>驳回原因：{progress.submission.rejectReason}</Text> : null}
        {!authenticated ? <TopicActionButton label={'登录后参与'} onPress={login} disabled={false} /> : action?.canSubmit ? <>
          <TextInput accessibilityLabel="任务备注" value={remark} editable={!busy} onChangeText={setRemark} multiline maxLength={2000} placeholder="备注（可选）" placeholderTextColor={theme.colors.textMuted} style={[styles.input, text, line]} />
          <View style={styles.images}>{assets.map((asset) => <View key={asset.assetId}><Image accessibilityLabel="待提交截图" source={{ uri: asset.thumbnailUrl }} style={styles.image} />{<TopicActionButton label={'移除'} onPress={() => setAssets((items) => items.filter((item) => item.assetId !== asset.assetId))} disabled={busy} />}</View>)}</View>
          {entry.maxImages > 0 ? <TopicActionButton label={`选择截图 · ${assets.length}/${entry.maxImages}`} onPress={() => void upload(entry)} disabled={busy || assets.length >= entry.maxImages} /> : null}
          {uploadProgress ? <Text accessibilityLiveRegion="polite" style={[styles.meta, muted]}>{uploadProgress}</Text> : null}
          {<TopicActionButton label={progress?.status === 'REJECTED' ? '重新提交审核' : '提交审核'} onPress={() => Alert.alert('确认提交？', '提交后将生成参与记录，并按活动要求审核。', [{ text: '取消', style: 'cancel' }, { text: '确认提交', onPress: () => void submit(entry) }])} disabled={busy || assets.length < entry.minImages} />}
        </> : <Text style={[styles.body, muted]}>{topicActionMessage(action)}</Text>}
      </View> : null}
    </View> : null}
    <TopicActivityInteractive view={view} authenticated={authenticated} onChanged={refresh} />
    {authenticated ? <View style={styles.group}><Text style={[styles.subheading, text]}>我的任务提交</Text>
      {tasks.length ? tasks.map((task) => {
        const config = view.entries.find((row) => row.id === task.rewardEntryId)
        const snapshot = task.rewardSnapshot?.entry || task.rewardSnapshot
        return <View key={task.id} style={[styles.history, line]}>
          <Text style={[styles.body, text]}>{config?.platformName || snapshot?.platformName || '历史平台'} · {config?.title || snapshot?.title || '历史任务'}</Text>
          <Text style={[styles.meta, muted]}>{formatServerDate(task.submittedAt)} · {topicReviewLabel(task.status)}</Text>
          {task.rejectReason ? <Text style={[styles.body, { color: theme.colors.danger }]}>驳回原因：{task.rejectReason}</Text> : null}
          <View style={styles.images}>{task.assets?.map((asset) => <Image accessibilityLabel="已提交证明图片" key={asset.assetId} source={{ uri: asset.thumbnailUrl }} style={styles.image} />)}</View>
          {task.rewardEntryId && view.myProgress?.grants.filter((grant) => grant.rewardEntryId === task.rewardEntryId).map((grant) => <Text style={[styles.meta, muted]} key={grant.id}>奖励：{topicRewardLabel(grant.status)}</Text>)}
          {config && task.status === 'REJECTED' && entryAction(view, config).canSubmit ? <TopicActionButton label={'重新提交'} onPress={() => { setSelected(config.id); setAssets([]); setRemark('') }} disabled={busy} /> : null}
        </View>
      }) : <Text style={[styles.body, muted]}>暂无任务提交</Text>}
    </View> : null}
    {busy ? <ActivityIndicator color={theme.colors.accent} /> : null}
    {error ? <Text accessibilityRole="alert" style={[styles.body, { color: theme.colors.danger }]}>{error}</Text> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={[styles.body, text]}>{notice}</Text> : null}
  </View>
}
const styles = StyleSheet.create({
  section: { marginTop: 20, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { fontSize: 18, fontWeight: '700' }, subheading: { fontSize: 15, fontWeight: '600', lineHeight: 22 },
  body: { fontSize: 14, lineHeight: 22 }, meta: { fontSize: 12, lineHeight: 19 },
  summary: { gap: 5, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  group: { gap: 8, marginTop: 8 }, entry: { minHeight: 56, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  button: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  editor: { padding: 12, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
  input: { minHeight: 70, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, fontSize: 14, textAlignVertical: 'top' },
  images: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, image: { width: 92, height: 92, borderRadius: 4 },
  history: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12, gap: 6 },
})
