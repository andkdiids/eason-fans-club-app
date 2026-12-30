import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { useAuth } from '@/src/auth/AuthProvider'
import { ShunTreasureBox } from '@/src/components/shun-master/ShunTreasureBox'
import { Avatar } from '@/src/components/Avatar'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import Animated, {
  FadeIn,
  FadeOut,
  ReduceMotion,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { SvgXml } from 'react-native-svg'
import { useAppTheme } from '@/src/theme'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import {
  SHUN_LETTER_MAX_LENGTH,
  shunMasterApi,
  type AnonymousLetter,
  type Capture,
  type CaptureLetter,
  type Records,
  type Round,
  type ShunRange,
  type Status,
  type AttackCode, type ShunAttemptIntent, type ShunBox, type ShunItemAction,
} from '@/src/api/shun-master'
import { ShunLetterSendAnimation } from '@/src/components/shun-master/ShunLetterSendAnimation'
import { armArt, bodyArt, logo } from '@/src/components/shun-master/art'

const ranges: [ShunRange, string][] = [['all', '全部'], ['today', '今天'], ['yesterday', '昨天'], ['week', '本周'], ['date', '选择日期']]

/**
 * The closed-state copy published by the Web V6 contract. Kept in the App so a
 * `SHUN_CLOSED` rejection still reads correctly even if the status refresh
 * fails; the window itself (times, label, next opening) is never hard-coded.
 */
const SHUN_CLOSED_TITLE = '顺大师已加入早睡联盟，正在休息中 💤'

const RULES = [
  '每天最多顺取 7 次，每人每天最多被顺 4 次，次数按北京时间重置。',
  '每次随机顺走 1–7 挂号费，金额概率与活跃度分层由系统决定。',
  '被顺后会收到通知：10 分钟内二选一，之后三选一，猜中即可追回挂号费。',
  '抓捕成功时有概率获得与追回金额相同的额外奖励，实际概率以后台配置为准。',
  '顺取总金额、被顺总金额与成功追回总金额会累计到三枚顺大师勋章，门槛由后台配置。',
  '黄金抓捕期从被顺者收到通知时开始计时，看信不会重置或延长。',
]

const BEIJING_OFFSET_MS = 8 * 3600_000

/** 「9:00」 style clock, matching the published hint copy. */
function shortClock(value: string) {
  const [hour, minute] = value.split(':')
  return `${Number(hour)}:${minute}`
}

/** 「早上 9:00」 / 「晚上 23:00」 — the period word follows the Web module. */
function openHint(openTime: string) {
  const hour = Number(openTime.split(':')[0])
  const period = hour < 5 ? '凌晨' : hour < 12 ? '早上' : hour === 12 ? '中午' : hour < 18 ? '下午' : '晚上'
  return `请在${period} ${shortClock(openTime)} 后再来！`
}

function closedMessage(openTime: string) {
  return `顺大师已加入早睡联盟，正在休息中，${openHint(openTime)}`
}

/** Next Beijing instant for `HH:MM`, strictly after `nowMs`. */
function nextBeijingClock(nowMs: number, clock: string) {
  const [hour, minute] = clock.split(':').map(Number)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null
  const shifted = nowMs + BEIJING_OFFSET_MS
  const dayStart = Math.floor(shifted / 86_400_000) * 86_400_000 - BEIJING_OFFSET_MS
  const target = dayStart + (hour * 60 + minute) * 60_000
  return target > nowMs ? target : target + 86_400_000
}

type LetterStep = 'result' | 'write' | 'sending' | 'animate' | 'delivered' | 'expired'
type ItemIntent = { id: string; action: ShunItemAction; cancelCode?: 'DOUBLE_AMOUNT' | 'EXTRA_SUSPECT' }

function timeLabel(value: string) {
  try {
    return new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
  } catch {
    return value
  }
}

function letterLength(value: string) {
  return [...value].length
}

export default function ShunMasterScreen() {
  const { user } = useAuth()
  return <ShunMasterAccountScreen key={user?.id ?? 'guest'} accountId={user?.id} />
}

function ShunMasterAccountScreen({ accountId }: { accountId?: string }) {
  const { record, side: initialSide, letter: letterParam, captureLetter: captureLetterParam, items: itemsParam } = useLocalSearchParams<{ record?: string; side?: string; letter?: string; captureLetter?: string; items?: string }>()
  const theme = useAppTheme()
  const router = useRouter()
  const reducedMotion = useReducedMotion()
  const [status, setStatus] = useState<Status>()
  const [side, setSide] = useState<'in' | 'out'>(record && initialSide !== 'out' ? 'in' : 'out')
  const [range, setRange] = useState<ShunRange>('all')
  const [dateKey, setDateKey] = useState('')
  const [list, setList] = useState<Records>()
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [take, setTake] = useState<Round>()
  const [takeStep, setTakeStep] = useState<LetterStep>('result')
  const [takeMessage, setTakeMessage] = useState('')
  const [capture, setCapture] = useState<{ id: string; data: Capture }>()
  const [caught, setCaught] = useState<Round>()
  const [captureStep, setCaptureStep] = useState<LetterStep>('result')
  const [captureMessage, setCaptureMessage] = useState('')
  const [letter, setLetter] = useState<AnonymousLetter>()
  const [letterError, setLetterError] = useState('')
  const [captureLetter, setCaptureLetter] = useState<CaptureLetter>()
  const [captureLetterError, setCaptureLetterError] = useState('')
  const [rulesOpen, setRulesOpen] = useState(false)
  const [optOutOpen, setOptOutOpen] = useState(false)
  const [optOutAck, setOptOutAck] = useState(false)
  const [displayBalance, setDisplayBalance] = useState<number>()
  const previousBalance = useRef<number | undefined>(undefined)
  const balance = status?.balance
  const armOffset = useSharedValue(0)
  const armsStyle = useAnimatedStyle(() => ({ transform: [{ translateY: armOffset.value }] }))
  const locked = useRef(false)
  const [requestId, setRequestId] = useState<string | null>(null)
  const [box, setBox] = useState<ShunBox>()
  const [boxMode, setBoxMode] = useState<'box' | 'attack' | undefined>(() => itemsParam === '1' ? 'box' : undefined)
  const [boxError, setBoxError] = useState('')
  const [boxFeedback, setBoxFeedback] = useState('')
  const inventorySequence = useRef(0)
  const inventoryRequest = useRef<Promise<void> | null>(null)
  const pendingAttempt = useRef<ShunAttemptIntent | null>(null)
  const attemptKey = accountId ? 'shun_attempt_' + accountId : null
  const itemKey = accountId ? 'shun_item_' + accountId : null
  const [itemIntent, setItemIntent] = useState<ItemIntent>()
  const [intentReady, setIntentReady] = useState(!attemptKey)
  const statusSequence = useRef(0)
  const sequence = useRef(0)
  const openedFromNotification = useRef<string | null>(null)
  const requestedLetter = useRef(false)
  const requestedCaptureLetter = useRef(false)

  useEffect(() => {
    if (!attemptKey || !itemKey) return
    let current = true
    void Promise.all([SecureStore.getItemAsync(attemptKey), SecureStore.getItemAsync(itemKey)]).then(([value, itemValue]) => {
      if (!current) return
      if (value) {
        const intent = JSON.parse(value) as ShunAttemptIntent
        if (typeof intent.requestId !== 'string') throw new Error('无效的顺取请求记录')
        pendingAttempt.current = intent
        setRequestId(intent.requestId)
      }
      if (itemValue) {
        const item = JSON.parse(itemValue) as ItemIntent
        if (typeof item.id !== 'string' || typeof item.action !== 'string'
          || !/^(?:extra-attempt|gift|pending-item|capture\/[a-z0-9]{1,40}\/(?:retry-item|revenge-item))$/.test(item.action)) {
          throw new Error('无效的道具请求记录')
        }
        setItemIntent(item)
      }
      setIntentReady(true)
    }).catch(() => { if (current) setError('无法读取待重试的顺取请求，请重新打开页面。') })
    return () => { current = false }
  }, [attemptKey, itemKey])

  const refreshBox = useCallback((force = false) => {
    if (!accountId) return Promise.resolve()
    if (!force && inventoryRequest.current) return inventoryRequest.current
    const sequence = ++inventorySequence.current
    const session = apiClient.getSessionGeneration()
    const task = shunMasterApi.box().then(next => {
      if (sequence !== inventorySequence.current || session !== apiClient.getSessionGeneration()) return
      setBox(next)
      setBoxError('')
    }).catch(cause => {
      if (sequence !== inventorySequence.current || session !== apiClient.getSessionGeneration()) return
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) setBox(undefined)
      setBoxError(getUserFacingErrorMessage(cause, '百宝箱暂时无法加载。'))
    }).finally(() => { if (inventoryRequest.current === task) inventoryRequest.current = null })
    inventoryRequest.current = task
    return task
  }, [accountId])

  useFocusEffect(useCallback(() => {
    void refreshBox()
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') void refreshBox() })
    return () => { foreground.remove(); inventorySequence.current++; inventoryRequest.current = null }
  }, [refreshBox]))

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

  const fail = useCallback((cause: unknown) => {
    setError(getUserFacingErrorMessage(cause, cause instanceof Error ? cause.message : '请求失败，请重试。'))
  }, [])

  const refresh = useCallback(async () => {
    const current = ++statusSequence.current
    const session = apiClient.getSessionGeneration()
    const valid = () => current === statusSequence.current && session === apiClient.getSessionGeneration()
    try {
      const next = await shunMasterApi.status()
      if (!valid()) return undefined
      setStatus(next)
      return next
    } catch (cause) {
      if (valid()) { setStatus(undefined); fail(cause) }
      return undefined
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

  /**
   * Wake up exactly at the open/close boundary instead of polling.
   *
   * Both edges come from the server snapshot: `nextOpenAt` while resting, and
   * the configured close time (anchored to `serverNow`) while open. The timer is
   * re-armed after every refresh, so an admin editing the window is picked up by
   * the next focus/refresh without a redeploy.
   */
  useEffect(() => {
    const hours = status?.openHours
    const serverNow = Date.parse(status?.serverNow ?? '')
    if (!hours?.openHoursEnabled || !Number.isFinite(serverNow)) return
    const skew = serverNow - Date.now()
    const target = hours.open ? nextBeijingClock(serverNow, hours.closeTime)
      : hours.nextOpenAt ? Date.parse(hours.nextOpenAt) : nextBeijingClock(serverNow, hours.openTime)
    if (target === null || !Number.isFinite(target)) return
    const delay = Math.min(2_147_000_000, Math.max(1_000, target - (Date.now() + skew) + 1_000))
    const timer = setTimeout(() => { void refresh() }, delay)
    return () => clearTimeout(timer)
  }, [refresh, status?.openHours, status?.serverNow])

  useEffect(() => {
    if (record) { setSide(initialSide === 'out' ? 'out' : 'in'); setRange('all') }
  }, [initialSide, record])

  const perform = useCallback(async (action: () => Promise<void>) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch (cause) { fail(cause) }
    finally { locked.current = false; setBusy(false) }
  }, [fail])

  const openLetter = useCallback(async (id: string) => {
    setLetterError('')
    try { setLetter(await shunMasterApi.letter(id)) }
    catch (cause) { setLetterError(getUserFacingErrorMessage(cause, '这封信暂时无法打开。')) }
  }, [])

  const openCapture = useCallback(async (id: string) => {
    const response = await shunMasterApi.startCapture(id)
    if ('record' in response) { setCapture(undefined); setCaught(response.record); setCaptureStep('result'); return }
    setCapture({ id, data: response })
  }, [])

  // A letter notification opens the letter, never the suspect picker.
  useEffect(() => {
    if (record && letterParam && !requestedLetter.current) {
      requestedLetter.current = true
      void openLetter(record)
      return
    }
    if (record && captureLetterParam && !requestedCaptureLetter.current) {
      requestedCaptureLetter.current = true
      void perform(async () => {
        setCaptureLetterError('')
        try { setCaptureLetter(await shunMasterApi.captureLetter(record)) }
        catch (cause) { setCaptureLetterError(getUserFacingErrorMessage(cause, '这条留言暂时无法打开。')) }
      })
      return
    }
    if (requestedLetter.current || requestedCaptureLetter.current) return
    if (!record || side !== 'in' || busy || list?.focused?.id !== record || !list.focused.canCapture) return
    if (openedFromNotification.current === record) return
    openedFromNotification.current = record
    void perform(() => openCapture(record))
  }, [busy, captureLetterParam, letterParam, list?.focused, openCapture, openLetter, perform, record, side])

  // V6: the server owns the window. A missing `openHours` (pre-V6 service) is
  // treated as 全天开放 rather than closed, so the App never locks itself out.
  const openHours = status?.openHours
  const closed = Boolean(status?.enabled && openHours?.openHoursEnabled && !openHours.open)
  const rules = openHours
    ? [openHours.openHoursEnabled
      ? `顺大师每日开放时间为 ${openHours.label}（北京时间），非开放时间无法发起新的顺取，但仍可查看记录及进行抓捕调查。`
      : '顺大师当前全天开放，仍需遵守每日次数及其他玩法限制。', ...RULES]
    : RULES

  const canAttempt = intentReady && !itemIntent && (requestId !== null || Boolean(status?.enabled && status.remaining > 0 && !status.optedOut && !closed))

  function attempt(items?: AttackCode[], friendId?: string) {
    if (!canAttempt || !attemptKey) return
    void perform(async () => {
      const session = apiClient.getSessionGeneration()
      setTake(undefined)
      setCaught(undefined)
      setCapture(undefined)
      setCaptureStep('result')
      setTakeStep('result')
      setTakeMessage('')
      setNotice('')
      setError('')
      armOffset.value = withSequence(
        withTiming(-2, { duration: 95, reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 155, reduceMotion: ReduceMotion.System }),
      )
      const intent = pendingAttempt.current ?? { requestId: randomUUID(), items, friendId }
      await SecureStore.setItemAsync(attemptKey, JSON.stringify(intent))
      if (session !== apiClient.getSessionGeneration()) return
      pendingAttempt.current = intent
      setRequestId(intent.requestId)
      const clear = async () => {
        await SecureStore.deleteItemAsync(attemptKey)
        if (session !== apiClient.getSessionGeneration()) return
        pendingAttempt.current = null
        setRequestId(null)
      }
      try {
        const round = await shunMasterApi.attempt(intent.requestId, { items: intent.items, friendId: intent.friendId })
        await clear()
        if (session !== apiClient.getSessionGeneration()) return
        setBoxMode(undefined)
        setTake(round)
      } catch (cause) {
        if (session !== apiClient.getSessionGeneration()) return
        if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500 && cause.status !== 429 && cause.status !== 401 && cause.status !== 403) await clear()
        // A boundary crossing is a normal business rejection, not a failure:
        // re-sync the window, show the 早睡联盟 copy and never open the
        // success card. Nothing was settled, so the balance stays as it is.
        if (cause instanceof ApiError && cause.code === 'SHUN_CLOSED') {
          const next = await refresh()
          const hours = next?.openHours
          setError(hours?.openHoursEnabled ? closedMessage(hours.openTime) : SHUN_CLOSED_TITLE)
          return
        }
        throw cause
      } finally {
        if (session === apiClient.getSessionGeneration()) { void refresh(); void records(); void refreshBox(true) }
      }
    })
  }

  function submitItem(action: ShunItemAction, cancelCode?: 'DOUBLE_AMOUNT' | 'EXTRA_SUSPECT') {
    if (!itemKey || !intentReady || requestId) return
    if (itemIntent && (itemIntent.action !== action || itemIntent.cancelCode !== cancelCode)) {
      setError('请先重试上一笔道具请求。')
      return
    }
    void perform(async () => {
      const session = apiClient.getSessionGeneration()
      const intent = itemIntent ?? { id: randomUUID(), action, cancelCode }
      await SecureStore.setItemAsync(itemKey, JSON.stringify(intent))
      if (session !== apiClient.getSessionGeneration()) return
      setItemIntent(intent)
      setBoxFeedback('')
      try {
        const result = await shunMasterApi.useItem(action, intent.id, cancelCode)
        await SecureStore.deleteItemAsync(itemKey)
        if (session !== apiClient.getSessionGeneration()) return
        setItemIntent(undefined)
        const message = result.recovered !== undefined ? `已追回 ${result.recovered} 挂号费`
          : result.amount !== undefined ? `已反击，获得 ${result.amount} 挂号费`
          : result.receiver ? `礼物已送达 ${result.receiver.nickname}${result.rewardName ? ' · 回礼 ' + result.rewardName : ''}`
          : cancelCode ? '已取消预备' : '道具已使用'
        setBoxFeedback(message)
        setNotice(message)
      } catch (cause) {
        if (session !== apiClient.getSessionGeneration()) return
        if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500 && ![401, 403, 429].includes(cause.status)) {
          await SecureStore.deleteItemAsync(itemKey)
          if (session === apiClient.getSessionGeneration()) setItemIntent(undefined)
        }
        throw cause
      } finally {
        if (session === apiClient.getSessionGeneration()) await Promise.all([refresh(), records(), refreshBox(true)])
      }
    })
  }

  function closeTake() {
    const current = take
    if (takeStep === 'sending' || takeStep === 'animate' || busy) return
    if (!current) { setTake(undefined); return }
    if (takeStep === 'write') { setTakeStep('result'); setError(''); return }
    if (takeStep === 'result') {
      // "关闭" is the same decision as "不留言": the victim still gets the
      // ordinary notice, and the server sweep is the backstop if this fails.
      void perform(async () => {
        try { await shunMasterApi.notify(current.id) } catch (cause) {
          if (!(cause instanceof ApiError) || cause.code !== 'ALREADY_NOTIFIED') throw cause
        }
        setTake(undefined)
        setTakeStep('result')
        setTakeMessage('')
        setNotice('已发送被顺通知。')
        void refresh(); void records()
      })
      return
    }
    setTake(undefined)
    setTakeStep('result')
    setTakeMessage('')
  }

  function sendTakeLetter() {
    const current = take
    if (!current || takeStep === 'sending' || takeStep === 'animate' || busy) return
    const content = takeMessage.trim()
    if (!content) { setError('留言内容不能为空。'); return }
    if (letterLength(content) > SHUN_LETTER_MAX_LENGTH) { setError(`留言最多 ${SHUN_LETTER_MAX_LENGTH} 个字符。`); return }
    setTakeStep('sending')
    setError('')
    void perform(async () => {
      try {
        const outcome = await shunMasterApi.sendLetter(current.id, content)
        if (outcome.status !== 'SENT_LETTER') throw new ApiError(409, 'ALREADY_NOTIFIED', '本次通知已发送，无法再补充匿名留言。')
        setTakeStep('animate')
        void refresh(); void records()
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === 'ALREADY_NOTIFIED') {
          setTakeStep('expired')
          fail(cause)
          void refresh(); void records()
          return
        }
        setTakeStep('write')
        throw cause
      }
    })
  }

  function guess(uid: number) {
    if (!capture) return
    const { id, data } = capture
    void perform(async () => {
      try {
        const response = await shunMasterApi.guess(id, uid, data.mode)
        setCapture(undefined)
        setCaught(response.record)
        setCaptureStep('result')
        setCaptureMessage('')
        void refresh(); void records()
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === 'MODE_CHANGED') await openCapture(id)
        throw cause
      }
    })
  }

  function closeCaught() {
    const current = caught
    if (captureStep === 'sending' || captureStep === 'animate' || busy) return
    if (!current) { setCaught(undefined); return }
    if (captureStep === 'write') { setCaptureStep('result'); setError(''); return }
    if (captureStep === 'result' && current.result === 'SUCCESS') {
      void perform(async () => {
        try { await shunMasterApi.captureNotify(current.id) } catch (cause) {
          if (!(cause instanceof ApiError) || cause.code !== 'ALREADY_NOTIFIED') throw cause
        }
        setCaught(undefined)
        setCaptureStep('result')
        setCaptureMessage('')
        setNotice('已发送被抓通知。')
        void refresh(); void records()
      })
      return
    }
    setCaught(undefined)
    setCaptureStep('result')
    setCaptureMessage('')
  }

  function sendCaptureLetter() {
    const current = caught
    if (!current || captureStep === 'sending' || captureStep === 'animate' || busy) return
    const content = captureMessage.trim()
    if (!content) { setError('留言内容不能为空。'); return }
    if (letterLength(content) > SHUN_LETTER_MAX_LENGTH) { setError(`留言最多 ${SHUN_LETTER_MAX_LENGTH} 个字符。`); return }
    setCaptureStep('sending')
    setError('')
    void perform(async () => {
      try {
        const outcome = await shunMasterApi.sendCaptureLetter(current.id, content)
        if (outcome.status !== 'SENT_LETTER') throw new ApiError(409, 'ALREADY_NOTIFIED', '抓捕通知已发送，无法再补充留言。')
        setCaptureStep('animate')
        void refresh(); void records()
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === 'ALREADY_NOTIFIED') {
          setCaptureStep('expired')
          fail(cause)
          void refresh(); void records()
          return
        }
        setCaptureStep('write')
        throw cause
      }
    })
  }

  function confirmOptOut() {
    if (!optOutAck || busy) return
    void perform(async () => {
      const response = await shunMasterApi.optOut()
      if (!response.optedOut) throw new Error('退出未生效，请稍后重试。')
      setOptOutOpen(false)
      setOptOutAck(false)
      setNotice('你已永久退出顺大师')
      await refresh()
    })
  }

  const rows = list?.focused && !list.records.some(row => row.id === list.focused?.id) ? [list.focused, ...list.records] : (list?.records ?? [])

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <Stack.Screen options={{ title: '顺大师', headerShown: true }} />
      <FlatList<Round>
        data={rows}
        keyExtractor={row => row.id}
        contentContainerStyle={styles.listContent}
        refreshing={loading && !list}
        onRefresh={() => { void refresh(); void records() }}
        ListHeaderComponent={<View style={styles.header}>
          <Animated.View entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)} style={styles.hero}>
            <View style={styles.heroTop}>
              <SvgXml xml={logo.replace('#171717', theme.colors.text)} width={30} height={30} />
              <Text style={[styles.heroTitle, { color: theme.colors.text }]}>顺大师</Text>
            </View>
            <View style={styles.art}>
              <Animated.View style={[StyleSheet.absoluteFill, armsStyle]}>
                <SvgXml xml={armArt.replace('currentColor', theme.colors.text)} width="100%" height={168} />
              </Animated.View>
              <SvgXml
                xml={bodyArt.replace('currentColor', theme.colors.text).replaceAll('var(--shun-surface)', theme.colors.surface)}
                width="100%"
                height={168}
              />
            </View>
            <View style={[styles.stats, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}>
              <Stat label="我的挂号费" value={displayBalance ?? status?.balance} />
              <Stat label="今日剩余" value={status?.remaining} />
              <Stat label="今日被顺" value={status?.received} />
            </View>
            {status && (status.heldBalance ?? 0) > 0 ? <Text style={[styles.notice, { color: theme.colors.textMuted }]}>冻结 {status.heldBalance} · 总资产 {status.balance + (status.heldBalance ?? 0)}</Text> : null}
            {status?.optedOut ? <Text style={[styles.notice, { color: theme.colors.textMuted }]}>你已永久退出顺大师，无法重新加入。</Text> : null}
            {status && !status.enabled && !status.optedOut ? <Text style={[styles.notice, { color: theme.colors.textMuted }]}>顺大师暂未开放，敬请期待。</Text> : null}
            {closed && openHours ? (
              <View style={[styles.closedCard, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}>
                <Text style={[styles.closedTitle, { color: theme.colors.text }]}>{SHUN_CLOSED_TITLE}</Text>
                <Text style={[styles.closedHint, { color: theme.colors.text }]}>{openHint(openHours.openTime)}</Text>
                <Text style={[styles.closedMeta, { color: theme.colors.textMuted }]}>{`每日开放时间：${openHours.label}`}</Text>
              </View>
            ) : null}
            {notice ? <Text style={[styles.notice, { color: theme.colors.success }]}>{notice}</Text> : null}
            <PrimaryButton
              title={busy ? '处理中…' : requestId ? '重试顺取' : status?.optedOut ? '已退出顺大师' : closed ? '休息中 💤' : status && status.remaining <= 0 ? '今日次数已用完' : '顺一手'}
              onPress={() => {
                if (!requestId && box?.enabled && box.attackCombos?.length && box.items.some(item => item.enabled && ['TARGET_FRIEND', 'DOUBLE_AMOUNT', 'EXTRA_SUSPECT'].includes(item.code) && item.available + item.pending > 0)) {
                  setError(''); setBoxFeedback(''); setBoxMode('attack')
                } else attempt()
              }}
              disabled={busy || !canAttempt}
            />
            <SecondaryButton title={box?.enabled ? `百宝箱 · ${box.total} 件` : '百宝箱'} onPress={() => {
              setError(''); setBoxFeedback(''); setBoxMode('box'); void refreshBox()
            }} disabled={busy} />
            {itemIntent ? <SecondaryButton title="重试上一笔道具请求" disabled={busy}
              onPress={() => submitItem(itemIntent.action, itemIntent.cancelCode)} /> : null}
          </Animated.View>

          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}

          <Segmented
            value={side}
            options={[{ value: 'out', label: '我顺了谁' }, { value: 'in', label: '谁顺了我' }]}
            onChange={value => setSide(value as 'in' | 'out')}
          />
          <Segmented value={range} options={ranges.map(([value, label]) => ({ value, label }))} onChange={value => setRange(value as ShunRange)} />
          {range === 'date' ? (
            <TextInput
              accessibilityLabel="北京时间日期"
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.colors.textMuted}
              value={dateKey}
              onChangeText={setDateKey}
              maxLength={10}
              style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
            />
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: rulesOpen }}
            onPress={() => setRulesOpen(value => !value)}
            style={({ pressed }) => [styles.rulesToggle, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface, opacity: pressed ? 0.75 : 1 }]}
          >
            <Text style={[styles.rulesTitle, { color: theme.colors.text }]}>玩法说明</Text>
            <Text style={[styles.rulesChevron, { color: theme.colors.textMuted }]}>{rulesOpen ? '收起' : '展开'}</Text>
          </Pressable>
          {rulesOpen ? <View style={styles.rules}>
            {rules.map(rule => <Text key={rule} style={[styles.rulesText, { color: theme.colors.textMuted }]}>{rule}</Text>)}
            <View style={[styles.optOutArea, { borderTopColor: theme.colors.border }]}>
              {status?.optedOut
                ? <Text style={[styles.rulesText, { color: theme.colors.textMuted }]}>你已永久退出顺大师，无法重新加入。</Text>
                : <>
                  <Text style={[styles.optOutLead, { color: theme.colors.text }]}>不想参与顺大师？</Text>
                  <Text style={[styles.rulesText, { color: theme.colors.textMuted }]}>你可以选择永久退出，退出后无法重新加入。</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => { setOptOutAck(false); setOptOutOpen(true) }}
                    style={styles.optOutLink}
                  >
                    <Text style={[styles.optOutLinkText, { color: theme.colors.textMuted }]}>永久退出顺大师</Text>
                  </Pressable>
                </>}
            </View>
            <Pressable accessibilityRole="button" onPress={() => router.push('/badges')} style={styles.badgeLink}>
              <Text style={[styles.badgeLinkText, { color: theme.colors.accent }]}>查看我的顺大师勋章进度 ›</Text>
            </Pressable>
          </View> : null}
        </View>}
        ListEmptyComponent={!loading ? <Text style={[styles.empty, { color: theme.colors.textMuted }]}>暂无记录</Text> : null}
        renderItem={({ item }) => (
          <View style={[styles.row, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>
              {`${item.person?.nickname || '神秘 EF'} · ${item.amount} 挂号费`}
            </Text>
            <Text style={[styles.rowMeta, { color: theme.colors.textMuted }]}>{timeLabel(item.createdAt)}</Text>
            {item.usedItems?.length ? <Text style={[styles.rowMeta, { color: theme.colors.accent }]}>{item.usedItems.map(effect => effect.name).join(' + ')}</Text> : null}
            {item.itemOutcomes?.map(effect => <Text key={effect.code} style={[styles.rowMeta, { color: theme.colors.accent }]}>
              {effect.code === 'RETRY_CAPTURE' ? '时光倒流追回' : '最佳损友反击'} {effect.amount} 挂号费
            </Text>)}
            {side === 'in' && box?.enabled ? box.items.filter(stock => stock.enabled && stock.available > 0 &&
              (stock.code === 'RETRY_CAPTURE' && item.result === 'FAILED' && item.recovered === 0 && !item.itemOutcomes?.some(effect => effect.code === stock.code)
              || stock.code === 'REVENGE' && (item.result === 'SUCCESS' || item.itemOutcomes?.some(effect => effect.code === 'RETRY_CAPTURE')) && !item.itemOutcomes?.some(effect => effect.code === stock.code)))
              .map(stock => <SecondaryButton key={stock.code} disabled={busy} title={'使用' + stock.name}
                onPress={() => Alert.alert(stock.name, `消耗 1 件。\n${stock.description}`, [{ text: '取消', style: 'cancel' },
                  { text: '确认使用', onPress: () => submitItem(`capture/${item.id}/${stock.code === 'RETRY_CAPTURE' ? 'retry-item' : 'revenge-item'}`) }])} />) : null}
            {item.result ? (
              <Text style={[styles.rowMeta, { color: item.result === 'SUCCESS' ? theme.colors.success : theme.colors.textMuted }]}>
                {item.result === 'SUCCESS' ? `已追回 ${item.recovered} 挂号费` : '抓捕未成功'}
              </Text>
            ) : null}
            {side === 'out' && item.bonusAwarded > 0 ? (
              <Text style={[styles.rowMeta, { color: theme.colors.accent }]}>额外奖励 {item.bonusAwarded} 挂号费</Text>
            ) : null}
            {side === 'in' && item.hasLetter ? (
              <SecondaryButton title="查看神秘来信" onPress={() => void perform(() => openLetter(item.id))} />
            ) : null}
            {item.hasCaptureLetter ? (
              <SecondaryButton
                title="查看我的留言"
                onPress={() => void perform(async () => {
                  setCaptureLetterError('')
                  try { setCaptureLetter(await shunMasterApi.captureLetter(item.id)) }
                  catch (cause) { setCaptureLetterError(getUserFacingErrorMessage(cause, '这条留言暂时无法打开。')) }
                })}
              />
            ) : null}
            {side === 'in' && item.canCapture ? <SecondaryButton title="前往调查" onPress={() => void perform(() => openCapture(item.id))} /> : null}
          </View>
        )}
        ListFooterComponent={list?.nextCursor ? (
          <SecondaryButton title={loading ? '加载中…' : '加载更多'} onPress={() => { void records(list) }} disabled={loading} />
        ) : null}
      />

      {boxMode ? <ShunTreasureBox key={boxMode} box={box} mode={boxMode} busy={busy} error={error || boxError} feedback={boxFeedback}
        canTake={canAttempt && !requestId} retryTake={Boolean(requestId)} onClose={() => { setBoxMode(undefined); void refreshBox() }} onRefresh={refreshBox}
        retryItem={itemIntent ? () => submitItem(itemIntent.action, itemIntent.cancelCode) : undefined}
        onAttack={attempt} onUse={submitItem}
        onRecords={() => { setSide('in'); setRange('all'); setBoxMode(undefined) }} /> : null}
      <Modal transparent visible={Boolean(take)} animationType="fade" onRequestClose={closeTake}>
        <View style={styles.modalRoot}>
          {takeStep === 'animate' ? (
            <ShunLetterSendAnimation
              visible
              message={takeMessage}
              caption="匿名留言"
              onDone={() => {
                setTakeStep('delivered')
                setTakeMessage('')
                setNotice('留言已送达！')
                void refresh(); void records()
              }}
            />
          ) : (
            <Animated.View entering={ZoomIn.duration(200).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              {takeStep === 'result' && take ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>顺走啦！</Text>
                <Text style={[styles.cardBody, { color: theme.colors.text }]}>{take.person?.nickname || '幸运 EF'} · 获得 {take.amount} 挂号费</Text>
                {take.usedItems?.length ? <Text style={[styles.cardMeta, { color: theme.colors.accent }]}>{take.usedItems.map(item => item.name).join(' + ')}</Text> : null}
                {take.person ? <Text style={[styles.cardMeta, { color: theme.colors.textMuted }]}>UID {take.person.uid}</Text> : null}
                <PrimaryButton title="给 TA 留句话" onPress={() => { setTakeStep('write'); setError('') }} />
                <SecondaryButton title="不留言" onPress={closeTake} disabled={busy} />
              </> : null}
              {takeStep === 'write' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>给 TA 留句话</Text>
                <Text style={[styles.cardMeta, { color: theme.colors.textMuted }]}>匿名送达，TA 不会知道是你，最多 {SHUN_LETTER_MAX_LENGTH} 个字。</Text>
                <TextInput
                  accessibilityLabel="匿名留言"
                  multiline
                  maxLength={SHUN_LETTER_MAX_LENGTH}
                  value={takeMessage}
                  onChangeText={setTakeMessage}
                  placeholder="想对 TA 说什么？"
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.letterInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted }]}
                />
                <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{letterLength(takeMessage)}/{SHUN_LETTER_MAX_LENGTH}</Text>
                {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
                <PrimaryButton title="寄出" onPress={sendTakeLetter} disabled={busy || !takeMessage.trim()} />
                <SecondaryButton title="返回" onPress={() => { setTakeStep('result'); setError('') }} disabled={busy} />
                <SecondaryButton title="不留言" onPress={closeTake} disabled={busy} />
              </> : null}
              {takeStep === 'sending' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>正在寄出…</Text>
                <ActivityIndicator color={theme.colors.accent} style={styles.inlineLoader} />
              </> : null}
              {takeStep === 'expired' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>本次通知已发送</Text>
                <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>{error || '本次通知已发送，无法再补充匿名留言。'}</Text>
                <PrimaryButton title="完成" onPress={() => { setTake(undefined); setTakeStep('result'); setError('') }} />
              </> : null}
              {takeStep === 'delivered' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>留言已送达！</Text>
                <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>TA 会收到一封来自神秘 EF 的信。</Text>
                <PrimaryButton title="完成" onPress={() => { setTake(undefined); setTakeStep('result') }} />
              </> : null}
            </Animated.View>
          )}
        </View>
      </Modal>

      <Modal transparent visible={Boolean(capture || caught)} animationType="fade" onRequestClose={() => {
        if (busy || captureStep === 'animate') return
        setCapture(undefined)
        if (captureStep === 'write' || captureStep === 'sending') { setCaptureStep('result'); return }
        closeCaught()
      }}>
        <View style={styles.modalRoot}>
          {captureStep === 'animate' ? (
            <ShunLetterSendAnimation
              visible
              message={captureMessage}
              caption="反击留言"
              onDone={() => {
                setCaptureStep('delivered')
                setCaptureMessage('')
                setNotice('留言已送达！')
                void refresh(); void records()
              }}
            />
          ) : (
            <Animated.View entering={ZoomIn.duration(200).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              {capture ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>{`调查 · ${capture.data.mode} 选一`}</Text>
                <Text style={[styles.cardMeta, { color: theme.colors.textMuted }]}>候选人由系统随机给出，猜中即可追回挂号费。</Text>
                {capture.data.candidates.map(person => (
                  <PrimaryButton key={person.uid} title={person.nickname} candidateAvatar={{ uid: person.uid, uri: person.avatarUrl }} onPress={() => guess(person.uid)} disabled={busy} />
                ))}
                {busy ? <ActivityIndicator color={theme.colors.accent} style={styles.inlineLoader} /> : null}
                {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
                <SecondaryButton title="关闭" onPress={() => { setCapture(undefined); setError('') }} disabled={busy} />
              </> : null}
              {!capture && caught && captureStep === 'result' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>{caught.result === 'SUCCESS' ? '抓到你啦！' : '这次没抓到'}</Text>
                {caught.result === 'SUCCESS' ? <>
                  <Text style={[styles.cardBody, { color: theme.colors.text }]}>{caught.person?.nickname || '对方'} · 追回 {caught.recovered} 挂号费</Text>
                  {caught.bonusAwarded > 0 ? (
                    <Animated.View entering={ZoomIn.duration(220).reduceMotion(ReduceMotion.System)} style={[styles.bonus, { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent }]}>
                      <Text style={[styles.bonusTitle, { color: theme.colors.accent }]}>意外惊喜！🎉</Text>
                      <Text style={[styles.bonusBody, { color: theme.colors.text }]}>额外获得 {caught.bonusAwarded} 挂号费！</Text>
                      <Text style={[styles.cardMeta, { color: theme.colors.textMuted }]}>本次共获得 {caught.recovered + caught.bonusAwarded} 挂号费</Text>
                    </Animated.View>
                  ) : null}
                  <PrimaryButton title="给 TA 留句话" onPress={() => { setCaptureStep('write'); setError('') }} />
                  <SecondaryButton title="不留言" onPress={closeCaught} disabled={busy} />
                </> : <>
                  <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>本次抓捕未成功，无法追回挂号费。</Text>
                  <PrimaryButton title="完成" onPress={closeCaught} disabled={busy} />
                </>}
              </> : null}
              {!capture && caught && captureStep === 'write' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>给 TA 留句话</Text>
                <Text style={[styles.cardMeta, { color: theme.colors.textMuted }]}>TA 已经知道是你抓到的，留言最多 {SHUN_LETTER_MAX_LENGTH} 个字。</Text>
                <TextInput
                  accessibilityLabel="反击留言"
                  multiline
                  maxLength={SHUN_LETTER_MAX_LENGTH}
                  value={captureMessage}
                  onChangeText={setCaptureMessage}
                  placeholder="抓到你啦！有什么想对 TA 说的？"
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.letterInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted }]}
                />
                <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{letterLength(captureMessage)}/{SHUN_LETTER_MAX_LENGTH}</Text>
                {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
                <PrimaryButton title="寄出" onPress={sendCaptureLetter} disabled={busy || !captureMessage.trim()} />
                <SecondaryButton title="返回" onPress={() => { setCaptureStep('result'); setError('') }} disabled={busy} />
                <SecondaryButton title="不留言" onPress={closeCaught} disabled={busy} />
              </> : null}
              {!capture && caught && captureStep === 'sending' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>正在寄出…</Text>
                <ActivityIndicator color={theme.colors.accent} style={styles.inlineLoader} />
              </> : null}
              {!capture && captureStep === 'expired' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>抓捕通知已发送</Text>
                <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>{error || '抓捕通知已发送，无法再补充留言。'}</Text>
                <PrimaryButton title="完成" onPress={() => { setCaught(undefined); setCaptureStep('result'); setError('') }} />
              </> : null}
              {!capture && caught && captureStep === 'delivered' ? <>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>留言已送达！</Text>
                <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>TA 会收到你的反击留言。</Text>
                <PrimaryButton title="完成" onPress={() => { setCaught(undefined); setCaptureStep('result') }} />
              </> : null}
            </Animated.View>
          )}
        </View>
      </Modal>

      <Modal transparent visible={Boolean(letter) || Boolean(letterError)} animationType="fade" onRequestClose={() => { setLetter(undefined); setLetterError('') }}>
        <View style={styles.modalRoot}>
          <Animated.View entering={ZoomIn.duration(180).reduceMotion(ReduceMotion.System)} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            {letter ? <>
              <Text style={[styles.cardTitle, { color: theme.colors.text }]}>一封来自神秘 EF 的信</Text>
              <View style={[styles.letterPaper, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}>
                <Text style={[styles.letterBody, { color: theme.colors.text }]}>{letter.content}</Text>
                <Text style={[styles.cardMeta, { color: theme.colors.textMuted }]}>—— 一位神秘的 EF</Text>
              </View>
              {letter.result ? (
                <Text style={[styles.cardBody, { color: letter.result.outcome === 'SUCCESS' ? theme.colors.success : theme.colors.textMuted }]}>
                  {letter.result.outcome === 'SUCCESS'
                    ? `已抓到 ${letter.result.person?.nickname || '对方'}，追回 ${letter.result.recovered} 挂号费`
                    : '本次抓捕未成功'}
                </Text>
              ) : <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>寄信人仍藏在候选人之中。</Text>}
              {letter.capturable
                ? <PrimaryButton title="立即调查" onPress={() => { setLetter(undefined); void perform(() => openCapture(letter.roundId)) }} disabled={busy} />
                : <SecondaryButton title="收下这封信" onPress={() => setLetter(undefined)} />}
            </> : <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>{letterError}</Text>}
          </Animated.View>
        </View>
      </Modal>

      <Modal transparent visible={Boolean(captureLetter) || Boolean(captureLetterError)} animationType="fade" onRequestClose={() => { setCaptureLetter(undefined); setCaptureLetterError('') }}>
        <View style={styles.modalRoot}>
          <Animated.View entering={ZoomIn.duration(180).reduceMotion(ReduceMotion.System)} style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            {captureLetter ? <>
              <Text style={[styles.cardTitle, { color: theme.colors.text }]}>抓获你的这位 EF 留言了</Text>
              <Text style={[styles.cardMeta, { color: theme.colors.textMuted }]}>
                {captureLetter.person ? `${captureLetter.person.nickname} · UID ${captureLetter.person.uid}` : '一位 EF'}
              </Text>
              <View style={[styles.letterPaper, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}>
                <Text style={[styles.letterBody, { color: theme.colors.text }]}>{captureLetter.content}</Text>
              </View>
              <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>
                你顺走的 {captureLetter.recovered} 挂号费已被追回{captureLetter.bonus > 0 ? `，对方还额外获得 ${captureLetter.bonus} 挂号费` : ''}。
              </Text>
              <PrimaryButton title="查看调查结果" onPress={() => { const id = captureLetter.roundId; setCaptureLetter(undefined); void perform(() => openCapture(id)) }} disabled={busy} />
              <SecondaryButton title="收下这封信" onPress={() => setCaptureLetter(undefined)} />
            </> : <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>{captureLetterError}</Text>}
          </Animated.View>
        </View>
      </Modal>

      <Modal transparent visible={optOutOpen} animationType="fade" onRequestClose={() => setOptOutOpen(false)}>
        <View style={styles.modalRoot}>
          <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <Text style={[styles.cardTitle, { color: theme.colors.text }]}>确定永久退出顺大师？</Text>
            <Text style={[styles.cardBody, { color: theme.colors.textMuted }]}>退出后，你将无法再顺取其他 EF 的挂号费，也不会再被其他 EF 顺取。退出前的游戏记录、勋章和调查权益都会保留。</Text>
            <Text style={[styles.cardBody, { color: theme.colors.danger }]}>此操作永久生效，确认后无法重新加入。</Text>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: optOutAck }}
              onPress={() => setOptOutAck(value => !value)}
              style={styles.checkboxRow}
            >
              <View style={[styles.checkbox, { borderColor: optOutAck ? theme.colors.accent : theme.colors.border, backgroundColor: optOutAck ? theme.colors.accent : 'transparent' }]}>
                {optOutAck ? <Text style={[styles.checkmark, { color: theme.colors.surface }]}>✓</Text> : null}
              </View>
              <Text style={[styles.checkboxLabel, { color: theme.colors.text }]}>我已了解，永久退出后无法重新加入。</Text>
            </Pressable>
            <PrimaryButton title={busy ? '处理中…' : '确认永久退出'} onPress={confirmOptOut} disabled={!optOutAck || busy} />
            <SecondaryButton title="取消" onPress={() => setOptOutOpen(false)} disabled={busy} />
          </View>
        </View>
      </Modal>
    </View>
  )
}

function Stat({ label, value }: { label: string; value?: number }) {
  const theme = useAppTheme()
  return <View style={styles.stat}>
    <Text style={[styles.statValue, { color: theme.colors.text }]}>{value ?? '—'}</Text>
    <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>{label}</Text>
  </View>
}

function PrimaryButton({ title, onPress, disabled = false, candidateAvatar }: {
  title: string; onPress: () => void; disabled?: boolean; candidateAvatar?: { uid: number; uri: string | null }
}) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.primary, { backgroundColor: theme.colors.accent, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }]}>
    {candidateAvatar ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Avatar key={candidateAvatar.uid} uid={candidateAvatar.uid} uri={candidateAvatar.uri} label={title} size={30} />
      <Text style={[styles.primaryText, { color: theme.colors.surface }]}>{title}</Text>
    </View> : <Text style={[styles.primaryText, { color: theme.colors.surface }]}>{title}</Text>}
  </Pressable>
}

function SecondaryButton({ title, onPress, disabled = false }: { title: string; onPress: () => void; disabled?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.secondary, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }]}>
    <Text style={[styles.secondaryText, { color: theme.colors.text }]}>{title}</Text>
  </Pressable>
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  const theme = useAppTheme()
  return <View style={styles.segments}>{options.map(option => {
    const active = option.value === value
    return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onChange(option.value)}
      style={[styles.segment, { backgroundColor: active ? theme.colors.accent : theme.colors.surface, borderColor: active ? theme.colors.accent : theme.colors.border }]}>
      <Text style={[styles.segmentText, { color: active ? theme.colors.surface : theme.colors.textMuted }]}>{option.label}</Text>
    </Pressable>
  })}</View>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listContent: { padding: 12, paddingBottom: 36, gap: 8 },
  header: { gap: 8 },
  hero: { gap: 7 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  art: { height: 136 },
  stats: { flexDirection: 'row', borderWidth: 1, borderRadius: 9, paddingVertical: 8 },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  statValue: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 12 },
  notice: { fontSize: 13, lineHeight: 19 },
  closedCard: { gap: 4, padding: 10, borderWidth: 1, borderRadius: 9 },
  closedTitle: { fontSize: 15, fontWeight: '800', lineHeight: 22 },
  closedHint: { fontSize: 14, lineHeight: 20 },
  closedMeta: { fontSize: 13, lineHeight: 19 },
  error: { fontSize: 13, lineHeight: 19 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  rulesToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, minHeight: 48 },
  rulesTitle: { fontSize: 15, fontWeight: '700' },
  rulesChevron: { fontSize: 13 },
  rules: { gap: 6, paddingHorizontal: 4 },
  rulesText: { fontSize: 13, lineHeight: 20 },
  optOutArea: { borderTopWidth: 1, paddingTop: 14, marginTop: 4, gap: 6 },
  optOutLead: { fontSize: 14, fontWeight: '700' },
  optOutLink: { minHeight: 48, justifyContent: 'center' },
  optOutLinkText: { fontSize: 13, textDecorationLine: 'underline' },
  badgeLink: { minHeight: 44, justifyContent: 'center' },
  badgeLinkText: { fontSize: 14, fontWeight: '700' },
  empty: { textAlign: 'center', fontSize: 14, paddingVertical: 24 },
  row: { gap: 5, padding: 10, borderWidth: 1, borderRadius: 9 },
  rowTitle: { fontSize: 16, fontWeight: '700' },
  rowMeta: { fontSize: 13 },
  modalRoot: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.35)' },
  card: { gap: 12, padding: 20, borderWidth: 1, borderRadius: 16 },
  cardTitle: { fontSize: 22, fontWeight: '800' },
  cardBody: { fontSize: 15, lineHeight: 22 },
  cardMeta: { fontSize: 13, lineHeight: 19 },
  letterInput: { minHeight: 108, borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  counter: { fontSize: 12, textAlign: 'right' },
  inlineLoader: { marginVertical: 8 },
  bonus: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  bonusTitle: { fontSize: 16, fontWeight: '800' },
  bonusBody: { fontSize: 15, fontWeight: '700' },
  letterPaper: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 8 },
  letterBody: { fontSize: 15, lineHeight: 24 },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  checkbox: { width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkmark: { fontSize: 14, fontWeight: '900' },
  checkboxLabel: { flex: 1, fontSize: 14, lineHeight: 20 },
  primary: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryText: { fontSize: 16, fontWeight: '700' },
  secondary: { minHeight: 48, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  secondaryText: { fontSize: 15, fontWeight: '600' },
  segments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segment: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 13, fontWeight: '700' },
})
