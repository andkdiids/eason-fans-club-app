import { useEffect, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { adminCenterApi } from '@/src/api/admin-center'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

type User = { id: string; uid: number; nickname: string }
type Preview = { user: User; eligibleMissingDates: string[]; recentCheckIns: { checkinDateKey: string; status: string }[] }
type Audit = { checkInId: string; dateKey: string; type: string; targetUser: User; operator: { nickname: string; reason: string | null } | null }
type AuditPage = { records: Audit[]; page: number; totalPages: number }
const recordTypes = { ALL: '全部', FREE_QUIZ: '免费答题', PAID: '付费补签', ADMIN: '管理员补签' } as const
type RecordType = keyof typeof recordTypes
const endpoint = '/api/admin/checkin-makeup'
const auth = { authenticated: true } as const

function Action({ title, disabled, onPress }: { title: string; disabled?: boolean; onPress: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={{ padding: 8 }}>
    <Text style={{ color: disabled ? theme.colors.textMuted : theme.colors.accent }}>{title}</Text>
  </Pressable>
}

function DailyWorkbench() {
  const theme = useAppTheme()
  const [query, setQuery] = useState('')
  const [users, setUsers] = useState<User[]>([])
  const [preview, setPreview] = useState<Preview | null>(null)
  const [dates, setDates] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [range, setRange] = useState(90)
  const [recordQuery, setRecordQuery] = useState('')
  const [recordDate, setRecordDate] = useState('')
  const [recordType, setRecordType] = useState<RecordType>('ALL')
  const [history, setHistory] = useState<AuditPage | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const lock = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const input = { color: theme.colors.text, padding: 9, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8 }

  async function run(task: () => Promise<void>) {
    if (!mounted.current || lock.current) return
    lock.current = true
    setBusy(true)
    setMessage('')
    try { await task() }
    catch (cause) {
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        setUsers([]); setPreview(null); setHistory(null); setDates([]); setReason('')
      }
      setMessage(getUserFacingErrorMessage(cause, '日常管理请求失败，请重试'))
    } finally { lock.current = false; setBusy(false) }
  }

  const loadPreview = async (userId: string, rangeDays: number) => {
    setDates([])
    setPreview(await apiClient.get<Preview>(endpoint + '?' + new URLSearchParams({ userId, rangeDays: String(rangeDays) }), auth))
  }
  const loadRecords = (page = 1) => run(async () => {
    const params = new URLSearchParams({ page: String(page), type: recordType })
    if (recordQuery.trim()) params.set('q', recordQuery.trim())
    if (recordDate.trim()) params.set('targetDateKey', recordDate.trim())
    setHistory(await apiClient.get<AuditPage>(endpoint + '/records?' + params, auth))
  })
  const submit = () => {
    if (!preview || !dates.length || !reason.trim() || busy) return
    const user = preview.user
    Alert.alert('确认管理员补签', `为 ${user.nickname}（UID ${user.uid}）补签 ${dates.join('、')}？服务器会检查资格、结算规则并记录原因。`, [
      { text: '取消', style: 'cancel' },
      { text: '确认', onPress: () => { void run(async () => {
        try {
          await apiClient.post(endpoint, { userId: user.id, dates, reason: reason.trim() }, auth)
        } catch (cause) {
          if (cause instanceof ApiError && cause.status === 409) await loadPreview(user.id, range)
          throw cause
        }
        setReason('')
        setHistory(null)
        await loadPreview(user.id, range)
        setMessage('补签已完成')
      }) } },
    ])
  }
  return <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
    <Text style={{ color: theme.colors.text }}>管理员补签</Text>
    <TextInput accessibilityLabel="搜索补签用户" placeholder="输入 UID、昵称或用户名" placeholderTextColor={theme.colors.textMuted}
      value={query} onChangeText={setQuery} editable={!busy} style={input} maxLength={60} />
    <Action title="搜索" disabled={busy || !query.trim()} onPress={() => { void run(async () => {
      setPreview(null); setDates([]); setReason('')
      setUsers((await apiClient.get<{ users: User[] }>(endpoint + '?' + new URLSearchParams({ q: query.trim() }), auth)).users)
    }) }} />
    {users.map(user => <Action key={user.id} title={`${user.nickname} · UID ${user.uid}`} disabled={busy}
      onPress={() => { void run(async () => { setPreview(null); setReason(''); await loadPreview(user.id, range) }) }} />)}
    {preview ? <>
      <Text style={{ color: theme.colors.text }}>{preview.user.nickname} · UID {preview.user.uid}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{[30, 90, 180].map(value =>
        <Action key={value} title={`${range === value ? '✓ ' : ''}近 ${value} 天`} disabled={busy || value === range} onPress={() => {
          void run(async () => { await loadPreview(preview.user.id, value); setRange(value) })
        }} />)}</View>
      <Text style={{ color: theme.colors.textMuted }}>近期记录：{preview.recentCheckIns.map(item => `${item.checkinDateKey} ${item.status === 'CHECKED_IN' ? '已挂号' : '未挂号'}`).join('、') || '暂无'}</Text>
      {preview.eligibleMissingDates.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{preview.eligibleMissingDates.map(date =>
        <Action key={date} title={dates.includes(date) ? `✓ ${date}` : date} disabled={busy}
          onPress={() => setDates(current => current.includes(date) ? current.filter(item => item !== date) : [...current, date])} />)}</View>
        : <Text style={{ color: theme.colors.textMuted }}>没有可补签日期</Text>}
      <TextInput accessibilityLabel="补签原因" placeholder="补签原因（必填）" placeholderTextColor={theme.colors.textMuted}
        value={reason} onChangeText={setReason} editable={!busy} style={input} maxLength={500} multiline />
      <Action title="提交补签" disabled={busy || !dates.length || !reason.trim()} onPress={submit} />
    </> : null}
    {message ? <Text accessibilityRole="alert" style={{ color: theme.colors.text }}>{message}</Text> : null}
    <Text accessibilityRole="header" style={{ color: theme.colors.text }}>补签记录</Text>
    <TextInput accessibilityLabel="按用户筛选补签记录" placeholder="UID 或昵称" placeholderTextColor={theme.colors.textMuted}
      value={recordQuery} onChangeText={value => { setRecordQuery(value); setHistory(null) }} editable={!busy} style={input} maxLength={60} />
    <TextInput accessibilityLabel="补签记录日期" placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted}
      value={recordDate} onChangeText={value => { setRecordDate(value); setHistory(null) }} editable={!busy} style={input} maxLength={10} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{(Object.keys(recordTypes) as RecordType[]).map(type =>
      <Action key={type} title={(type === recordType ? '✓ ' : '') + recordTypes[type]} disabled={busy || type === recordType}
        onPress={() => { setRecordType(type); setHistory(null) }} />)}</View>
    <Action title="读取补签记录" disabled={busy || (recordDate !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(recordDate))} onPress={() => { void loadRecords() }} />
    {history ? <>
      {history.records.map(record => <View key={record.checkInId} style={{ backgroundColor: theme.colors.surface, borderRadius: 8, padding: 10 }}>
        <Text style={{ color: theme.colors.text }}>{record.targetUser.nickname} · {record.dateKey}</Text>
        <Text style={{ color: theme.colors.textMuted }}>{record.type} · {record.operator?.nickname || '—'}{record.operator?.reason ? ` · ${record.operator.reason}` : ''}</Text>
      </View>)}
      {!history.records.length ? <Text style={{ color: theme.colors.textMuted }}>暂无补签记录</Text> : null}
      <View style={{ flexDirection: 'row' }}>
        <Action title="上一页" disabled={busy || history.page <= 1} onPress={() => { void loadRecords(history.page - 1) }} />
        <Action title="下一页" disabled={busy || history.page >= history.totalPages} onPress={() => { void loadRecords(history.page + 1) }} />
      </View>
    </> : null}
  </ScrollView>
}

export default function DailyAdminScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const access = useNativeAdminAccess()
  const { status, user } = useAuth()
  const userId = status === 'authenticated' ? user?.id : undefined
  const [permission, setPermission] = useState<{ userId: string; allowed: boolean } | null>(null)
  useEffect(() => {
    if (access !== 'allowed' || !userId) return
    let active = true
    void adminCenterApi.capabilities().then(modules => {
      if (active) setPermission({ userId, allowed: modules.some(module => module.id === 'daily-admin' && module.available) })
    }).catch(() => { if (active) setPermission({ userId, allowed: false }) })
    return () => { active = false }
  }, [access, userId])

  return <Screen>
    <Action title="‹ 日常管理" onPress={() => router.canGoBack() ? router.back() : router.replace('/admin')} />
    {access === 'denied' || (permission?.userId === userId && permission?.allowed === false) ? <Text style={{ color: theme.colors.textMuted }}>无法访问日常管理</Text> : null}
    {access === 'allowed' && userId && permission?.userId === userId && permission.allowed ? <DailyWorkbench key={userId} /> : null}
  </Screen>
}
