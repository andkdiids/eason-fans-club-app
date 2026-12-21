import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Image,
  Animated,
  AppState,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Stack, useFocusEffect } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import * as Clipboard from 'expo-clipboard'
import * as SecureStore from 'expo-secure-store'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '@/src/auth/AuthProvider'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { Avatar } from '@/src/components/Avatar'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'
import {
  attemptScope,
  blockReason,
  busyMessage,
  claimBody,
  combined,
  confirmed,
  endpoint,
  isLucky,
  mergePage,
  rewardLines,
  states,
  type Details,
  type Packet,
  type Receipt,
} from '@/src/lib/password-packet'

const auth = { authenticated: true }
const date = (value: string) =>
  new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
const checkMessage = '领取结果待确认，请先查询到账状态'
const palette: Record<string, string> = { VERMILION: '#BC3328', WINE: '#831F39', CHAMPAGNE: '#956129' }
function Button({
  label,
  onPress,
  disabled = false,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.button, { opacity: disabled || pressed ? 0.6 : 1 }]}
    >
      <Text style={s.label}>{label}</Text>
    </Pressable>
  )
}
function Result({ row }: { row: Receipt }) {
  const reward = row.reward ?? row.rewardSnapshot
  return (
    <View style={s.result}>
      {confirmed(row) ? (
        <>
          {reward?.type === combined && reward.lucky && <Text style={s.gold}>手气王</Text>}
          <Text style={s.label}>{rewardLines(row)}</Text>
        </>
      ) : (
        <Text style={s.label}>{row.status === 'IN_HISTORY' ? '请在领取记录中查看' : '到账确认中'}</Text>
      )}
      <Text style={s.time}>{date(row.createdAt)}</Text>
    </View>
  )
}
export default function PasswordPacket() {
  const { user } = useAuth()
  const { colors } = useAppTheme()
  return (
    <>
      <Stack.Screen options={{ title: '口令红包', headerShown: true }} />
      {user ? (
        <PacketScreen key={user.id} uid={user.id} />
      ) : (
        <Text style={{ color: colors.text, padding: 24 }}>请先登录后领取红包</Text>
      )}
    </>
  )
}
function PacketScreen({ uid }: { uid: string }) {
  const { colors } = useAppTheme()
  const insets = useSafeAreaInsets()
  const [password, setPassword] = useState('')
  const [packet, setPacket] = useState<Packet>()
  const [history, setHistory] = useState<Receipt[]>([])
  const [details, setDetails] = useState<Details>()
  const [owned, setOwned] = useState<Receipt>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const lock = useRef(false)
  const lastOpen = useRef('')
  const live = useRef(false)
  const scroll = useRef<ScrollView>(null)
  const [reveal] = useState(() => new Animated.Value(1))
  const [flap] = useState(() => new Animated.Value(1))
  const animate = useCallback(() => {
    reveal.setValue(0)
    Animated.spring(reveal, { toValue: 1, useNativeDriver: true, overshootClamping: true }).start()
  }, [reveal])
  const run = useCallback(async (label: string, fn: (valid: () => boolean) => Promise<void>) => {
    if (lock.current || !live.current) return
    lock.current = true
    const session = apiClient.getSessionGeneration()
    const valid = () => live.current && session === apiClient.getSessionGeneration()
    setBusy(label)
    setError('')
    try {
      await fn(valid)
    } catch (e) {
      if (valid()) {
        scroll.current?.scrollTo({ y: 0, animated: false })
        setError(
          e instanceof ApiError && (e.status === 429 || e.status >= 500)
            ? busyMessage
            : getUserFacingErrorMessage(e, '网络连接异常，请稍后重试'),
        )
      }
    } finally {
      lock.current = false
      if (live.current) setBusy('')
    }
  }, [])
  const refreshHistory = useCallback(
    () =>
      run('记录', async (valid) => {
        const data = await apiClient.get<{ records: Receipt[] }>(endpoint, auth)
        if (valid() && Array.isArray(data?.records)) setHistory(data.records)
      }),
    [run],
  )
  const lookup = useCallback(
    (current?: Packet, submitted?: string) =>
      run('查询', async (valid) => {
        Keyboard.dismiss()
        // Android can deliver IME submit before the last onChangeText render.
        const value = (submitted ?? password).trim()
        if (submitted !== undefined) setPassword(value)
        if (!value) {
          setError('请输入红包口令')
          return
        }
        if (current && current.rewardMode === combined) {
          const key = await SecureStore.getItemAsync(attemptScope(uid, current))
          if (!valid()) return
          if (key) {
            const data = await apiClient.post<{ receipt: Receipt | null }>(
              endpoint,
              { ...claimBody(current, value, key), action: 'COMBINED_STATUS' },
              auth,
            )
            if (!valid()) return
            if (data.receipt) {
              if (!confirmed(data.receipt, current.id, combined)) {
                setPending(true)
                setError(checkMessage)
                return
              }
              const row = data.receipt
              setPacket({
                ...current,
                status: row.packetStatus ?? current.status,
                remaining: row.remaining ?? current.remaining,
                recipients: row.recipients ?? current.recipients,
                mine: [row, ...current.mine.filter((r) => r.id !== row.id)],
              })
              lastOpen.current = ''
              setPending(false)
              return
            }
          }
        }
        const p = await apiClient.post<Packet>(endpoint, { action: 'LOOKUP', password: value }, auth)
        if (!valid()) return
        if (!p?.id || !Array.isArray(p.mine) || !Number.isSafeInteger(p.perUser) || p.perUser < 1) {
          setError('活动信息暂不可用')
          return
        }
        if (current && p.id !== current.id) {
          setError('口令对应活动已变化，请返回查看领取记录')
          return
        }
        lastOpen.current = ''
        setPacket(p)
        setPending(false)
        if (!current) animate()
      }),
    [animate, password, run, uid],
  )
  const refresh = useRef(() => {})
  useEffect(() => {
    refresh.current = () => {
      if (!details) {
        if (packet) void lookup(packet)
        else void refreshHistory()
      }
    }
  }, [details, lookup, packet, refreshHistory])
  useFocusEffect(
    useCallback(() => {
      live.current = true
      refresh.current()
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh.current()
      })
      return () => {
        live.current = false
        sub.remove()
        reveal.stopAnimation()
        flap.stopAnimation()
      }
    }, [flap, reveal]),
  )
  const close = useCallback(() => {
    if (lock.current) return false
    if (details) {
      setDetails(undefined)
      setOwned(undefined)
    } else if (packet) {
      setPacket(undefined)
      setPassword('')
      setPending(false)
      void refreshHistory()
    } else return false
    setError('')
    scroll.current?.scrollTo({ y: 0, animated: false })
    return true
  }, [details, packet, refreshHistory])
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', close)
    return () => sub.remove()
  }, [close])
  function open(p: Packet) {
    if (lock.current || pending || blockReason(p) || lastOpen.current === attemptScope(uid, p)) return
    lastOpen.current = attemptScope(uid, p)
    void run('领取', async (valid) => {
      const scope = attemptScope(uid, p)
      setPending(true)
      const saved = await SecureStore.getItemAsync(scope)
      if (!valid()) return
      const key = saved || randomUUID()
      if (!saved) await SecureStore.setItemAsync(scope, key)
      if (!valid()) return
      const row = await apiClient.post<Receipt>(endpoint, claimBody(p, password, key), auth)
      if (!valid()) return
      if (!confirmed(row, p.id, p.rewardMode)) {
        setError(checkMessage)
        return
      }
      const mine = [row, ...p.mine.filter((r) => r.id !== row.id)]
      setPacket({
        ...p,
        status: row.packetStatus ?? p.status,
        remaining: row.remaining ?? p.remaining,
        recipients: row.recipients ?? p.recipients,
        mine,
      })
      setPending(false)
      flap.setValue(0)
      Animated.timing(flap, { toValue: 1, duration: 460, useNativeDriver: true }).start()
      scroll.current?.scrollTo({ y: 0, animated: false })
    })
  }
  function show(row?: Receipt, next?: Details) {
    void run('详情', async (valid) => {
      const cursor = next?.nextCursor ?? null
      const page = row
        ? await apiClient.get<Details>(
            endpoint +
              '?receiptId=' +
              encodeURIComponent(row.id) +
              (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
            auth,
          )
        : await apiClient.post<Details>(
            endpoint,
            { action: 'DETAILS', password: password.trim(), packetId: packet?.id, order: 'PERSONAL', cursor },
            auth,
          )
      if (!valid()) return
      if (!Array.isArray(page.records) || !page.id || (!row && packet?.id !== page.id)) {
        setError('领取详情暂不可用')
        return
      }
      setDetails(next ? mergePage(next, page) : page)
      setOwned(row)
      if (packet)
        setPacket({ ...packet, status: page.status, recipients: page.recipients, remaining: page.remaining })
      if (!next) scroll.current?.scrollTo({ y: 0, animated: false })
    })
  }
  const ink = { color: colors.text }
  const muted = { color: colors.textMuted }
  const disabled = !!busy
  const cover = resolveMediaUrl(packet?.coverUrl)
  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.container, { paddingBottom: insets.bottom + 24 }]}
      >
        {!!error && (
          <Text accessibilityLiveRegion="polite" style={[s.note, ink]}>
            {error}
          </Text>
        )}
        {details ? (
          <View style={s.stack}>
            <Button label={'关闭详情'} disabled={disabled} onPress={close} />
            <Text style={[s.title, ink]}>{details.name}</Text>
            <Text style={muted}>{details.blessing}</Text>
            <Text style={ink}>
              {states[details.status]} ·{' '}
              {details.totalSlots != null && details.claimedSlots != null
                ? '已领 ' + details.claimedSlots + ' / ' + details.totalSlots + ' 份'
                : '已有 ' + details.recipients + ' 人领取'}
              {details.remaining != null ? ' · 剩余 ' + details.remaining + ' 份' : ''}
            </Text>
            {(owned ? [owned] : (packet?.mine ?? [])).map((row) => (
              <Result key={row.id} row={row} />
            ))}
            <Text style={[s.heading, ink]}>领取记录</Text>
            {!details.showClaims ? (
              <Text style={muted}>本次活动不公开领取名单</Text>
            ) : !details.records.length ? (
              <Text style={muted}>暂无领取记录</Text>
            ) : (
              details.records.map((r) => (
                <View key={r.slot} style={[s.row, { borderColor: colors.border }]}>
                  <Avatar size={34} uri={r.avatarUrl} label={r.nickname} />
                  <View style={{ flex: 1 }}>
                    <Text style={ink}>{r.nickname}</Text>
                    <Text style={muted}>{date(r.createdAt)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    {isLucky(details, r) && <Text style={s.gold}>手气王</Text>}
                    <Text style={ink}>{rewardLines(r)}</Text>
                  </View>
                </View>
              ))
            )}
            {!!details.nextCursor && (
              <Button label={'加载更多'} disabled={disabled} onPress={() => show(owned, details)} />
            )}
          </View>
        ) : packet ? (
          <View style={s.stack}>
            <Animated.View
              style={[
                s.cover,
                {
                  backgroundColor: palette[packet.theme] ?? palette.VERMILION,
                  opacity: reveal,
                  transform: [{ scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
                },
              ]}
            >
              {cover && <Image source={{ uri: cover }} style={s.image} resizeMode="contain" />}
              <Text style={[s.title, s.light]}>{packet.name}</Text>
              {!!packet.blessing && <Text style={s.light}>{packet.blessing}</Text>}
              <Text style={s.light}>
                {states[packet.status]} · {packet.recipients} 人已领
                {packet.remaining != null ? ' · 剩余 ' + packet.remaining + ' 份' : ''}
              </Text>
              {!!packet.mine.length && (
                <View style={{ width: '100%', overflow: 'hidden', gap: 8 }}>
                  {packet.mine.map((r) => (
                    <Result key={r.id} row={r} />
                  ))}
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundColor: palette[packet.theme] ?? palette.VERMILION,
                        borderBottomLeftRadius: 64,
                        borderBottomRightRadius: 64,
                        opacity: flap.interpolate({ inputRange: [0, 0.65, 1], outputRange: [1, 1, 0] }),
                        transform: [
                          { translateY: flap.interpolate({ inputRange: [0, 1], outputRange: [0, -160] }) },
                        ],
                      },
                    ]}
                  />
                </View>
              )}
              {busy === '领取' ? (
                <Text style={s.light}>正在确认到账…</Text>
              ) : pending ? (
                <Text style={s.light}>{checkMessage}</Text>
              ) : blockReason(packet) ? (
                <Text style={s.light}>{blockReason(packet)}</Text>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="开红包"
                  disabled={disabled}
                  onPress={() => open(packet)}
                  style={s.coin}
                >
                  <Text style={s.open}>开</Text>
                </Pressable>
              )}
              <Text style={s.light}>
                {date(packet.startsAt)} 起{packet.endsAt ? '\n至 ' + date(packet.endsAt) : ''}
              </Text>
            </Animated.View>
            {!!packet.description && <Text style={ink}>{packet.description}</Text>}
            <Button
              label={pending ? '查询到账状态' : '刷新活动状态'}
              disabled={disabled}
              onPress={() => void lookup(packet)}
            />
            <Button label={'红包详情'} disabled={disabled} onPress={() => show()} />
            <Button label={'返回输入口令'} disabled={disabled} onPress={close} />
          </View>
        ) : (
          <View style={s.stack}>
            <View style={s.cover}>
              <Text style={s.light}>私 家 E 院</Text>
              <Text style={[s.title, s.light]}>口令红包</Text>
              <TextInput
                value={password}
                editable={!disabled}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="输入红包口令"
                placeholderTextColor="#896D61"
                accessibilityLabel="红包口令"
                style={s.input}
                returnKeyType="go"
                onSubmitEditing={({ nativeEvent }) => void lookup(undefined, nativeEvent.text)}
              />
              <Button
                label={'粘贴口令'}
                disabled={disabled}
                onPress={() =>
                  void run('粘贴', async (valid) => {
                    const text = await Clipboard.getStringAsync()
                    if (valid()) setPassword(text.trim())
                  })
                }
              />
              <Button label={'查看红包'} disabled={disabled} onPress={() => void lookup()} />
            </View>
            <Text style={[s.heading, ink]}>我的领取记录</Text>
            {!history.length && !busy && !error && <Text style={muted}>暂无领取记录</Text>}
            {history.map((row) => (
              <Pressable
                key={row.id}
                disabled={disabled || !confirmed(row)}
                onPress={() => show(row)}
                style={s.stack}
              >
                <Text style={ink}>{row.packet?.name}</Text>
                <Result row={row} />
              </Pressable>
            ))}
            <Button label={'刷新领取记录'} disabled={disabled} onPress={() => void refreshHistory()} />
          </View>
        )}
        {!!busy && <Text style={muted}>{busy}中…</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
const s = StyleSheet.create({
  container: { padding: 18, alignSelf: 'center', width: '100%', maxWidth: 520, gap: 14 },
  stack: { gap: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
  },
  cover: { padding: 22, borderRadius: 24, backgroundColor: '#BC3328', gap: 16, alignItems: 'center' },
  title: { fontSize: 25, fontWeight: '700', textAlign: 'center' },
  heading: { fontSize: 18, fontWeight: '600' },
  note: { textAlign: 'center', padding: 8 },
  light: { color: '#FFF5DC', textAlign: 'center', lineHeight: 30 },
  input: {
    borderRadius: 14,
    padding: 14,
    width: '100%',
    backgroundColor: '#FFFAF3',
    color: '#462215',
    fontSize: 17,
    textAlign: 'center',
  },
  button: {
    borderRadius: 24,
    backgroundColor: '#FFE1A7',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 24,
  },
  label: { fontSize: 16, fontWeight: '600', color: '#772618', lineHeight: 24, textAlign: 'center' },
  result: { borderRadius: 14, padding: 14, gap: 6, backgroundColor: '#FFF2D8', width: '100%' },
  gold: { color: '#B07718', fontWeight: '700', textAlign: 'center' },
  time: { color: '#80563C', textAlign: 'center', fontSize: 12 },
  image: { width: '100%', aspectRatio: 1.5 },
  coin: {
    width: 94,
    height: 94,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 47,
    backgroundColor: '#FFDC8B',
    borderColor: '#F2B852',
    borderWidth: 5,
  },
  open: { color: '#862617', fontSize: 38, fontWeight: '700' },
})
