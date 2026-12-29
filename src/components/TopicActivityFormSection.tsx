import type * as ImagePicker from 'expo-image-picker'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { activitiesApi, type TopicActivityFormField, type TopicActivityFormSchemaResponse, type TopicActivityFormSubmission, type TopicActivityUploadedAsset } from '@/src/api/activities'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { prepareTopicActivityImage, selectTopicActivityImages } from '@/src/lib/topic-activity-image-upload'
import { useAppTheme } from '@/src/theme'

type AnswerValues = Record<string, string | string[]>
type ReplyDraft = { text: string; images: TopicActivityUploadedAsset[] }
const EMPTY_REPLY_DRAFT: ReplyDraft = { text: '', images: [] }

function statusText(status: string) {
  return status === 'APPROVED' ? '已通过' : status === 'REJECTED' ? '未通过' : '待审核'
}

function fileType(asset: ImagePicker.ImagePickerAsset) {
  if (asset.mimeType) return asset.mimeType
  const path = asset.uri.toLowerCase()
  if (path.endsWith('.heic') || path.endsWith('.heif')) return 'image/heic'
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.webp')) return 'image/webp'
  if (path.endsWith('.gif')) return 'image/gif'
  return 'image/jpeg'
}

function fileName(asset: ImagePicker.ImagePickerAsset) {
  if (asset.fileName) return asset.fileName
  const last = asset.uri.split('/').pop()?.split('?')[0]
  return last || `topic-image-${Date.now()}.jpg`
}

export function TopicActivityFormSection({ activityId, mode, allowImages, canManage, canSubmit = true, focusSubmissionId, onFocusSectionLayout }: {
  activityId: string
  mode: 'COMMENT' | 'FORM' | 'BOTH'
  allowImages: boolean
  canSubmit?: boolean
  canManage: boolean
  focusSubmissionId?: string
  onFocusSectionLayout?: (y: number) => void
}) {
  const theme = useAppTheme()
  const [schemaResponse, setSchemaResponse] = useState<TopicActivityFormSchemaResponse | null>(null)
  const [values, setValues] = useState<AnswerValues>({})
  const [imagesByField, setImagesByField] = useState<Record<string, TopicActivityUploadedAsset[]>>({})
  const [mySubmissions, setMySubmissions] = useState<TopicActivityFormSubmission[]>([])
  const [adminSubmissions, setAdminSubmissions] = useState<TopicActivityFormSubmission[]>([])
  const [adminFilter, setAdminFilter] = useState('PENDING')
  const [adminCounts, setAdminCounts] = useState<{ commentSubmissions: number; formSubmissions: number; pendingForms: number; approvedForms: number; rejectedForms: number; approvedUsers: number } | null>(null)
  const [adminPage, setAdminPage] = useState(1)
  const [adminHasMore, setAdminHasMore] = useState(false)
  const [expandedAdminId, setExpandedAdminId] = useState<string | null>(null)
  const [myPage, setMyPage] = useState(1)
  const [myHasMore, setMyHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [alreadyCountedId, setAlreadyCountedId] = useState<string | null>(null)
  const [focusSectionY, setFocusSectionY] = useState<number | null>(null)
  const didFocusRef = useRef(false)
  const [replyDrafts, setReplyDrafts] = useState<Record<string, ReplyDraft>>({})
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [form, mine] = await Promise.all([activitiesApi.form(activityId), activitiesApi.myFormSubmissions(activityId)])
      setSchemaResponse(form)
      let ownSubmissions = mine.submissions || []
      if (focusSubmissionId && !ownSubmissions.some((item) => item.id === focusSubmissionId)) {
        try {
          const target = await activitiesApi.formSubmission(focusSubmissionId)
          if (target.submission.activityId === activityId) ownSubmissions = [target.submission, ...ownSubmissions]
        } catch { /* A stale notification target must not hide the current form or submission history. */ }
      }
      if (focusSubmissionId) ownSubmissions = [...ownSubmissions].sort((a, b) => Number(b.id === focusSubmissionId) - Number(a.id === focusSubmissionId))
      setMySubmissions(ownSubmissions)
      setMyPage(mine.page || 1)
      setMyHasMore(mine.hasMore === true)
      if (canManage) {
        const admin = await activitiesApi.adminFormSubmissions(activityId, adminFilter, 1)
        setAdminSubmissions(admin.submissions || [])
        setAdminCounts(admin.counts)
        setAdminPage(admin.page || 1)
        setAdminHasMore(admin.hasMore === true)
      }
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '参与表单暂时无法加载'))
    } finally { setLoading(false) }
  }, [activityId, adminFilter, canManage, focusSubmissionId])

  useEffect(() => { void load() }, [load])
  useEffect(() => { didFocusRef.current = false }, [focusSubmissionId])
  useEffect(() => {
    if (!didFocusRef.current && focusSubmissionId && focusSectionY !== null && mySubmissions.some((item) => item.id === focusSubmissionId)) {
      didFocusRef.current = true
      onFocusSectionLayout?.(focusSectionY)
    }
  }, [focusSectionY, focusSubmissionId, mySubmissions, onFocusSectionLayout])

  function updateReplyDraft(submissionId: string, patch: Partial<ReplyDraft>) {
    setReplyDrafts((state) => ({ ...state, [submissionId]: { ...(state[submissionId] || EMPTY_REPLY_DRAFT), ...patch } }))
  }

  async function chooseImages(field: TopicActivityFormField | null, replySubmissionId?: string) {
    const generation = apiClient.getSessionGeneration()
    const isCurrent = () => generation === apiClient.getSessionGeneration()
    if (field && (!canSubmit || !allowImages || field.type !== 'IMAGE')) return
    if (!field && !replySubmissionId) return
    const current = field ? imagesByField[field.id] || [] : replyDrafts[replySubmissionId!]?.images || []
    const maxImages = field ? field.maxImages : 9
    const room = Math.max(0, maxImages - current.length)
    if (!room) return
    let result: Awaited<ReturnType<typeof selectTopicActivityImages>>
    try { result = await selectTopicActivityImages(room, field ? field.multiple : true) }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '无法选择照片')); return }

    if (!isCurrent() || result.canceled) return
    setBusy(true); setError('')
    const uploaded: TopicActivityUploadedAsset[] = []
    try {
      for (const asset of result.assets.slice(0, room)) {
        const prepared = await prepareTopicActivityImage(asset.uri, fileName(asset), fileType(asset))
        if (!isCurrent()) return
        const response = field
          ? await activitiesApi.uploadFormImage(activityId, prepared.uri, prepared.name, prepared.mimeType)
          : await activitiesApi.uploadReplyImage(activityId, prepared.uri, prepared.name, prepared.mimeType)
        if (!isCurrent()) return
        uploaded.push(response.asset)
      }
      if (field) {
        const next = [...current, ...uploaded]
        setImagesByField((state) => ({ ...state, [field.id]: next }))
        setValues((state) => ({ ...state, [field.id]: next.map((asset) => asset.assetId) }))
      } else updateReplyDraft(replySubmissionId!, { images: [...current, ...uploaded] })
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '图片上传失败，请重新选择')) }
    finally { setBusy(false) }
  }

  function renderField(field: TopicActivityFormField) {
    if (field.type === 'IMAGE' && !allowImages) return null
    const commonInput = { placeholder: field.placeholder || undefined, placeholderTextColor: theme.colors.textMuted, style: [styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }] }
    if (field.type === 'TEXT' || field.type === 'TEXTAREA') return <TextInput {...commonInput} value={typeof values[field.id] === 'string' ? values[field.id] as string : ''} onChangeText={(value) => setValues((state) => ({ ...state, [field.id]: value }))} multiline={field.type === 'TEXTAREA'} maxLength={field.type === 'TEXTAREA' ? 8000 : 500} textAlignVertical={field.type === 'TEXTAREA' ? 'top' : 'center'} />
    if (field.type === 'SINGLE_SELECT' || field.type === 'MULTI_SELECT') {
      const selected = Array.isArray(values[field.id]) ? values[field.id] as string[] : typeof values[field.id] === 'string' ? [values[field.id] as string] : []
      return <View style={styles.options}>{field.options.map((option) => { const active = selected.includes(option.value); return <Pressable key={option.value} onPress={() => setValues((state) => ({ ...state, [field.id]: field.type === 'SINGLE_SELECT' ? (active ? '' : option.value) : active ? selected.filter((item) => item !== option.value) : [...selected, option.value] }))} style={[styles.option, { borderColor: active ? theme.colors.accent : theme.colors.border, backgroundColor: active ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: active ? theme.colors.accent : theme.colors.text, fontSize: 13, fontWeight: '600' }}>{active ? '✓ ' : ''}{option.label}</Text></Pressable> })}</View>
    }
    const assets = imagesByField[field.id] || []
    return <View style={styles.imageField}><View style={styles.imageRow}>{assets.map((asset) => <View key={asset.assetId} style={styles.previewWrap}><Image source={{ uri: asset.thumbnailUrl }} style={styles.previewImage} /><Pressable onPress={() => { const next = assets.filter((item) => item.assetId !== asset.assetId); setImagesByField((state) => ({ ...state, [field.id]: next })); setValues((state) => ({ ...state, [field.id]: next.map((item) => item.assetId) })) }} style={styles.removeImage}><Text style={styles.removeText}>×</Text></Pressable></View>)}</View><Pressable disabled={busy || assets.length >= field.maxImages} onPress={() => void chooseImages(field)} style={[styles.outlineButton, { borderColor: theme.colors.border, opacity: busy || assets.length >= field.maxImages ? 0.45 : 1 }]}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>选择照片 · {assets.length}/{field.maxImages}</Text></Pressable></View>
  }

  async function submit() {
    if (!schemaResponse || busy || !canSubmit) return
    const missing = schemaResponse.schema.fields.find((field) => {
      if (!field.required) return false
      if (field.type === 'IMAGE') return !(imagesByField[field.id]?.length)
      const value = values[field.id]
      return Array.isArray(value) ? value.length === 0 : typeof value !== 'string' || !value.trim()
    })
    if (missing) { setError(`请完成必填项：${missing.label}`); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const answers: AnswerValues = { ...values }
      for (const field of schemaResponse.schema.fields) if (field.type === 'IMAGE') answers[field.id] = (imagesByField[field.id] || []).map((asset) => asset.assetId)
      await activitiesApi.submitForm(activityId, answers)
      setValues({}); setImagesByField({}); setNotice('提交成功，待管理员审核。')
      const response = await activitiesApi.myFormSubmissions(activityId)
      setMySubmissions(response.submissions || [])
      setMyPage(response.page || 1)
      setMyHasMore(response.hasMore === true)
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '提交失败，请稍后重试')) }
    finally { setBusy(false) }
  }

  async function loadMoreMine() {
    if (loadingMore || !myHasMore) return
    setLoadingMore(true)
    try {
      const response = await activitiesApi.myFormSubmissions(activityId, myPage + 1)
      setMySubmissions((items) => [...items, ...response.submissions.filter((row) => !items.some((item) => item.id === row.id))])
      setMyPage(response.page || myPage + 1)
      setMyHasMore(response.hasMore === true)
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '更多提交暂时无法加载')) }
    finally { setLoadingMore(false) }
  }

  async function loadMoreAdmin() {
    if (loadingMore || !adminHasMore) return
    setLoadingMore(true)
    try {
      const response = await activitiesApi.adminFormSubmissions(activityId, adminFilter, adminPage + 1)
      setAdminSubmissions((items) => [...items, ...response.submissions.filter((row) => !items.some((item) => item.id === row.id))])
      setAdminCounts(response.counts)
      setAdminPage(response.page || adminPage + 1)
      setAdminHasMore(response.hasMore === true)
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '更多审核提交暂时无法加载')) }
    finally { setLoadingMore(false) }
  }

  async function review(submissionId: string, status: 'APPROVED' | 'REJECTED') {
    setBusy(true); setError('')
    try { const result = await activitiesApi.reviewFormSubmission(submissionId, status, rejectReasons[submissionId] || ''); setAlreadyCountedId(result.alreadyCounted ? submissionId : null); await load() }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '审核失败，请稍后重试')) }
    finally { setBusy(false) }
  }

  async function reply(submissionId: string) {
    const draft = replyDrafts[submissionId] || EMPTY_REPLY_DRAFT
    if (!draft.text.trim() && !draft.images.length) return
    setBusy(true); setError('')
    try {
      await activitiesApi.replyToFormSubmission(submissionId, draft.text, draft.images.map((asset) => asset.assetId))
      setReplyDrafts((state) => { const next = { ...state }; delete next[submissionId]; return next })
      await load()
    }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '回复失败，请稍后重试')) }
    finally { setBusy(false) }
  }

  function renderSubmission(submission: TopicActivityFormSubmission, admin = false) {
    const replyDraft = replyDrafts[submission.id] || EMPTY_REPLY_DRAFT
    return <View key={submission.id} style={[styles.submission, { borderColor: submission.id === focusSubmissionId ? theme.colors.accent : theme.colors.border, backgroundColor: theme.colors.surface, borderWidth: submission.id === focusSubmissionId ? 1.5 : StyleSheet.hairlineWidth }]}>
      <View style={styles.submissionHead}><Text style={{ color: theme.colors.text, fontWeight: '700' }}>{admin ? submission.user?.nickname || '用户' : '我的提交'} · {statusText(submission.status)}</Text><Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{new Date(submission.submittedAt).toLocaleDateString()}</Text></View>
      {submission.answersSnapshot.map((answer) => <View key={answer.fieldId} style={styles.answer}><Text style={{ color: theme.colors.textMuted, fontSize: 12, fontWeight: '700' }}>{answer.label}</Text>{answer.type === 'IMAGE' && Array.isArray(answer.value) ? <View style={styles.imageRow}>{answer.value.map((item, index) => typeof item === 'string' ? null : <Image key={item.assetId} source={{ uri: item.thumbnailUrl }} style={styles.previewImage} />)}</View> : <Text style={{ color: theme.colors.text, fontSize: 13, lineHeight: 20 }}>{answer.displayValue || (Array.isArray(answer.value) ? answer.value.join('、') : answer.value)}</Text>}</View>)}
      {submission.rejectReason ? <Text style={{ color: theme.colors.danger, fontSize: 12 }}>审核说明：{submission.rejectReason}</Text> : null}
      {submission.replies.map((item) => <View key={item.id} style={[styles.reply, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>管理员回复 · {new Date(item.createdAt).toLocaleString()}</Text>{item.content ? <Text style={{ color: theme.colors.text, marginTop: 4, lineHeight: 20 }}>{item.content}</Text> : null}<View style={styles.imageRow}>{item.images.map((image) => <Image key={image.assetId} source={{ uri: image.thumbnailUrl }} style={styles.previewImage} />)}</View></View>)}
      {admin ? <>
        <View style={styles.actionRow}>
          {submission.status !== 'APPROVED' ? <Pressable disabled={busy} onPress={() => void review(submission.id, 'APPROVED')} style={[styles.actionButton, { backgroundColor: theme.colors.accent }]}><Text style={styles.actionButtonText}>{submission.status === 'PENDING' ? '通过' : '改为通过'}</Text></Pressable> : <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>已通过</Text>}
          {submission.status !== 'REJECTED' ? <Pressable disabled={busy} onPress={() => Alert.alert(submission.status === 'APPROVED' ? '撤销通过？' : '拒绝该提交？', '审核记录会保留；已发放的奖励不会自动追回。', [{ text: '取消', style: 'cancel' }, { text: submission.status === 'APPROVED' ? '改为未通过' : '拒绝', style: 'destructive', onPress: () => void review(submission.id, 'REJECTED') }])} style={[styles.actionButton, { backgroundColor: theme.colors.danger }]}><Text style={styles.actionButtonText}>{submission.status === 'PENDING' ? '拒绝' : '改为未通过'}</Text></Pressable> : <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>已拒绝</Text>}
        </View>
        <TextInput value={rejectReasons[submission.id] || ''} onChangeText={(value) => setRejectReasons((state) => ({ ...state, [submission.id]: value }))} placeholder="拒绝原因（可选）" placeholderTextColor={theme.colors.textMuted} maxLength={2000} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background, marginTop: 8 }]} />
        <TextInput value={expandedAdminId === submission.id ? replyDraft.text : ''} onFocus={() => setExpandedAdminId(submission.id)} onChangeText={(value) => updateReplyDraft(submission.id, { text: value })} placeholder="管理员回复（可选）" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background, marginTop: 8 }]} multiline />
        <View style={styles.replyActions}>
          <Pressable onPress={() => { setExpandedAdminId(submission.id); void chooseImages(null, submission.id) }} style={[styles.outlineButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>选择回复图片 ({replyDraft.images.length}/9)</Text></Pressable>
          <Pressable disabled={busy || expandedAdminId !== submission.id || (!replyDraft.text.trim() && !replyDraft.images.length)} onPress={() => void reply(submission.id)} style={[styles.actionButton, { backgroundColor: theme.colors.accent }]}><Text style={styles.actionButtonText}>发送回复</Text></Pressable>
        </View>
        <View style={styles.imageRow}>{replyDraft.images.map((image) => <View key={image.assetId} style={styles.previewWrap}><Image source={{ uri: image.thumbnailUrl }} style={styles.previewImage} /><Pressable onPress={() => updateReplyDraft(submission.id, { images: replyDraft.images.filter((item) => item.assetId !== image.assetId) })} style={styles.removeImage}><Text style={styles.removeText}>×</Text></Pressable></View>)}</View>
        {alreadyCountedId === submission.id ? <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>该用户已计入本活动，本次通过不会重复累计或重复奖励。</Text> : null}
      </> : null}
    </View>
  }

  if (mode === 'COMMENT') return null
  return <View onLayout={(event) => setFocusSectionY(event.nativeEvent.layout.y)} style={[styles.container, { borderColor: theme.colors.border, backgroundColor: theme.colors.background }]}>
    <Text style={[styles.title, { color: theme.colors.text }]}>参与表单</Text>
    {loading ? <View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>加载表单…</Text></View> : error && !schemaResponse ? <Text style={{ color: theme.colors.danger, fontSize: 13 }}>{error}</Text> : schemaResponse ? <>
      {schemaResponse.schema.fields.map((field) => <View key={field.id} style={styles.field}><Text style={{ color: theme.colors.text, fontWeight: '700', marginBottom: 7 }}>{field.label}{field.required ? ' *' : ''}</Text>{renderField(field)}</View>)}
      <Pressable disabled={busy || !canSubmit} onPress={() => void submit()} style={[styles.submitButton, { backgroundColor: theme.colors.accent, opacity: busy ? 0.6 : 1 }]}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.actionButtonText}>提交表单</Text>}</Pressable>
    </> : null}
    {notice ? <Text style={{ color: theme.colors.accent, fontSize: 13, fontWeight: '700', marginTop: 8 }}>{notice}</Text> : null}{error && schemaResponse ? <Text style={{ color: theme.colors.danger, fontSize: 12, marginTop: 8 }}>{error}</Text> : null}
    {mySubmissions.length ? <View style={styles.history}><Text style={[styles.subtitle, { color: theme.colors.text }]}>我的提交</Text>{mySubmissions.map((item) => renderSubmission(item))}{myHasMore ? <Pressable onPress={() => void loadMoreMine()} disabled={loadingMore} style={styles.outlineButton}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>{loadingMore ? '加载中…' : '加载更多提交'}</Text></Pressable> : null}</View> : null}
    {canManage ? <View style={styles.history}><Text style={[styles.subtitle, { color: theme.colors.text }]}>管理员审核</Text>{adminCounts ? <Text style={{ color: theme.colors.textMuted, fontSize: 11, marginBottom: 8 }}>评论 {adminCounts.commentSubmissions} · 表单 {adminCounts.formSubmissions}（待 {adminCounts.pendingForms} / 通过 {adminCounts.approvedForms} / 拒绝 {adminCounts.rejectedForms}）· 通过用户 {adminCounts.approvedUsers}</Text> : null}<View style={styles.filterRow}>{[['PENDING','待审核'],['APPROVED','已通过'],['REJECTED','已拒绝'],['','全部']].map(([value,label]) => <Pressable key={value} onPress={() => { setAdminFilter(value); setAdminPage(1) }} style={[styles.filter, { borderColor: adminFilter === value ? theme.colors.accent : theme.colors.border, backgroundColor: adminFilter === value ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: adminFilter === value ? theme.colors.accent : theme.colors.textMuted, fontSize: 11 }}>{label}</Text></Pressable>)}</View>{adminSubmissions.map((item) => renderSubmission(item, true))}{adminHasMore ? <Pressable onPress={() => void loadMoreAdmin()} disabled={loadingMore} style={styles.outlineButton}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>{loadingMore ? '加载中…' : '加载更多审核'}</Text></Pressable> : null}</View> : null}
  </View>
}

const styles = StyleSheet.create({
  container: { marginTop: 20, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
  title: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  subtitle: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  field: { marginTop: 14 },
  input: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 9, fontSize: 14 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  imageField: { gap: 8 },
  imageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  previewWrap: { position: 'relative' },
  previewImage: { width: 72, height: 72, borderRadius: 8, backgroundColor: '#9993' },
  removeImage: { position: 'absolute', right: -5, top: -5, width: 22, height: 22, borderRadius: 11, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' },
  removeText: { color: '#fff', fontSize: 16, lineHeight: 18 },
  outlineButton: { minHeight: 38, paddingHorizontal: 11, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  submitButton: { minHeight: 45, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  actionButton: { minHeight: 37, paddingHorizontal: 13, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  actionButtonText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  loading: { paddingVertical: 14, flexDirection: 'row', gap: 8, alignItems: 'center' },
  history: { marginTop: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#8885', paddingTop: 14 },
  submission: { marginTop: 9, padding: 11, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, gap: 6 },
  submissionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  answer: { marginTop: 4, gap: 4 },
  reply: { marginTop: 7, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  replyActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 7 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filter: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 6 },
})
