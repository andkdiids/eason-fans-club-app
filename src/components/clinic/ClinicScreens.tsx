import { randomUUID } from 'expo-crypto'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { clinicRequest, type ClinicRecordDetail, type Consultation, type Identity, type RecordItem } from '@/src/api/clinic'
import { ApiError, getUserFacingErrorMessage, type ApiRequestOptions } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { AppHeader } from '@/src/components/AppHeader'
import { Screen } from '@/src/components/Screen'
import { Avatar } from '@/src/components/Avatar'
import { shareGlobalTarget } from '@/src/lib/global-share-native'
import { profileRouteForUid } from '@/src/lib/user-identity'
import { useAppTheme } from '@/src/theme'

const categories = [
  ['WORK_INJURY', '工伤门诊'], ['HEARTBREAK', '心碎门诊'], ['LIFE_IS_NOT_WORTH_IT', '人间不值得'],
  ['EASON_AFTEREFFECT', 'Eason 后遗症'], ['JUSTICE', '天公地道'], ['LOW_PRESSURE', '今日低气压'],
  ['GOOD_TODAY', '今日好返啲'], ['ASK_DOCTORS', '各位医师点睇'], ['TREE_HOLE', '树洞'],
]
const needs = [
  ['JUST_LISTEN', '听我讲就好'], ['WAKE_ME_UP', '请各位医师骂醒我'], ['GIVE_ADVICE', '帮我出出主意'],
  ['FIND_SOMEONE_SAME', '有没有人跟我一样'], ['ROAST_WITH_ME', '帮我一起吐槽'], ['CASUAL_CHAT', '随便聊聊'],
]
const reasons = ['人身攻击', '泄露隐私', '广告 / 引流', '色情低俗', '违法违规', '恶意刷屏', '其他']
const recordPath = (id: string) => '/' + encodeURIComponent(id)
const consultationPath = (id: string) => '/consultations/' + encodeURIComponent(id)

function Action({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={event => { event.stopPropagation(); onPress() }} style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 4 }}>
    <Text style={{ color: disabled ? colors.textMuted : colors.accent }}>{label}</Text>
  </Pressable>
}

function Copy({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme()
  return <Text selectable style={{ color: colors.text, lineHeight: 22 }}>{children}</Text>
}

function Panel({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme()
  return <View style={{ borderWidth: 1, borderColor: colors.textMuted + '55', borderRadius: 12, padding: 12, gap: 6 }}>{children}</View>
}

function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>{children}</View>
}

function Author({ author }: { author: Identity | null }) {
  const router = useRouter()
  const route = author?.type === 'public' ? profileRouteForUid(author.uid) : null
  return author?.type === 'public' && route
    ? <Row><Avatar uid={author.uid} label={author.displayName} uri={author.avatarUrl} size={28} /><Action label={author.displayName + (author.equippedBadge ? ' · ' + author.equippedBadge.name : '')} onPress={() => router.push(route)} /></Row>
    : <Copy>{author?.displayName}</Copy>
}

function useClinicLoad<T>(path: string) {
  const { sessionGeneration } = useAuth()
  const requestKey = sessionGeneration + ':' + path
  const [snapshot, setSnapshot] = useState<{ key: string; data: T }>()
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const generation = useRef({ request: 0 }).current
  const reload = useCallback(async () => {
    const current = ++generation.request
    setBusy(true)
    setError('')
    try {
      const result = await clinicRequest<T>(path)
      if (generation.request === current) setSnapshot({ key: requestKey, data: result })
    } catch (cause) {
      if (generation.request === current) {
        if (cause instanceof ApiError && [401, 403, 404].includes(cause.status)) setSnapshot(undefined)
        setError(getUserFacingErrorMessage(cause, '门诊暂时无法加载'))
      }
    } finally {
      if (generation.request === current) setBusy(false)
    }
  }, [path, generation, requestKey])
  useFocusEffect(useCallback(() => {
    void reload()
    return () => { generation.request++ }
  }, [reload, generation]))
  return { data: snapshot?.key === requestKey ? snapshot.data : undefined, busy, error, reload }
}

function useMutation(reload: () => Promise<void>) {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const submission = useRef<{ payload: string; key: string }>(null)
  async function send<T = unknown>(path: string, options: ApiRequestOptions, onSuccess?: (result: T) => void) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      const createsContent = options.method === 'POST' && (path === '' || path === '/reports' || path.endsWith('/consultations'))
      if (createsContent) {
        const payload = JSON.stringify([path, options.body])
        if (submission.current?.payload !== payload) submission.current = { payload, key: randomUUID() }
        options = { ...options, headers: { ...options.headers, 'Idempotency-Key': submission.current.key } }
      }
      const result = await clinicRequest<T>(path, options)
      if (createsContent) submission.current = null
      onSuccess?.(result)
      await reload()
    } catch (cause) {
      Alert.alert('操作未完成', getUserFacingErrorMessage(cause, '请检查连接后重试'))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { busy, send }
}

function Page({ title, busy, error, reload, children, scroll, contentView }: {
  title: string; busy: boolean; error: string; reload: () => Promise<void>; children: ReactNode
  scroll?: RefObject<ScrollView | null>; contentView?: RefObject<View | null>
}) {
  const router = useRouter()
  return <Screen>
    <AppHeader title={title} compact leading={<Action label="返回" onPress={() => {
      if (router.canGoBack()) router.back()
      else router.replace('/(tabs)/home')
    }} />} />
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" style={{ flex: 1 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={() => void reload()} />}>
      <View ref={contentView} collapsable={false} style={{ padding: 12, gap: 8 }}>
        {busy ? <ActivityIndicator /> : null}
        {error ? <Panel><Copy>{error}</Copy><Action label="重试" onPress={() => void reload()} /></Panel> : null}
        {children}
      </View>
    </ScrollView>
  </Screen>
}

function Choices({ options, value, select }: { options: string[][]; value: string; select: (value: string) => void }) {
  return <Row>{options.map(([key, label]) => <Action key={key} label={value === key ? '✓ ' + label : label} onPress={() => select(key)} />)}</Row>
}

function CompactChoices({ options, value, select }: { options: string[][]; value: string; select: (value: string) => void }) {
  const { colors } = useAppTheme()
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 5, alignItems: 'center' }}>
    {options.map(([key, label]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: value === key }} onPress={() => select(key)}
      style={{ minHeight: 34, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 6, backgroundColor: value === key ? colors.accentSoft : colors.surface }}>
      <Text numberOfLines={1} style={{ color: value === key ? colors.accent : colors.textMuted, fontSize: 12, fontWeight: value === key ? '600' : '400' }}>{label}</Text>
    </Pressable>)}
  </ScrollView>
}

function Draft({ value, change, max, placeholder }: { value: string; change: (value: string) => void; max?: number; placeholder: string }) {
  const { colors } = useAppTheme()
  return <TextInput accessibilityLabel={placeholder} placeholder={placeholder} placeholderTextColor={colors.textMuted}
    value={value} onChangeText={change} maxLength={max} multiline
    style={{ color: colors.text, borderWidth: 1, borderColor: colors.textMuted, borderRadius: 8, padding: 10, minHeight: 76, textAlignVertical: 'top' }} />
}

function RecordCard({ record, aspirin }: { record: RecordItem; aspirin?: { busy: boolean; toggle: () => void } }) {
  const router = useRouter()
  const { colors } = useAppTheme()
  const openRecord = () => router.push({ pathname: '/clinic/[recordId]', params: { recordId: record.id } })
  return <Pressable accessible={false} testID={'clinic-record-card:' + record.id} onPress={openRecord}
    style={({ pressed }) => ({ borderWidth: 1, borderColor: colors.border, backgroundColor: pressed ? colors.surfaceMuted : colors.surface, borderRadius: 9, padding: 10, gap: 5 })}>
    <Author author={record.author} />
    <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>{record.categoryLabel} · {record.needLabel}</Text>
    <Text numberOfLines={3} style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>{record.content}</Text>
    {record.bestMouthpiece ? <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 12, lineHeight: 18 }}>今日喉舌 · {record.bestMouthpiece.content}</Text> : null}
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopColor: colors.border, borderTopWidth: 0.5 }}>
      {aspirin ? <Action label={'阿士匹灵 ' + record.aspirinCount + (record.viewerHasAspirin ? ' ✓' : '')}
        disabled={aspirin.busy} onPress={aspirin.toggle} /> : <View />}
      <Action label={'查看病历 · 会诊 ' + record.consultationCount} onPress={openRecord} />
    </View>
  </Pressable>
}

type RecordPage = { items: RecordItem[]; totalPages: number }
export function ClinicHome() {
  const router = useRouter()
  const [page, setPage] = useState(1)
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('latest')
  const state = useClinicLoad<RecordPage>('?page=' + page + '&category=' + category + '&sort=' + sort)
  const mutation = useMutation(state.reload)
  return <Page title="阿士匹灵门诊部" {...state}>
    <Row>
      <Action label="挂号" onPress={() => router.push('/clinic/new')} />
      <Action label="勋章馆" onPress={() => router.push('/badges')} />
      <Action label="我的门诊" onPress={() => router.push('/clinic/me')} />
      <Action label="门诊日报" onPress={() => router.push('/clinic/daily-report')} />
    </Row>
    <CompactChoices options={ [['', '全部'], ...categories] } value={category} select={value => { setCategory(value); setPage(1) }} />
    <CompactChoices options={ [['latest', '最新'], ['consultations', '最多会诊'], ['aspirin', '最多阿士匹灵']] }
      value={sort} select={value => { setSort(value); setPage(1) }} />
        {state.data?.items.map(record => <RecordCard key={record.id} record={record} aspirin={{
      busy: mutation.busy,
      toggle: () => void mutation.send(recordPath(record.id) + '/aspirin', { method: record.viewerHasAspirin ? 'DELETE' : 'POST' }),
    }} />)}
    {state.data?.items.length === 0 ? <Copy>暂无病历</Copy> : null}
    {state.data ? <Row>
      <Action label="上一页" disabled={page <= 1} onPress={() => setPage(page - 1)} />
      <Copy>{page} / {state.data.totalPages}</Copy>
      <Action label="下一页" disabled={page >= state.data.totalPages} onPress={() => setPage(page + 1)} />
    </Row> : null}
  </Page>
}

export function ClinicNew() {
  const router = useRouter()
  const [category, setCategory] = useState('')
  const [needType, setNeed] = useState('')
  const [content, setContent] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const mutation = useMutation(async () => {})
  return <Page title="挂号" busy={false} error="" reload={async () => {}}>
    <Copy>今日症状</Copy>
    <Choices options={categories} value={category} select={setCategory} />
    <Copy>患者诉求</Copy>
    <Choices options={needs} value={needType} select={setNeed} />
    <Draft value={content} change={setContent} max={2000} placeholder="病历内容" />
    <Action label={anonymous ? '匿名挂号' : '公开挂号'} onPress={() => setAnonymous(!anonymous)} />
    <Action label="提交病历" disabled={mutation.busy || !category || !needType || !content.trim()}
      onPress={() => void mutation.send<{ id: string }>('', {
        method: 'POST', body: { category, needType, content, identityMode: anonymous ? 'ANONYMOUS' : 'PUBLIC' },
      }, ({ id }) => router.replace({ pathname: '/clinic/[recordId]', params: { recordId: id } }))} />
  </Page>
}

export function ClinicDetail() {
  const { recordId, focus } = useLocalSearchParams<{ recordId: string; focus?: string }>()
  const scroll = useRef<ScrollView>(null)
  const contentView = useRef<View>(null)
  const focusView = useRef<View>(null)
  const scrolledFocus = useRef<string>(null)
  function scrollToFocus() {
    if (!focus || scrolledFocus.current === focus || !contentView.current) return
    focusView.current?.measureLayout(contentView.current, (_x, y) => {
      scroll.current?.scrollTo({ y, animated: false })
      scrolledFocus.current = focus
    })
  }
  const path = recordPath(recordId)
  const state = useClinicLoad<{ record: ClinicRecordDetail }>(path)
  const mutation = useMutation(state.reload)
  const [content, setContent] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [parent, setParent] = useState<Consultation>()
  const [report, setReport] = useState<{ recordId: string } | { consultationId: string }>()
  const [reason, setReason] = useState('')
  const [detail, setDetail] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<{ path: string; moderate: boolean }>()
  const [editTarget, setEditTarget] = useState<string>()
  const [editContent, setEditContent] = useState('')
  const [deleteReason, setDeleteReason] = useState('')
  const router = useRouter()
  const result = state.data?.record
  const unavailable = result && 'unavailable' in result ? result : null
  const record = result && !('unavailable' in result) ? result : undefined
  const startEdit = (target: string) => { setEditTarget(target); setEditContent('') }
  const toggle = (target: string, selected: boolean) => void mutation.send(target, { method: selected ? 'DELETE' : 'POST' })
  const startReport = (target: NonNullable<typeof report>) => { setReason(''); setDetail(''); setReport(target) }
  const startDelete = (target: string, moderate: boolean) => { setDeleteReason(''); setDeleteTarget({ path: target, moderate }) }

  const renderConsultation = (item: Consultation) => {
    const target = consultationPath(item.id)
    return <View key={item.id} ref={item.id === focus ? focusView : undefined} collapsable={false} onLayout={item.id === focus ? scrollToFocus : undefined} style={{ gap: 8 }}>
      <Panel>
        {item.id === focus ? <Copy>通知中的会诊</Copy> : null}
        <Author author={item.author} />
        {item.replyToName ? <Copy>回复 {item.replyToName}</Copy> : null}
        <Copy>{item.content}</Copy>
        {!item.isDeleted ? <Row>
          <Action label={'阿士匹灵 ' + item.aspirinCount + (item.viewerHasAspirin ? ' ✓' : '')} disabled={mutation.busy}
            onPress={() => toggle(target + '/aspirin', item.viewerHasAspirin)} />
          <Action label={'喉舌 ' + item.mouthpieceCount + (item.viewerHasMouthpiece ? ' ✓' : '')} disabled={mutation.busy}
            onPress={() => toggle(target + '/mouthpiece', item.viewerHasMouthpiece)} />
          <Action label="回复" onPress={() => setParent(item)} />
          <Action label="举报" onPress={() => startReport({ consultationId: item.id })} />
          {item.canEdit ? <Action label="编辑" onPress={() => startEdit(target)} /> : null}
          {item.canDelete ? <Action label="删除" onPress={() => startDelete(target, item.canModerateDelete)} /> : null}
        </Row> : null}
      </Panel>
      {item.replies.map(renderConsultation)}
    </View>
  }

  return <Page title="病历详情" {...state} scroll={scroll} contentView={contentView}>
    {unavailable ? <Panel><Copy>{unavailable.status === 'DELETED' ? '这份病历已经被删除。' : '这份病历暂时无法公开。'}</Copy></Panel> : null}
    {record ? <>
      <Panel>
        <Author author={record.author} />
        <Copy>{record.categoryLabel} · {record.needLabel}</Copy>
        <Copy>{record.content}</Copy>
        <Row>
          <Action label={'阿士匹灵 ' + record.aspirinCount + (record.viewerHasAspirin ? ' ✓' : '')} disabled={mutation.busy}
            onPress={() => toggle(path + '/aspirin', record.viewerHasAspirin)} />
          <Action label="分享病历" onPress={() => void shareGlobalTarget({ kind: 'clinic', recordId, title: record.categoryLabel + ' · ' + record.needLabel, summary: record.content }).catch(() => Alert.alert('分享失败'))} />
          <Action label="举报" onPress={() => startReport({ recordId })} />
          {record.canEdit ? <Action label="编辑" onPress={() => startEdit(path)} /> : null}
          {record.canDelete ? <Action label="删除" onPress={() => startDelete(path, record.canModerateDelete)} /> : null}
        </Row>
      </Panel>
      {editTarget ? <Panel>
        <Draft value={editContent} change={setEditContent} max={editTarget === path ? 2000 : undefined} placeholder="填写完整的新正文" />
        <Row>
          <Action label="取消" onPress={() => setEditTarget(undefined)} />
          <Action label="保存修改" disabled={mutation.busy || !editContent.trim()}
            onPress={() => void mutation.send(editTarget, { method: 'PATCH', body: { content: editContent } }, () => setEditTarget(undefined))} />
        </Row>
      </Panel> : null}
      {deleteTarget ? <Panel>
        <Copy>确认删除这条内容？</Copy>
        {deleteTarget.moderate ? <Draft value={deleteReason} change={setDeleteReason} max={200} placeholder="删除原因" /> : null}
        <Row>
          <Action label="取消" onPress={() => setDeleteTarget(undefined)} />
          <Action label="确认删除" disabled={mutation.busy || (deleteTarget.moderate && !deleteReason.trim())}
            onPress={() => void mutation.send(deleteTarget.path, { method: 'DELETE', body: { reason: deleteReason } }, () => { setDeleteTarget(undefined); if (deleteTarget.path === path) { if (router.canGoBack()) router.back(); else router.replace('/clinic') } })} />
        </Row>
      </Panel> : null}
      {report ? <Panel>
        <Copy>举报原因</Copy>
        <Choices options={reasons.map(label => [label, label])} value={reason} select={setReason} />
        <Draft value={detail} change={setDetail} max={500} placeholder="补充说明" />
        <Row>
          <Action label="取消" onPress={() => setReport(undefined)} />
          <Action label="提交举报" disabled={!reason || mutation.busy}
            onPress={() => void mutation.send('/reports', { method: 'POST', body: { ...report, reason, detail } }, () => setReport(undefined))} />
        </Row>
      </Panel> : null}
      <Panel>
        {parent ? <Action label={'回复 ' + (parent.author?.displayName ?? '会诊') + ' · 取消'} onPress={() => setParent(undefined)} /> : null}
        {record.category === 'ASK_DOCTORS' ? <Copy>填写至少 21 个有效字符，才可计入阿士匹灵勋章进度。</Copy> : null}
        <Draft value={content} change={setContent} placeholder={parent ? '回复内容' : '会诊内容'} />
        {record.canEdit ? <Copy>使用原挂号身份会诊</Copy> : <Action label={anonymous ? '匿名会诊' : '公开会诊'} onPress={() => setAnonymous(!anonymous)} />}
        <Action label={parent ? '提交回复' : '提交会诊'} disabled={mutation.busy || !content.trim()}
          onPress={() => void mutation.send(path + '/consultations', {
            method: 'POST', body: { content, identityMode: anonymous ? 'ANONYMOUS' : 'PUBLIC', parentId: parent?.id },
          }, () => { setContent(''); setParent(undefined) })} />
      </Panel>
      {record.consultations.length ? record.consultations.map(renderConsultation) : <Copy>暂无会诊</Copy>}
      <Copy>门诊部用于病友交流与情绪分享。如遇身体或心理健康问题，请及时寻求专业帮助。</Copy>
    </> : null}
  </Page>
}

type ClinicMeData = {
  records: RecordItem[]
  consultations: { id: string; recordId: string; content: string; categoryLabel: string; recordPreview: string }[]
}
export function ClinicMe() {
  const router = useRouter()
  const state = useClinicLoad<ClinicMeData>('/me')
  return <Page title="我的门诊" {...state}>
    <Copy>我的病历</Copy>
    {state.data?.records.map(record => <RecordCard key={record.id} record={record} />)}
    {state.data?.records.length === 0 ? <Copy>暂无病历</Copy> : null}
    <Copy>我的会诊</Copy>
    {state.data?.consultations.map(item => <Panel key={item.id}>
      <Copy>{item.content}</Copy>
      <Action label={item.categoryLabel + ' · ' + item.recordPreview}
        onPress={() => router.push({ pathname: '/clinic/[recordId]', params: { recordId: item.recordId, focus: item.id } })} />
    </Panel>)}
    {state.data?.consultations.length === 0 ? <Copy>暂无会诊</Copy> : null}
  </Page>
}

type DailyReport = {
  dateLabel: string; patientCount: number; recordCount: number; consultationCount: number
  aspirinCount: number; mouthpieceCount: number; closing: string
  categories: { category: string; label: string; count: number }[]
}
export function ClinicDailyReport() {
  const state = useClinicLoad<DailyReport>('/daily-report')
  const report = state.data
  return <Page title="门诊日报" {...state}>
    {report ? <Panel>
      <Copy>{report.dateLabel}</Copy>
      <Copy>患者 {report.patientCount} · 病历 {report.recordCount} · 会诊 {report.consultationCount}</Copy>
      <Copy>阿士匹灵 {report.aspirinCount} · 喉舌 {report.mouthpieceCount}</Copy>
      {report.categories.map(item => <Copy key={item.category}>{item.label} · {item.count}</Copy>)}
      <Copy>{report.closing}</Copy>
    </Panel> : null}
  </Page>
}
