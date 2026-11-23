import { useFocusEffect, useLocalSearchParams, Stack } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, FlatList, Modal, Pressable, Text, TextInput, View, useColorScheme } from 'react-native'
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated'
import { ApiError } from '@/src/api/client'
import { shunMasterApi, type Status, type Round, type Records, type Capture, type ShunRange } from '@/src/api/shun-master'

const ranges: [ShunRange, string][] = [['all', '全部'], ['today', '今天'], ['yesterday', '昨天'], ['week', '本周'], ['date', '选择日期']]

export default function ShunMasterScreen() {
  const { record } = useLocalSearchParams<{ record?: string }>()
  const dark = useColorScheme() === 'dark'
  const backgroundColor = dark ? '#252016' : '#fff6e4'
  const color = dark ? '#ffebbc' : '#473415'
  const [status, setStatus] = useState<Status>()
  const [side, setSide] = useState<'in' | 'out'>(record ? 'in' : 'out')
  const [range, setRange] = useState<ShunRange>('all')
  const [dateKey, setDateKey] = useState('')
  const [list, setList] = useState<Records>()
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ round: Round; capture: boolean }>()
  const [capture, setCapture] = useState<{ id: string; data: Capture }>()
  const locked = useRef(false)
  const requestId = useRef<string | null>(null)
  const sequence = useRef(0)
  const fail = useCallback((cause: unknown) => setError(cause instanceof Error ? cause.message : '请求失败，请重试。'), [])

  const refresh = useCallback(async () => {
    try { setStatus(await shunMasterApi.status()) }
    catch (cause) { setStatus(undefined); fail(cause) }
  }, [fail])
  const records = useCallback(async (page?: Records) => {
    const current = ++sequence.current
    if (range === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) { setList(undefined); setLoading(false); return }
    setLoading(true)
    try {
      const next = await shunMasterApi.records({
        side, range, dateKey, cursor: page?.nextCursor ?? undefined, windowAt: page?.windowAt,
        record: side === 'in' ? record : undefined,
      })
      if (current === sequence.current) setList(page ? { ...next, records: [...page.records, ...next.records] } : next)
    } catch (cause) { if (current === sequence.current) fail(cause) }
    finally { if (current === sequence.current) setLoading(false) }
  }, [dateKey, fail, range, record, side])
  useFocusEffect(useCallback(() => {
    void refresh()
    void records()
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') { void refresh(); void records() }
    })
    return () => { listener.remove(); sequence.current++ }
  }, [records, refresh]))
  useEffect(() => { if (record) { setSide('in'); setRange('all') } }, [record])

  async function perform(action: () => Promise<void>) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch (cause) { fail(cause) }
    finally { locked.current = false; setBusy(false) }
  }
  function attempt() {
    if (!status?.enabled || status.remaining < 1) return
    void perform(async () => {
      setResult(undefined)
      requestId.current ??= randomUUID()
      try {
        const round = await shunMasterApi.attempt(requestId.current)
        requestId.current = null
        setResult({ round, capture: false })
      } catch (cause) {
        if (cause instanceof ApiError && cause.status < 500 && cause.status >= 400 && cause.status !== 429) requestId.current = null
        throw cause
      } finally { void refresh(); void records() }
    })
  }
  async function startCapture(id: string) {
    const response = await shunMasterApi.startCapture(id)
    if ('record' in response) { setCapture(undefined); setResult({ round: response.record, capture: true }); return }
    setCapture({ id, data: response })
  }
  function guess(uid: number) {
    if (!capture) return
    const { id, data } = capture
    void perform(async () => {
      try {
        const response = await shunMasterApi.guess(id, uid, data.mode)
        setCapture(undefined)
        setResult({ round: response.record, capture: true })
        void refresh()
        void records()
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === 'MODE_CHANGED') await startCapture(id)
        throw cause
      }
    })
  }

  const label = (value: string, size = 16) => <Text style={{ color, fontSize: size }}>{value}</Text>
  const button = (title: string, action: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={action}
      style={({ pressed }) => ({ backgroundColor: dark ? '#41351f' : '#f3dfac', padding: 12, borderRadius: 12, opacity: disabled ? 0.55 : pressed ? 0.78 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      {label(title)}
    </Pressable>
  )
  const rows = list?.focused && !list.records.some(row => row.id === list.focused?.id) ? [list.focused, ...list.records] : (list?.records ?? [])
  return (
    <View style={{ flex: 1, backgroundColor }}>
      <Stack.Screen options={{ title: '顺大师' }} />
      <FlatList data={rows} keyExtractor={row => row.id} contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 12 }}
        refreshing={loading && !list} onRefresh={() => { void refresh(); void records() }}
        ListHeaderComponent={<View style={{ gap: 12 }}>
          <Animated.View entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)} style={{ gap: 8 }}>
            {label('顺大师', 34)}
            {status && label(`我的挂号费 ${status.balance} · 今日剩余 ${status.remaining} · 今日被顺 ${status.received}`)}
            {status && !status.enabled && label('顺大师暂未开放，敬请期待。')}
            {button(busy ? '处理中…' : '顺一手', attempt, busy || !status?.enabled || status.remaining < 1)}
          </Animated.View>
          {label('每天可顺 7 次，每人每天最多被顺 4 次。每次随机顺走 1–7 挂号费。被顺后会收到通知，10 分钟内二选一，之后三选一，猜中追回挂号费。每日次数按北京时间重置。', 14)}
          <View style={{ flexDirection: 'row', gap: 8 }}>{button('我顺了谁', () => setSide('out'), side === 'out')}{button('谁顺了我', () => setSide('in'), side === 'in')}</View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{ranges.map(([value, title]) => <View key={value}>{button(title, () => setRange(value), range === value)}</View>)}</View>
          {range === 'date' && <TextInput accessibilityLabel="北京时间日期" placeholder="YYYY-MM-DD" placeholderTextColor={color} value={dateKey} onChangeText={setDateKey} maxLength={10} style={{ color, padding: 12, borderColor: color, borderWidth: 1, borderRadius: 10 }} />}
          {!!error && <Text accessibilityRole="alert" style={{ color }}>{error}</Text>}
        </View>}
        ListEmptyComponent={!loading ? label('暂无记录') : null}
        renderItem={({ item }) => <View style={{ gap: 6, padding: 12, borderRadius: 12, borderColor: color, borderWidth: 0.5 }}>
          {label(`${item.person?.nickname || '神秘 EF'} · ${item.amount} 挂号费`)}
          {label(new Date(item.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }), 13)}
          {item.result && label(item.result === 'SUCCESS' ? `已追回 ${item.recovered} 挂号费` : '抓捕未成功', 13)}
          {side === 'in' && item.canCapture && button('抓捕', () => { void perform(() => startCapture(item.id)) }, busy)}
        </View>}
        ListFooterComponent={list?.nextCursor ? button(loading ? '加载中…' : '加载更多', () => { void records(list) }, loading) : null}
      />
      <Modal transparent visible={!!capture || !!result} onRequestClose={() => { if (!busy) { setCapture(undefined); setResult(undefined) } }}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0007' }}>
          <Animated.View key={result ? 'result' : 'capture'} entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)} style={{ backgroundColor, borderRadius: 20, padding: 20, gap: 12 }}>
            {result ? <>
              {label(result.capture ? (result.round.result === 'SUCCESS' ? '抓到你啦！' : '这次没抓到') : '顺走啦！', 26)}
              {label(result.capture ? (result.round.result === 'SUCCESS' ? `追回 ${result.round.recovered} 挂号费` : '本次抓捕未成功。') : `${result.round.person?.nickname || '幸运 EF'} · 获得 ${result.round.amount} 挂号费`)}
              {!result.capture && button('再顺一手', attempt, busy || !status?.enabled || status.remaining < 1)}
            </> : capture ? <>
              {label(`抓捕 · ${capture.data.mode} 选一`, 24)}
              {capture.data.candidates.map(person => <View key={person.uid}>{button(person.nickname, () => guess(person.uid), busy)}</View>)}
              {busy && label('正在提交抓捕…')}
              {!!error && label(error)}
            </> : null}
            {button('关闭', () => { setCapture(undefined); setResult(undefined) }, busy)}
          </Animated.View>
        </View>
      </Modal>
    </View>
  )
}
