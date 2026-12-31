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
const palette: Record<string, string> = { VERMILION: '#8D2936', WINE: '#73253F', CHAMPAGNE: '#82532F', IMPERIAL: '#96382D' }

function Button({
  label,
  onPress,
  disabled = false,
  tone = 'outline',
  inEnvelope = false,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  tone?: 'primary' | 'outline' | 'plain'
  inEnvelope?: boolean
}) {
  const { colors, isDark } = useAppTheme()
  const gold = '#F0D1A4'
  const accent = inEnvelope ? gold : isDark ? '#E8B78A' : '#883341'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        tone === 'primary' && { backgroundColor: inEnvelope ? gold : accent },
        tone === 'outline' && { borderWidth: 1, borderColor: inEnvelope ? '#F0D1A466' : colors.border },
        { opacity: disabled ? 0.48 : pressed ? 0.78 : 1 },
      ]}
    >
      <Text style={[s.buttonLabel, { color: tone === 'primary' ? inEnvelope || isDark ? '#54222B' : '#FFFFFF' : accent }]}>{label}</Text>
    </Pressable>
  )
}

function Result({ row }: { row: Receipt }) {
  const { colors, isDark } = useAppTheme()
  const reward = row.reward ?? row.rewardSnapshot
  const accent = isDark ? '#F1CAA0' : '#7D303A'
  return (
    <View style={[s.result, { backgroundColor: isDark ? '#342723' : '#FBF3E7', borderColor: isDark ? '#685044' : '#E9D7BF' }]}>
      {confirmed(row) ? (
        <>
          {reward?.type === combined && reward.lucky && <Text style={[s.lucky, { color: accent }]}>手气王</Text>}
          <Text style={[s.reward, { color: accent }]}>{rewardLines(row)}</Text>
        </>
      ) : (
        <Text style={[s.reward, { color: colors.text }]}>{row.status === 'IN_HISTORY' ? '请在领取记录中查看' : '到账确认中'}</Text>
      )}
      <Text style={[s.time, { color: colors.textMuted }]}>{date(row.createdAt)}</Text>
    </View>
  )
}

function HistoryReceipt({ row, disabled, onPress }: { row: Receipt; disabled: boolean; onPress: () => void }) {
  const { colors, isDark } = useAppTheme()
  const ready = confirmed(row)
  const accent = isDark ? '#F1CAA0' : '#883341'
  const reward = row.reward ?? row.rewardSnapshot
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || !ready }}
      disabled={disabled || !ready}
      onPress={onPress}
      testID="packet-history-row"
      style={({ pressed }) => [s.historyRow, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={s.historyTitle}>
        <Text style={[s.historyName, { color: colors.text }]} numberOfLines={2}>{row.packet?.name || '口令红包'}</Text>
        <Text style={[s.time, { color: colors.textMuted }]}>{date(row.createdAt)}</Text>
      </View>
      <View style={s.historyAward}>
        {ready && reward?.type === combined && reward.lucky && <Text style={[s.lucky, { color: accent }]}>手气王</Text>}
        <Text style={[s.historyReward, { color: ready ? accent : colors.textMuted }]}>
          {ready ? rewardLines(row) : row.status === 'IN_HISTORY' ? '请在领取记录中查看' : '到账确认中'}
        </Text>
      </View>
      {ready && <Text accessibilityElementsHidden importantForAccessibility="no" style={[s.chevron, { color: colors.textMuted }]}>›</Text>}
    </Pressable>
  )
}

function EnvelopeFoil() {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <View style={s.foil} />
      <View style={s.fold} />
      <View style={[s.corner, { left: 9 }]} />
      <View style={[s.corner, { right: 9 }]} />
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
        <PacketScreen key={user.id} uid={user.id} publicUid={user.uid} />
      ) : (
        <Text style={{ color: colors.text, padding: 24 }}>请先登录后领取红包</Text>
      )}
    </>
  )
}
function PacketScreen({ uid, publicUid }: { uid: string; publicUid: number }) {
  const { colors } = useAppTheme()
  const insets = useSafeAreaInsets()
  const [password, setPassword] = useState('')
  const [packet, setPacket] = useState<Packet>()
  const [history, setHistory] = useState<Receipt[]>([])
  const [historyExpanded, setHistoryExpanded] = useState(false)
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
        else if (historyExpanded) void refreshHistory()
      }
    }
  }, [details, historyExpanded, lookup, packet, refreshHistory])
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
      if (historyExpanded) void refreshHistory()
    } else return false
    setError('')
    scroll.current?.scrollTo({ y: 0, animated: false })
    return true
  }, [details, packet, historyExpanded, refreshHistory])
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
        contentContainerStyle={[s.container, { paddingBottom: insets.bottom + 16 }]}
      >
        {!!error && (
          <Text accessibilityLiveRegion="polite" style={[s.note, { color: colors.danger, borderColor: colors.border, backgroundColor: colors.surfaceMuted }]}>
            {error}
          </Text>
        )}
        {details ? (
          <View style={s.stack}>
            <View style={s.detailHeading}>
              <View style={s.flexContent}>
                <Text style={[s.heading, ink]}>{details.name}</Text>
                {!!details.blessing && <Text style={[s.body, muted]}>{details.blessing}</Text>}
              </View>
              <Button label="关闭详情" disabled={disabled} onPress={close} tone="plain" />
            </View>
            <View style={[s.summaryBar, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
              <Text style={[s.body, ink]}>{states[details.status] || '暂不可领取'}</Text>
              <Text style={[s.body, muted]}>
                {details.totalSlots != null && details.claimedSlots != null
                  ? '已领 ' + details.claimedSlots + ' / ' + details.totalSlots + ' 份'
                  : '已有 ' + details.recipients + ' 人领取'}
                {details.remaining != null ? ' · 剩余 ' + details.remaining + ' 份' : ''}
              </Text>
            </View>
            {(owned ? [owned] : (packet?.mine ?? [])).map((row) => (
              <Result key={row.id} row={row} />
            ))}
            <Text style={[s.heading, ink]}>领取记录</Text>
            {!details.showClaims ? (
              <Text style={[s.empty, muted]}>本次活动不公开领取名单</Text>
            ) : !details.records.length ? (
              <Text style={[s.empty, muted]}>暂无领取记录</Text>
            ) : (
              <View style={[s.historyPanel, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                {details.records.map((r) => (
                  <View key={r.slot} style={[s.row, { borderColor: colors.border }]}>
                    <Avatar size={34} uri={r.avatarUrl} label={r.nickname} uid={r.isSelf === true && Number.isSafeInteger(publicUid) && publicUid > 0 ? publicUid : undefined} />
                    <View style={s.flexContent}>
                      <Text style={[s.historyName, ink]} numberOfLines={2}>{r.nickname}</Text>
                      <Text style={[s.time, muted]}>{date(r.createdAt)}</Text>
                    </View>
                    <View style={s.historyAward}>
                      {isLucky(details, r) && <Text style={[s.lucky, { color: '#B07718' }]}>手气王</Text>}
                      <Text style={[s.historyReward, ink]}>{rewardLines(r)}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
            {!!details.nextCursor && (
              <Button label="加载更多" disabled={disabled} onPress={() => show(owned, details)} />
            )}
          </View>
        ) : packet ? (
          <View style={s.stack}>
            <Animated.View
              style={[
                s.envelope,
                s.claimEnvelope,
                {
                  backgroundColor: palette[packet.theme] ?? palette.VERMILION,
                  opacity: reveal,
                  transform: [{ scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
                },
              ]}
            >
              <EnvelopeFoil />
              <View style={s.packetHeading}>
                {cover && <Image source={{ uri: cover }} style={s.image} resizeMode="contain" />}
                <View style={s.flexContent}>
                  <Text style={s.kicker}>私家 E 院 · 口令红包</Text>
                  <Text style={s.packetTitle}>{packet.name}</Text>
                  {!!packet.blessing && <Text style={s.envelopeBody}>{packet.blessing}</Text>}
                </View>
              </View>
              <View style={s.packetStatus}>
                <Text style={s.statusLabel}>{states[packet.status] || '暂不可领取'}</Text>
                <Text style={s.envelopeMeta}>
                  {packet.recipients} 人已领
                  {packet.remaining != null ? ' · 剩余 ' + packet.remaining + ' 份' : ''}
                </Text>
              </View>
              {!!packet.mine.length && (
                <View style={s.resultSlot}>
                  {packet.mine.map((r) => (
                    <Result key={r.id} row={r} />
                  ))}
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundColor: palette[packet.theme] ?? palette.VERMILION,
                        borderRadius: 8,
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
                <Text accessibilityLiveRegion="polite" style={s.stateText}>正在确认到账…</Text>
              ) : pending ? (
                <Text accessibilityLiveRegion="polite" style={s.stateText}>{checkMessage}</Text>
              ) : blockReason(packet) ? (
                <Text style={s.stateText}>{blockReason(packet)}</Text>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="开红包"
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => open(packet)}
                  style={({ pressed }) => [s.openAction, { opacity: disabled || pressed ? 0.7 : 1 }]}
                >
                  <View style={s.coin}>
                    <Text style={s.open}>开</Text>
                  </View>
                  <Text style={s.openLabel}>开红包</Text>
                </Pressable>
              )}
              <Text style={s.envelopeMeta}>
                {date(packet.startsAt)} 起{packet.endsAt ? ' · 至 ' + date(packet.endsAt) : ''}
              </Text>
              <View style={s.actionRow}>
                <View style={s.flexContent}>
                  <Button
                    label={pending ? '查询到账状态' : '刷新活动状态'}
                    disabled={disabled}
                    onPress={() => void lookup(packet)}
                    inEnvelope
                  />
                </View>
                <View style={s.flexContent}>
                  <Button label="红包详情" disabled={disabled} onPress={() => show()} inEnvelope />
                </View>
              </View>
            </Animated.View>
            {!!packet.description && <Text style={[s.body, ink]}>{packet.description}</Text>}
            <Button label="返回输入口令" disabled={disabled} onPress={close} tone="plain" />
          </View>
        ) : (
          <View style={s.stack}>
            <View style={[s.envelope, s.lookupEnvelope, { backgroundColor: palette.VERMILION }]}>
              <EnvelopeFoil />
              <View style={s.lookupHeading}>
                <View style={s.flexContent}>
                  <Text style={s.kicker}>私家 E 院</Text>
                  <Text style={s.packetTitle}>口令红包</Text>
                </View>
                <View style={s.brandSeal} accessibilityElementsHidden importantForAccessibility="no">
                  <Text style={s.brandSealText}>E</Text>
                </View>
              </View>
              <View style={s.inputGroup}>
                <TextInput
                  value={password}
                  editable={!disabled}
                  onChangeText={setPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="输入红包口令"
                  placeholderTextColor="#E2B7AA"
                  accessibilityLabel="红包口令"
                  style={s.input}
                  returnKeyType="go"
                  onSubmitEditing={({ nativeEvent }) => void lookup(undefined, nativeEvent.text)}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="粘贴口令"
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() =>
                    void run('粘贴', async (valid) => {
                      const text = await Clipboard.getStringAsync()
                      if (valid()) setPassword(text.trim())
                    })
                  }
                  style={({ pressed }) => [s.paste, { opacity: disabled || pressed ? 0.55 : 1 }]}
                >
                  <Text style={s.pasteLabel}>粘贴</Text>
                </Pressable>
              </View>
              <Button label="查看红包" disabled={disabled} onPress={() => void lookup()} tone="primary" inEnvelope />
            </View>
            <View style={s.sectionHeading}>
              <Pressable accessibilityRole="button" accessibilityLabel="我的领取记录" accessibilityState={{ expanded: historyExpanded, disabled }} disabled={disabled} onPress={() => {
                setHistoryExpanded(!historyExpanded)
                if (!historyExpanded) void refreshHistory()
              }} style={s.historyToggle} testID="packet-history-toggle">
                <Text style={[s.heading, ink]}>我的领取记录</Text>
                <Text style={[s.expandGlyph, muted]}>{historyExpanded ? '⌃' : '⌄'}</Text>
              </Pressable>
              {historyExpanded ? <Button label="刷新领取记录" disabled={disabled} onPress={() => void refreshHistory()} tone="plain" /> : null}
            </View>
            {historyExpanded ? <View style={[s.historyPanel, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              {!history.length && !busy && !error && <Text style={[s.empty, muted]}>暂无领取记录</Text>}
              {history.map((row) => (
                <HistoryReceipt key={row.id} row={row} disabled={disabled} onPress={() => show(row)} />
              ))}
            </View> : null}
          </View>
        )}
        {!!busy && <Text accessibilityLiveRegion="polite" style={[s.busy, muted]}>{busy}中…</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  container: { paddingHorizontal: 14, paddingTop: 14, alignSelf: 'center', width: '100%', maxWidth: 520, gap: 10 },
  stack: { gap: 10 },
  flexContent: { flex: 1, minWidth: 0 },
  envelope: { padding: 16, gap: 11, borderRadius: 10, overflow: 'hidden', position: 'relative' },
  lookupEnvelope: { alignSelf: 'center', width: '88%', maxWidth: 300, minHeight: 300, gap: 16, justifyContent: 'space-between', padding: 20 },
  claimEnvelope: { alignSelf: 'center', width: '92%', maxWidth: 340, minHeight: 324, justifyContent: 'space-between' },
  foil: { position: 'absolute', top: 6, bottom: 6, left: 6, right: 6, borderRadius: 7, borderWidth: StyleSheet.hairlineWidth, borderColor: '#F0D1A44D' },
  fold: { position: 'absolute', top: 0, left: -8, right: -8, height: 77, borderBottomLeftRadius: 62, borderBottomRightRadius: 62, borderBottomWidth: 1, borderColor: '#EDC49C38', backgroundColor: '#FFFFFF08' },
  corner: { position: 'absolute', top: 9, width: 4, height: 4, borderRadius: 2, backgroundColor: '#F0D1A4AA' },
  lookupHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 3 },
  packetHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kicker: { color: '#EAC4A2', fontSize: 11, fontWeight: '500', letterSpacing: 1.4, lineHeight: 17 },
  packetTitle: { color: '#FFF5E5', fontSize: 23, lineHeight: 31, fontWeight: '700' },
  brandSeal: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#EAC4A2', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0D1A41C' },
  brandSealText: { color: '#F0D1A4', fontSize: 22, lineHeight: 28, fontWeight: '700' },
  heading: { fontSize: 16, fontWeight: '700', lineHeight: 23 },
  body: { fontSize: 13, lineHeight: 20 },
  note: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, lineHeight: 20 },
  envelopeBody: { color: '#F8E0C9', fontSize: 13, lineHeight: 20 },
  envelopeMeta: { color: '#EAC8AD', fontSize: 11, lineHeight: 17, flexShrink: 1 },
  inputGroup: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderRadius: 6, borderWidth: 1, borderColor: '#EBC5A666', backgroundColor: '#40172466', overflow: 'hidden' },
  input: { flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, color: '#FFF4E3', fontSize: 15 },
  paste: { minHeight: 44, minWidth: 54, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderLeftWidth: StyleSheet.hairlineWidth, borderColor: '#EBC5A666' },
  pasteLabel: { color: '#F0D1A4', fontSize: 13, fontWeight: '600' },
  button: { minHeight: 44, borderRadius: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 7 },
  buttonLabel: { fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  detailHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryBar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, padding: 10, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth },
  historyPanel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, overflow: 'hidden' },
  historyToggle: { flex: 1, flexDirection: 'row', gap: 6, minHeight: 44, alignItems: 'center' },
  expandGlyph: { fontSize: 20, lineHeight: 24 },
  historyRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 9 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 9 },
  historyTitle: { flex: 1, minWidth: 0, gap: 2 },
  historyName: { fontSize: 14, fontWeight: '600', lineHeight: 19 },
  historyAward: { maxWidth: '42%', flexShrink: 1, alignItems: 'flex-end', gap: 2 },
  historyReward: { fontSize: 13, fontWeight: '700', lineHeight: 18, textAlign: 'right', fontVariant: ['tabular-nums'] },
  chevron: { fontSize: 21, lineHeight: 24 },
  empty: { padding: 18, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  resultSlot: { gap: 5, overflow: 'hidden', borderRadius: 8 },
  result: { borderRadius: 7, paddingHorizontal: 12, paddingVertical: 9, gap: 4, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth },
  reward: { fontSize: 19, fontWeight: '700', lineHeight: 25, textAlign: 'center', fontVariant: ['tabular-nums'] },
  lucky: { fontSize: 11, lineHeight: 15, fontWeight: '700', textAlign: 'right' },
  time: { fontSize: 11, lineHeight: 16 },
  image: { width: 62, height: 62, borderRadius: 5, backgroundColor: '#FFFFFF11' },
  packetStatus: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  statusLabel: { color: '#F0D1A4', borderColor: '#F0D1A46B', borderWidth: StyleSheet.hairlineWidth, borderRadius: 4, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 3, fontSize: 12, fontWeight: '600' },
  stateText: { color: '#FFF3DE', fontSize: 14, lineHeight: 22, fontWeight: '600', textAlign: 'center', paddingVertical: 7 },
  openAction: { alignSelf: 'center', minWidth: 86, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 5 },
  coin: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0D1A4', borderColor: '#D5A776', borderWidth: 2 },
  open: { color: '#652935', fontSize: 25, lineHeight: 32, fontWeight: '700' },
  openLabel: { color: '#F0D1A4', fontSize: 12, lineHeight: 18, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 8 },
  busy: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
})
