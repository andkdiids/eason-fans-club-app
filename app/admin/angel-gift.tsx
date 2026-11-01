import { getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { adminWorkbenchApi } from '@/src/api/admin-workbench'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

type Row = Record<string, unknown>
type CampaignForm = {
  title: string; subtitle: string; description: string; status: string; startsAt: string; endsAt: string; drawCost: string
  duplicateRecycleEnabled: boolean; duplicateRecycleRequired: string; duplicateRecycleReward: string; recycleAfterEndEnabled: boolean
  probabilityPublic: boolean; dailyDrawLimit: string; totalDrawLimit: string; pityEnabled: boolean; pityThreshold: string
  pityIncludeHidden: boolean; visualUrl: string; collectionRewardBadgeId: string
}

const EMPTY_FORM: CampaignForm = { title: '', subtitle: '', description: '', status: 'DRAFT', startsAt: '', endsAt: '', drawCost: '', duplicateRecycleEnabled: false, duplicateRecycleRequired: '', duplicateRecycleReward: '', recycleAfterEndEnabled: true, probabilityPublic: false, dailyDrawLimit: '', totalDrawLimit: '', pityEnabled: false, pityThreshold: '', pityIncludeHidden: false, visualUrl: '', collectionRewardBadgeId: '' }
const STATUS_LABELS: Record<string, string> = { DRAFT: '草稿', SCHEDULED: '待开始', ACTIVE: '进行中', PAUSED: '暂停', ENDED: '已结束' }

function record(value: unknown): Row | null { return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : null }
function rows(value: unknown): Row[] { return Array.isArray(value) ? value.filter((item): item is Row => record(item) !== null) : [] }
function valueText(value: unknown) { return typeof value === 'string' || typeof value === 'number' ? String(value) : '' }
function bool(value: unknown, fallback = false) { return typeof value === 'boolean' ? value : fallback }
function dateInput(value: unknown) {
  if (typeof value !== 'string' || !value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(date)
  const get = (key: string) => parts.find((part) => part.type === key)?.value || ''
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}
function isoDate(value: string) {
  if (!value.trim()) return null
  const parsed = new Date(`${value}:00+08:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}
function formFromCampaign(value: Row): CampaignForm {
  return {
    title: valueText(value.title), subtitle: valueText(value.subtitle), description: valueText(value.description), status: valueText(value.status) || 'DRAFT',
    startsAt: dateInput(value.startsAt), endsAt: dateInput(value.endsAt), drawCost: valueText(value.drawCost),
    duplicateRecycleEnabled: bool(value.duplicateRecycleEnabled), duplicateRecycleRequired: valueText(value.duplicateRecycleRequired), duplicateRecycleReward: valueText(value.duplicateRecycleReward),
    recycleAfterEndEnabled: bool(value.recycleAfterEndEnabled, true), probabilityPublic: bool(value.probabilityPublic), dailyDrawLimit: valueText(value.dailyDrawLimit), totalDrawLimit: valueText(value.totalDrawLimit),
    pityEnabled: bool(value.pityEnabled), pityThreshold: valueText(value.pityThreshold), pityIncludeHidden: bool(value.pityIncludeHidden), visualUrl: valueText(value.visualUrl), collectionRewardBadgeId: valueText(value.collectionRewardBadgeId),
  }
}
function campaignPayload(form: CampaignForm): Row {
  const nullableNumber = (value: string) => value.trim() ? Number(value) : null
  return {
    title: form.title.trim(), subtitle: form.subtitle.trim() || null, description: form.description.trim() || null,
    status: form.status, startsAt: isoDate(form.startsAt), endsAt: isoDate(form.endsAt), drawCost: Number(form.drawCost),
    duplicateRecycleEnabled: form.duplicateRecycleEnabled, duplicateRecycleRequired: nullableNumber(form.duplicateRecycleRequired), duplicateRecycleReward: nullableNumber(form.duplicateRecycleReward),
    recycleAfterEndEnabled: form.recycleAfterEndEnabled, probabilityPublic: form.probabilityPublic,
    dailyDrawLimit: nullableNumber(form.dailyDrawLimit), totalDrawLimit: nullableNumber(form.totalDrawLimit), pityEnabled: form.pityEnabled,
    pityThreshold: nullableNumber(form.pityThreshold), pityIncludeHidden: form.pityIncludeHidden,
    visualUrl: form.visualUrl.trim() || null, collectionRewardBadgeId: form.collectionRewardBadgeId.trim() || null,
  }
}
function displayDate(value: unknown) {
  if (typeof value !== 'string' || !value) return '未设置'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '未设置' : new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date)
}

export default function AdminAngelGiftScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const access = useNativeAdminAccess()
  const [campaigns, setCampaigns] = useState<Row[]>([])
  const [selected, setSelected] = useState<Row | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<CampaignForm>(EMPTY_FORM)
  const [draws, setDraws] = useState<Row[]>([])
  const [drawPage, setDrawPage] = useState(1)
  const [drawHasMore, setDrawHasMore] = useState(false)
  const [badgeQuery, setBadgeQuery] = useState('')
  const [badgeOptions, setBadgeOptions] = useState<Row[]>([])
  const [newPrize, setNewPrize] = useState({ type: 'POINTS', badgeId: '', name: '', rewardAmount: '', weight: '1', quantity: '1', sortOrder: '0', isHidden: false })
  const [preview, setPreview] = useState<Row | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const busyRef = useRef(false)
  const selectedIdRef = useRef('')

  const openCampaign = useCallback(async (id: string) => {
    setLoading(true); setError(null); setNotice(null); setPreview(null)
    try {
      const payload = record(await adminWorkbenchApi.angelGiftCampaign(id)) || {}
      const campaign = record(payload.campaign)
      if (!campaign) throw new Error('Server 未返回主题详情')
      selectedIdRef.current = id
      setCreating(false); setSelected(campaign); setForm(formFromCampaign(campaign)); setDraws([]); setDrawPage(1); setDrawHasMore(false)
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '读取主题详情失败')) }
    finally { setLoading(false) }
  }, [])

  const loadCampaigns = useCallback(async (keepSelection = true) => {
    setLoading(true); setError(null)
    try {
      const payload = record(await adminWorkbenchApi.angelGiftCampaigns()) || {}
      const next = rows(payload.campaigns)
      setCampaigns(next)
      const currentId = keepSelection ? selectedIdRef.current : ''
      if (currentId && next.some((item) => item.id === currentId)) await openCampaign(currentId)
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '读取活动失败')) }
    finally { setLoading(false) }
  }, [openCampaign])

  useEffect(() => { if (access === 'allowed') void loadCampaigns(false) }, [access, loadCampaigns])

  const mutate = async (label: string, operation: () => Promise<unknown>, after?: () => Promise<void>) => {
    if (busyRef.current) return
    busyRef.current = true; setBusy(true); setError(null); setNotice(null)
    try { await operation(); if (after) await after(); else if (selected?.id) await openCampaign(String(selected.id)); else await loadCampaigns(false); setNotice(label) }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '操作失败，请重试')) }
    finally { busyRef.current = false; setBusy(false) }
  }

  const confirmMutate = (title: string, message: string, label: string, operation: () => Promise<unknown>, after?: () => Promise<void>) => Alert.alert(title, message, [
    { text: '取消', style: 'cancel' },
    { text: '确认', style: 'destructive', onPress: () => { void mutate(label, operation, after) } },
  ])

  const saveCampaign = () => {
    if (!form.title.trim() || !Number.isSafeInteger(Number(form.drawCost)) || Number(form.drawCost) <= 0) { setError('请填写主题名称和正整数执药费用'); return }
    if (form.startsAt && !isoDate(form.startsAt) || form.endsAt && !isoDate(form.endsAt)) { setError('开始和结束时间格式应为 YYYY-MM-DDTHH:mm（北京时间）'); return }
    confirmMutate('确认保存主题', '主题、状态与用户端配置将由 Server 校验并记录管理员操作。', '主题配置已保存', async () => {
      const payload = campaignPayload(form)
      if (selected?.id) return adminWorkbenchApi.updateAngelGiftCampaign(String(selected.id), payload)
      return adminWorkbenchApi.createAngelGiftCampaign(payload)
    }, selected ? undefined : async () => { selectedIdRef.current = ''; setCreating(false); await loadCampaigns(false) })
  }

  const loadDraws = async (page = 1) => {
    if (!selected?.id) return
    setLoading(true); setError(null)
    try {
      const payload = record(await adminWorkbenchApi.angelGiftDraws(String(selected.id), page)) || {}
      const data = record(payload.data) || {}
      setDraws(rows(data.draws)); setDrawPage(typeof data.page === 'number' ? data.page : page); setDrawHasMore(data.hasMore === true)
    } catch (cause) { setError(getUserFacingErrorMessage(cause, '读取开奖记录失败')) }
    finally { setLoading(false) }
  }

  const searchBadges = async () => {
    setLoading(true); setError(null)
    try { const payload = record(await adminWorkbenchApi.angelGiftBadges(badgeQuery)) || {}; setBadgeOptions(rows(payload.badges)) }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '搜索勋章失败')) }
    finally { setLoading(false) }
  }

  const createPrize = () => {
    if (!selected?.id) { setError('先选择已保存的主题'); return }
    const weight = Number(newPrize.weight), quantity = Number(newPrize.quantity), sortOrder = Number(newPrize.sortOrder)
    const rewardAmount = Number(newPrize.rewardAmount)
    if (!Number.isSafeInteger(weight) || weight <= 0 || !Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(sortOrder) || sortOrder < 0) { setError('权重、数量和排序值必须是有效整数'); return }
    if (newPrize.type === 'POINTS' && (!Number.isSafeInteger(rewardAmount) || rewardAmount <= 0)) { setError('挂号费奖励必须是正整数'); return }
    if (newPrize.type === 'BADGE' && !newPrize.badgeId) { setError('请先搜索并选择现有勋章'); return }
    confirmMutate('确认加入奖池', '新增奖品会改变当前主题奖池，Server 会校验奖池和审计记录。', '奖品已加入', () => adminWorkbenchApi.createAngelGiftPrize(String(selected.id), {
      type: newPrize.type, name: newPrize.name.trim() || null, badgeId: newPrize.type === 'BADGE' ? newPrize.badgeId : null,
      rewardAmount: newPrize.type === 'POINTS' ? rewardAmount : null, weight, quantity, enabled: true,
      isHidden: newPrize.type === 'BADGE' && newPrize.isHidden, sortOrder,
    }))
  }

  const savePrize = (prize: Row, weightText: string, enabled: boolean) => {
    const weight = Number(weightText)
    if (!Number.isSafeInteger(weight) || weight < 0 || enabled && weight <= 0) { setError('启用奖品的权重必须是正整数'); return }
    confirmMutate('确认保存奖池配置', '权重或启用状态会改变后续抽取配置，历史抽取记录保持不变。', '奖池配置已保存', () => adminWorkbenchApi.updateAngelGiftPrize(String(prize.id), {
      type: prize.type, name: prize.name || null, badgeId: prize.badgeId || null, rewardAmount: prize.rewardAmount ?? null,
      weight, quantity: prize.quantity, enabled, isHidden: prize.isHidden, sortOrder: prize.sortOrder,
    }))
  }

  const previewCollectionReward = async () => {
    if (!selected?.id || !form.collectionRewardBadgeId) { setError('该主题未设置全收集奖励勋章'); return }
    setLoading(true); setError(null); setNotice(null)
    try { const result = record(await adminWorkbenchApi.previewAngelGiftCollectionReward(String(selected.id))) || {}; setPreview(record(result.data)); setNotice('已生成历史全收集奖励预览；尚未发放') }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '生成预览失败')) }
    finally { setLoading(false) }
  }

  const campaignId = valueText(selected?.id)
  const prizes = rows(selected?.prizes)
  const field = (key: keyof CampaignForm, label: string, multiline = false, keyboardType: 'default' | 'number-pad' = 'default') => <Field key={key} label={label} value={String(form[key])} onChange={(value) => setForm((current) => ({ ...current, [key]: value }))} multiline={multiline} keyboardType={keyboardType} />
  const toggle = (key: keyof CampaignForm, label: string) => <View key={key} style={[styles.toggle, { borderBottomColor: theme.colors.border }]}><Text style={[styles.body, { color: theme.colors.text }]}>{label}</Text><Switch accessibilityLabel={label} value={Boolean(form[key])} disabled={busy} onValueChange={(value) => setForm((current) => ({ ...current, [key]: value }))} /></View>

  return <Screen>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent, fontSize: 16 }}>‹ 返回</Text></Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>天使的礼物管理</Text>
        <Pressable accessibilityRole="button" disabled={busy || loading} onPress={() => void loadCampaigns()} style={styles.back}><Text style={{ color: theme.colors.accent }}>刷新</Text></Pressable>
      </View>
      {access === 'checking' || loading && !campaigns.length && !selected ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      {access !== 'checking' && access !== 'allowed' ? <View style={styles.center}><Text style={[styles.body, { color: theme.colors.textMuted }]}>{access === 'denied' ? '无权访问后台管理' : '暂时无法验证后台权限'}</Text></View> : null}
      {access === 'allowed' ? <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error ? <Text accessibilityRole="alert" style={[styles.notice, { color: theme.colors.danger }]}>{error}</Text> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: theme.colors.success }]}>{notice}</Text> : null}
        <Text style={[styles.section, { color: theme.colors.text }]}>活动主题</Text>
        <View style={styles.campaignList}>{campaigns.map((campaign) => <Pressable key={valueText(campaign.id)} accessibilityRole="button" accessibilityState={{ selected: campaignId === valueText(campaign.id) }} onPress={() => void openCampaign(valueText(campaign.id))} style={[styles.campaignItem, { borderBottomColor: theme.colors.border }]}><View style={{ flex: 1 }}><Text style={[styles.body, { color: theme.colors.text, fontWeight: '700' }]}>{valueText(campaign.title) || '未命名主题'}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{STATUS_LABELS[valueText(campaign.displayStatus || campaign.status)] || valueText(campaign.status)} · {valueText(campaign.prizeCount)} 个奖品 · {valueText(campaign.drawCount)} 次抽取</Text></View><Text style={{ color: theme.colors.accent }}>详情 ›</Text></Pressable>)}</View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { selectedIdRef.current = ''; setSelected(null); setCreating(true); setForm(EMPTY_FORM); setDraws([]); setNotice(null); setError(null) }} style={[styles.outline, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent }}>＋ 新建草稿主题</Text></Pressable>
        {(selected || creating || !campaigns.length) ? <>
          <Text style={[styles.section, { color: theme.colors.text }]}>{selected ? '主题配置' : '新建草稿'}</Text>
          {field('title', '主题名称')}{field('subtitle', '副标题')}{field('description', '主题说明', true)}
          {field('drawCost', '每次抽取消耗挂号费', false, 'number-pad')}
          {field('startsAt', '开始时间（北京时间 YYYY-MM-DDTHH:mm）')}{field('endsAt', '结束时间（北京时间 YYYY-MM-DDTHH:mm）')}
          <View style={styles.statuses}>{Object.entries(STATUS_LABELS).map(([status, label]) => <Pressable key={status} accessibilityRole="radio" accessibilityState={{ checked: form.status === status }} onPress={() => setForm((current) => ({ ...current, status }))} style={[styles.statusChip, { borderColor: form.status === status ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: form.status === status ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text></Pressable>)}</View>
          {toggle('duplicateRecycleEnabled', '启用余药回收')}{field('duplicateRecycleRequired', '余药回收所需数量', false, 'number-pad')}{field('duplicateRecycleReward', '余药回收奖励', false, 'number-pad')}
          {toggle('recycleAfterEndEnabled', '主题结束后允许回收')}{toggle('probabilityPublic', '向用户公开概率')}
          {field('dailyDrawLimit', '每日抽取次数上限（留空不限）', false, 'number-pad')}{field('totalDrawLimit', '主题总抽取次数上限（留空不限）', false, 'number-pad')}
          {toggle('pityEnabled', '启用保底')}{field('pityThreshold', '保底次数', false, 'number-pad')}{toggle('pityIncludeHidden', '保底可抽隐藏款')}
          {field('visualUrl', '主题视觉图 URL')}{field('collectionRewardBadgeId', '全收集奖励勋章 ID')}
          {selected ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>当前：{STATUS_LABELS[valueText(selected.displayStatus || selected.status)] || valueText(selected.status)} · {displayDate(selected.startsAt)} 至 {displayDate(selected.endsAt)}</Text> : null}
          <Primary label={busy ? '提交中…' : selected ? '保存主题配置' : '创建草稿主题'} disabled={busy || !form.title.trim() || !form.drawCost.trim()} onPress={saveCampaign} />
        </> : null}
        {selected ? <>
          <Text style={[styles.section, { color: theme.colors.text }]}>奖池配置</Text>
          {prizes.map((prize) => <PrizeEditor key={valueText(prize.id)} prize={prize} busy={busy} onSave={(weight, enabled) => savePrize(prize, weight, enabled)} onDisable={() => confirmMutate('确认停用奖品', '停用后会保留历史开奖快照；Server 不允许停用当前奖池最后一个有效奖品。', '奖品已停用', () => adminWorkbenchApi.disableAngelGiftPrize(valueText(prize.id)))} />)}
          <View style={[styles.prizeForm, { borderColor: theme.colors.border }]}>
            <Text style={[styles.body, { color: theme.colors.text, fontWeight: '700' }]}>加入奖品</Text>
            <View style={styles.statuses}>{[['POINTS','挂号费'],['BADGE','勋章']].map(([type, label]) => <Pressable key={type} accessibilityRole="radio" accessibilityState={{ checked: newPrize.type === type }} onPress={() => setNewPrize((current) => ({ ...current, type }))} style={[styles.statusChip, { borderColor: newPrize.type === type ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: newPrize.type === type ? theme.colors.accent : theme.colors.textMuted }}>{label}</Text></Pressable>)}</View>
            {fieldText('奖品名称（可留空）', newPrize.name, (value) => setNewPrize((current) => ({ ...current, name: value })))}
            {newPrize.type === 'POINTS' ? fieldText('挂号费奖励数量', newPrize.rewardAmount, (value) => setNewPrize((current) => ({ ...current, rewardAmount: value })), 'number-pad') : <>
              <View style={styles.searchRow}>{fieldText('搜索勋章名称或 Code', badgeQuery, setBadgeQuery)}<Pressable accessibilityRole="button" disabled={loading} onPress={() => void searchBadges()} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent }}>搜索</Text></Pressable></View>
              {badgeOptions.map((badge) => <Pressable key={valueText(badge.id)} accessibilityRole="radio" accessibilityState={{ checked: newPrize.badgeId === valueText(badge.id) }} onPress={() => setNewPrize((current) => ({ ...current, badgeId: valueText(badge.id) }))} style={[styles.badgeOption, { borderColor: newPrize.badgeId === valueText(badge.id) ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: theme.colors.text }}>{newPrize.badgeId === valueText(badge.id) ? '✓ ' : ''}{valueText(badge.name)} · {valueText(badge.code)}</Text></Pressable>)}
              <View style={styles.toggle}><Text style={[styles.body, { color: theme.colors.text }]}>隐藏款</Text><Switch value={newPrize.isHidden} onValueChange={(isHidden) => setNewPrize((current) => ({ ...current, isHidden }))} /></View>
            </>}
            {fieldText('权重（正整数）', newPrize.weight, (value) => setNewPrize((current) => ({ ...current, weight: value })), 'number-pad')}
            {fieldText('数量', newPrize.quantity, (value) => setNewPrize((current) => ({ ...current, quantity: value })), 'number-pad')}
            {fieldText('排序值', newPrize.sortOrder, (value) => setNewPrize((current) => ({ ...current, sortOrder: value })), 'number-pad')}
            <Primary label="加入奖池" disabled={busy} onPress={createPrize} />
          </View>
          <Text style={[styles.section, { color: theme.colors.text }]}>全收集奖励</Text>
          <Text style={[styles.meta, { color: theme.colors.textMuted }]}>奖励勋章 ID：{form.collectionRewardBadgeId || '未配置'}</Text>
          <Primary label="生成历史发放预览" disabled={loading || !form.collectionRewardBadgeId} onPress={() => void previewCollectionReward()} />
          {preview ? <View style={[styles.preview, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>符合 {valueText(preview.eligibleCount)} 人 · 待发放 {valueText(preview.pendingCount)} 人</Text><Primary label="确认执行历史补发" disabled={busy} destructive onPress={() => confirmMutate('确认历史奖励补发', '这会为符合条件的用户实际发放勋章，并记录 Server 管理操作。', '历史奖励补发已执行', () => adminWorkbenchApi.executeAngelGiftCollectionReward(campaignId))} /></View> : null}
          <Text style={[styles.section, { color: theme.colors.text }]}>用户抽取记录</Text>
          {draws.map((draw) => <View key={valueText(draw.id)} style={[styles.drawRow, { borderBottomColor: theme.colors.border }]}><Text style={[styles.body, { color: theme.colors.text }]}>{valueText(draw.prizeName)}{draw.isNewBadge ? ' · 新勋章' : draw.isDuplicate ? ' · 重复' : ''}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{displayDate(draw.drawAt)} · UID {valueText(record(draw.user)?.uid) || '—'} · −{valueText(draw.drawCost)} · 余额 {valueText(draw.balanceAfter)}</Text></View>)}
          <View style={styles.pagination}><Pressable accessibilityRole="button" disabled={loading || drawPage <= 1} onPress={() => void loadDraws(drawPage - 1)} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>上一页</Text></Pressable><Pressable accessibilityRole="button" disabled={loading} onPress={() => void loadDraws(1)} style={[styles.smallButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.accent }}>读取记录</Text></Pressable><Pressable accessibilityRole="button" disabled={loading || !drawHasMore} onPress={() => void loadDraws(drawPage + 1)} style={[styles.smallButton, { borderColor: theme.colors.border, opacity: drawHasMore ? 1 : 0.45 }]}><Text style={{ color: theme.colors.text }}>下一页</Text></Pressable></View>
        </> : null}
      </ScrollView> : null}
    </View>
  </Screen>

  function fieldText(label: string, value: string, onChange: (value: string) => void, keyboardType: 'default' | 'number-pad' = 'default') {
    return <Field key={label} label={label} value={value} onChange={onChange} keyboardType={keyboardType} />
  }
}

function Field({ label, value, onChange, multiline = false, keyboardType = 'default' }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean; keyboardType?: 'default' | 'number-pad' }) {
  const theme = useAppTheme()
  return <View style={styles.field}><Text style={[styles.label, { color: theme.colors.text }]}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} keyboardType={keyboardType} multiline={multiline} maxLength={multiline ? 3000 : 500} placeholder={label} placeholderTextColor={theme.colors.textMuted} style={[styles.input, multiline && styles.multiline, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} /></View>
}

function Primary({ label, onPress, disabled, destructive = false }: { label: string; onPress: () => void; disabled?: boolean; destructive?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.primary, { borderColor: destructive ? theme.colors.danger : theme.colors.accent, backgroundColor: destructive ? theme.colors.danger : theme.colors.accent, opacity: disabled ? 0.5 : 1 }]}><Text style={styles.primaryText}>{label}</Text></Pressable>
}

function PrizeEditor({ prize, busy, onSave, onDisable }: { prize: Row; busy: boolean; onSave: (weight: string, enabled: boolean) => void; onDisable: () => void }) {
  const theme = useAppTheme()
  const [weight, setWeight] = useState(valueText(prize.weight))
  const [enabled, setEnabled] = useState(bool(prize.enabled))
  const badge = record(prize.badge)
  const label = prize.type === 'POINTS' ? `挂号费 +${valueText(prize.rewardAmount)}` : valueText(badge?.name || prize.name) || '勋章奖品'
  return <View style={[styles.prizeRow, { borderColor: theme.colors.border }]}>
    <Text style={[styles.body, { color: theme.colors.text, fontWeight: '700' }]}>{label}{prize.isHidden ? ' · 隐藏款' : ''}</Text>
    <Text style={[styles.meta, { color: theme.colors.textMuted }]}>实际概率 {typeof prize.actualRate === 'number' ? `${prize.actualRate.toFixed(2)}%` : '—'} · 历史中奖 {valueText(prize.drawCount)}</Text>
    <View style={styles.prizeControls}><Field label="权重" value={weight} onChange={setWeight} keyboardType="number-pad" /><View style={styles.toggle}><Text style={[styles.meta, { color: theme.colors.text }]}>启用</Text><Switch value={enabled} onValueChange={setEnabled} disabled={busy} /></View></View>
    <View style={styles.actions}><Pressable accessibilityRole="button" disabled={busy} onPress={() => onSave(weight, enabled)} style={[styles.smallButton, { borderColor: theme.colors.accent }]}><Text style={{ color: theme.colors.accent }}>保存配置</Text></Pressable><Pressable accessibilityRole="button" disabled={busy || !enabled} onPress={onDisable} style={[styles.smallButton, { borderColor: theme.colors.danger }]}><Text style={{ color: theme.colors.danger }}>停用</Text></Pressable></View>
  </View>
}

const styles = StyleSheet.create({
  root: { flex: 1 }, header: { minHeight: 54, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, back: { minWidth: 54, minHeight: 44, justifyContent: 'center' }, headerTitle: { fontSize: 17, fontWeight: '700' },
  content: { padding: 16, paddingBottom: 36, gap: 11 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' }, section: { marginTop: 14, fontSize: 17, fontWeight: '700' }, body: { fontSize: 14, lineHeight: 20 }, meta: { fontSize: 12, lineHeight: 18 }, notice: { fontSize: 13, lineHeight: 19 },
  campaignList: { borderTopWidth: StyleSheet.hairlineWidth }, campaignItem: { minHeight: 58, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }, outline: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  field: { gap: 5, marginTop: 3 }, label: { fontSize: 12, fontWeight: '600' }, input: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 }, multiline: { minHeight: 82, textAlignVertical: 'top' }, statuses: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginVertical: 4 }, statusChip: { minHeight: 40, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' }, toggle: { minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  primary: { minHeight: 46, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginVertical: 4, paddingHorizontal: 14 }, primaryText: { color: '#fff', fontWeight: '700' }, prizeRow: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 12, gap: 6 }, prizeControls: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 }, actions: { flexDirection: 'row', gap: 8 }, smallButton: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' }, prizeForm: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 12, gap: 8 }, searchRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 }, badgeOption: { minHeight: 42, borderWidth: StyleSheet.hairlineWidth, borderRadius: 7, paddingHorizontal: 9, justifyContent: 'center' }, preview: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 12, gap: 8 }, drawRow: { paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, gap: 4 }, pagination: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
})
