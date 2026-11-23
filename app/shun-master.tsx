import { useFocusEffect, useLocalSearchParams, Stack } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native'
import Animated, { FadeIn, FadeOut, ZoomIn, FlipInYRight, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated'
import { SvgXml } from 'react-native-svg'
import { useAppTheme } from '@/src/theme'
import { ApiError } from '@/src/api/client'
import { shunMasterApi, type Status, type Round, type Records, type Capture, type ShunRange } from '@/src/api/shun-master'

const logo = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"#171717\" stroke-width=\"1.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n  <path d=\"M2 6h6c3 0 4 1 6 2l5 1 5 4c1.6 1.2 0 3-1.5 2l-4.7-3-3.7-.2 3.2 2.1c1.5 1 .4 3-1.2 2.2l-5.7-3.3c-1.9-.8-3.1-.8-8.4-.8\"/>\n  <path d=\"M30 27h-6c-3 0-4-1-7.2-1.5l-6.5-2.2L5 19.5c-1.4-1.2-.1-2.8 1.4-2l6.1 3.1 4.9.4-2.8-2.2c-1.2-1.1 0-2.7 1.4-1.9l5 3.3c2.2 1.1 4.3 1.3 9 1.3\"/>\n</svg>\n"
const lineArt = "<svg viewBox=\"0 0 430 300\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n    <g opacity=\".74\">\n      <path d=\"M159 199 113 167 82 112l-19-16-6-17q-2-8 4-6l9 13-2-19q0-9 6-4l6 20 1-18q2-8 7-2l3 24 5-11q5-4 7 2l-3 25 23 44 52 24M152 204l-55-7-45-29-23-3-14-12q-3-7 3-6l16 8-10-13q-3-6 3-6l15 13-5-12q0-7 6-4l13 19 9-4q8-2 10 4l-10 9 38 19 46 3M147 226l-46 5-45 15-20-2-12 8q-7 1-6-5l8-12 15-3-12-5q-5-4 1-7l25 5 45-16 49-5\" />\n      <path d=\"M269 198l45-37 32-53 18-16 4-19q1-7-5-6l-7 13 1-20q-2-8-7-2l-5 19-2-18q-4-7-8 1l1 24-8-11q-6-3-7 4l7 25-29 44-47 24M277 204l58-15 45-23 24-2 14-13q3-7-4-6l-14 8 8-13q2-7-4-5l-15 14 4-13q-1-6-7-2l-12 18-12-6q-8-1-8 6l12 9-41 16-46 5M285 224l45 6 45 19 24-2 12 8q7 2 6-4l-9-13-16-4 13-3q6-5-1-8l-27 5-45-20-52-4\" />\n    </g>\n    <path fill=\"var(--shun-surface)\" d=\"M125 279q4-70 32-96l32-18 9-26h31l10 25 35 17q29 27 34 98Z\" />\n    <path fill=\"var(--shun-surface)\" d=\"M182 102q-10-9-2-21-8-16 7-22 2-17 20-14 12-12 26-1 17-2 22 14 11 13 1 28l-5 19q1 21-16 36-15 12-29 4-22-14-24-43Z\" />\n    <path d=\"M183 102q7-3 10-14 9 3 15-8 11 9 21-3 7 13 22 13m-55 20 7-2m23 1 8 1m-18 1-2 14 5 1m-11 10q9 5 17-1m-36 32q24 36 52-2m-87 50-5 64m128-65 5 65m-106-38 12 38m55-45-9 45\" />\n  </svg>"

const armStart = lineArt.indexOf('<g ')
const armEnd = lineArt.indexOf('</g>') + '</g>'.length
const armArt = lineArt.slice(0, armEnd) + '</svg>'
const bodyArt = lineArt.slice(0, armStart) + lineArt.slice(armEnd)

const ranges: [ShunRange, string][] = [['all', '全部'], ['today', '今天'], ['yesterday', '昨天'], ['week', '本周'], ['date', '选择日期']]

function GameButton({ title, onPress, color, dark, disabled = false }: {
  title: string
  onPress: () => void
  color: string
  dark: boolean
  disabled?: boolean
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: dark ? '#41351f' : '#f3dfac', padding: 12, borderRadius: 12, opacity: disabled ? 0.55 : pressed ? 0.78 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Text style={{ color, fontSize: 16 }}>{title}</Text>
    </Pressable>
  )
}

export default function ShunMasterScreen() {
  const { record, side: initialSide } = useLocalSearchParams<{ record?: string; side?: string }>()
  const dark = useAppTheme().isDark
  const backgroundColor = dark ? '#252016' : '#fff6e4'
  const color = dark ? '#ffebbc' : '#473415'
  const [status, setStatus] = useState<Status>()
  const [side, setSide] = useState<'in' | 'out'>(record && initialSide !== 'out' ? 'in' : 'out')
  const [range, setRange] = useState<ShunRange>('all')
  const [dateKey, setDateKey] = useState('')
  const [list, setList] = useState<Records>()
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ round: Round; capture: boolean }>()
  const [capture, setCapture] = useState<{ id: string; data: Capture }>()
  const [displayBalance, setDisplayBalance] = useState<number>()
  const previousBalance = useRef<number | undefined>(undefined)
  const reducedMotion = useReducedMotion()
  const balance = status?.balance
  useEffect(() => {
    const previous = previousBalance.current
    previousBalance.current = balance
    if (previous === undefined || balance === undefined || reducedMotion || previous === balance) {
      setDisplayBalance(balance)
      return
    }
    const started = Date.now()
    const timer = setInterval(() => {
      const fraction = Math.min((Date.now() - started) / 250, 1)
      setDisplayBalance(Math.round(previous + (balance - previous) * fraction))
      if (fraction === 1) clearInterval(timer)
    }, 32)
    return () => clearInterval(timer)
  }, [balance, reducedMotion])
  const armOffset = useSharedValue(0)
  const armsStyle = useAnimatedStyle(() => ({ transform: [{ translateY: armOffset.value }] }))
  const locked = useRef(false)
  const [requestId, setRequestId] = useState<string | null>(null)
  const statusSequence = useRef(0)
  const sequence = useRef(0)
  const openedFromNotification = useRef<string | null>(null)
  const fail = useCallback((cause: unknown) => setError(cause instanceof Error ? cause.message : '请求失败，请重试。'), [])

  const refresh = useCallback(async () => {
    const current = ++statusSequence.current
    try {
      const next = await shunMasterApi.status()
      if (current === statusSequence.current) setStatus(next)
    } catch (cause) {
      if (current === statusSequence.current) { setStatus(undefined); fail(cause) }
    }
  }, [fail])
  const records = useCallback(async (page?: Records) => {
    const current = ++sequence.current
    if (range === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) { setList(undefined); setLoading(false); return }
    setLoading(true)
    try {
      const next = await shunMasterApi.records({
        side, range, dateKey, cursor: page?.nextCursor ?? undefined, windowAt: page?.windowAt,
        record: side === (initialSide === 'out' ? 'out' : 'in') ? record : undefined,
      })
      if (current === sequence.current) setList(page ? { ...next, records: [...page.records, ...next.records] } : next)
    } catch (cause) { if (current === sequence.current) fail(cause) }
    finally { if (current === sequence.current) setLoading(false) }
  }, [dateKey, fail, initialSide, range, record, side])
  useFocusEffect(useCallback(() => {
    void refresh()
    void records()
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') { void refresh(); void records() }
    })
    return () => { listener.remove(); statusSequence.current++; sequence.current++ }
  }, [records, refresh]))
  useEffect(() => { if (record) { setSide(initialSide === 'out' ? 'out' : 'in'); setRange('all') } }, [initialSide, record])

  const perform = useCallback(async (action: () => Promise<void>) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch (cause) { fail(cause) }
    finally { locked.current = false; setBusy(false) }
  }, [fail])
  const canAttempt = requestId !== null || Boolean(status?.enabled && status.remaining > 0)
  function attempt() {
    if (!canAttempt) return
    void perform(async () => {
      setResult(undefined)
      armOffset.value = withSequence(
        withTiming(-2, { duration: 95, reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 155, reduceMotion: ReduceMotion.System }),
      )
      const attemptId = requestId ?? randomUUID()
      setRequestId(attemptId)
      try {
        const round = await shunMasterApi.attempt(attemptId)
        setRequestId(null)
        setResult({ round, capture: false })
      } catch (cause) {
        if (cause instanceof ApiError && cause.status < 500 && cause.status >= 400 && cause.status !== 429) setRequestId(null)
        throw cause
      } finally { void refresh(); void records() }
    })
  }
  const startCapture = useCallback(async (id: string) => {
    const response = await shunMasterApi.startCapture(id)
    if ('record' in response) { setCapture(undefined); setResult({ round: response.record, capture: true }); return }
    setCapture({ id, data: response })
  }, [])
  useEffect(() => {
    if (!record || side !== 'in' || busy || list?.focused?.id !== record || !list.focused.canCapture) return
    if (openedFromNotification.current === record) return
    openedFromNotification.current = record
    void perform(() => startCapture(record))
  }, [busy, list?.focused, perform, record, side, startCapture])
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
  const rows = list?.focused && !list.records.some(row => row.id === list.focused?.id) ? [list.focused, ...list.records] : (list?.records ?? [])
  return (
    <View style={{ flex: 1, backgroundColor }}>
      <Stack.Screen options={{ title: '顺大师', headerShown: true }} />
      <FlatList data={rows} keyExtractor={row => row.id} contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 12 }}
        refreshing={loading && !list} onRefresh={() => { void refresh(); void records() }}
        ListHeaderComponent={<View style={{ gap: 12 }}>
          <Animated.View entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)} style={{ gap: 8 }}>
            <SvgXml xml={logo.replace('#171717', color)} width={44} height={44} />
            {label('顺大师', 34)}
            <View style={{ height: 190 }}>
              <Animated.View style={[{ position: 'absolute', inset: 0 }, armsStyle]}>
                <SvgXml xml={armArt.replace('currentColor', color)} width="100%" height={190} />
              </Animated.View>
              <SvgXml xml={bodyArt.replace('currentColor', color).replaceAll('var(--shun-surface)', backgroundColor)} width="100%" height={190} />
            </View>
            {status && label(`我的挂号费 ${displayBalance ?? status.balance} · 今日剩余 ${status.remaining} · 今日被顺 ${status.received}`)}
            {status && !status.enabled && label('顺大师暂未开放，敬请期待。')}
            {<GameButton color={color} dark={dark} title={busy ? '处理中…' : requestId ? '重试顺取' : '顺一手'} onPress={attempt} disabled={busy || !canAttempt} />}
          </Animated.View>
          {label('每天可顺 7 次，每人每天最多被顺 4 次。每次随机顺走 1–7 挂号费。被顺后会收到通知，10 分钟内二选一，之后三选一，猜中追回挂号费。每日次数按北京时间重置。', 14)}
          <View style={{ flexDirection: 'row', gap: 8 }}>{<GameButton color={color} dark={dark} title={'我顺了谁'} onPress={() => setSide('out')} disabled={side === 'out'} />}{<GameButton color={color} dark={dark} title={'谁顺了我'} onPress={() => setSide('in')} disabled={side === 'in'} />}</View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{ranges.map(([value, title]) => <View key={value}>{<GameButton color={color} dark={dark} title={title} onPress={() => setRange(value)} disabled={range === value} />}</View>)}</View>
          {range === 'date' && <TextInput accessibilityLabel="北京时间日期" placeholder="YYYY-MM-DD" placeholderTextColor={color} value={dateKey} onChangeText={setDateKey} maxLength={10} style={{ color, padding: 12, borderColor: color, borderWidth: 1, borderRadius: 10 }} />}
          {!!error && <Text accessibilityRole="alert" style={{ color }}>{error}</Text>}
        </View>}
        ListEmptyComponent={!loading ? label('暂无记录') : null}
        renderItem={({ item }) => <View style={{ gap: 6, padding: 12, borderRadius: 12, borderColor: color, borderWidth: 0.5 }}>
          {label(`${item.person?.nickname || '神秘 EF'} · ${item.amount} 挂号费`)}
          {label(new Date(item.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }), 13)}
          {item.result && label(item.result === 'SUCCESS' ? `已追回 ${item.recovered} 挂号费` : '抓捕未成功', 13)}
          {side === 'in' && item.canCapture && <GameButton color={color} dark={dark} title={'抓捕'} onPress={() => { void perform(() => startCapture(item.id)) }} disabled={busy} />}
        </View>}
        ListFooterComponent={list?.nextCursor ? <GameButton color={color} dark={dark} title={loading ? '加载中…' : '加载更多'} onPress={() => { void records(list) }} disabled={loading} /> : null}
      />
      <Modal transparent visible={!!capture || !!result} onRequestClose={() => { if (!busy) { setCapture(undefined); setResult(undefined) } }}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0007' }}>
          <Animated.View key={result ? 'result' : 'capture'} entering={(result?.capture ? FlipInYRight : ZoomIn).duration(200).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)} style={{ backgroundColor, borderRadius: 20, padding: 20, gap: 12 }}>
            {result ? <>
              {label(result.capture ? (result.round.result === 'SUCCESS' ? '抓到你啦！' : '这次没抓到') : '顺走啦！', 26)}
              {label(result.capture ? (result.round.result === 'SUCCESS' ? `追回 ${result.round.recovered} 挂号费` : '本次抓捕未成功。') : `${result.round.person?.nickname || '幸运 EF'} · 获得 ${result.round.amount} 挂号费`)}
              {!result.capture && <GameButton color={color} dark={dark} title={'再顺一手'} onPress={attempt} disabled={busy || !canAttempt} />}
            </> : capture ? <>
              {label(`抓捕 · ${capture.data.mode} 选一`, 24)}
              {capture.data.candidates.map(person => <View key={person.uid}>{<GameButton color={color} dark={dark} title={person.nickname} onPress={() => guess(person.uid)} disabled={busy} />}</View>)}
              {busy && label('正在提交抓捕…')}
              {!!error && label(error)}
            </> : null}
            {<GameButton color={color} dark={dark} title={'关闭'} onPress={() => { setCapture(undefined); setResult(undefined) }} disabled={busy} />}
          </Animated.View>
        </View>
      </Modal>
    </View>
  )
}
