import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { checkinApi } from '@/src/api/checkin'
import { pointsApi } from '@/src/api/points'
import { useAuth } from '@/src/auth/AuthProvider'
import { displayReadCache, dailyDisplayKey, DAILY_DISPLAY_MAX_AGE } from '@/src/lib/display-read-cache'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { Screen } from '@/src/components/Screen'
import { CheckinMessagesPanel } from '@/src/components/CheckinMessagesPanel'
import { CHECKIN_MOOD_OPTIONS, CHECKIN_QUICK_MOOD_EMOJIS, countCustomMoodGraphemes, CUSTOM_MOOD_MAX_GRAPHEMES, formatCheckinMood, truncateCustomMoodText, validateCustomMoodInput } from '@/src/lib/checkin-mood'
import { CHECKIN_MESSAGE_MAX_LENGTH } from '@/src/lib/checkin-contract'
import { isMutationRecoveryCandidate, checkinMutationCompleted } from '@/src/lib/mutation-recovery'
import type { CheckinStatus, PointsToday } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'
import { useNativePopupBlocker } from '@/src/lib/native-popup-priority'

function errorMessage(error: unknown, fallback: string) {
  return getUserFacingErrorMessage(error, fallback)
}

export default function CheckinScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus } = useAuth()
  const [checkin, setCheckin] = useState<CheckinStatus | null>(() => authStatus === 'authenticated' ? displayReadCache.peek<CheckinStatus>(dailyDisplayKey('checkin'), DAILY_DISPLAY_MAX_AGE) : null)
  const [balance, setBalance] = useState<PointsToday | null>(() => authStatus === 'authenticated' ? displayReadCache.peek<PointsToday>(dailyDisplayKey('points'), DAILY_DISPLAY_MAX_AGE) : null)
  const [loading, setLoading] = useState(true)
  const [statusConfirmed, setStatusConfirmed] = useState(false)
  const [balanceConfirmed, setBalanceConfirmed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [messagesRefreshKey, setMessagesRefreshKey] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [checkinError, setCheckinError] = useState<string | null>(null)
  const [checkinPending, setCheckinPending] = useState(false)
  const [selectedMoodKey, setSelectedMoodKey] = useState<string | null>(null)
  const [selectedMoodType, setSelectedMoodType] = useState<'PRESET' | 'CUSTOM' | null>(null)
  const [customMoodOpen, setCustomMoodOpen] = useState(false)
  const [customMoodEmoji, setCustomMoodEmoji] = useState<string | null>(null)
  const [customMoodText, setCustomMoodText] = useState('')
  const [customMoodError, setCustomMoodError] = useState<string | null>(null)
  const [messageText, setMessageText] = useState('')
  const previousPresetMoodRef = useRef<string | null>(null)
  const mutationLock = useRef(false)
  const loadEpoch = useRef(0)
  const mounted = useRef(false)
  const [ownerGeneration] = useState(() => apiClient.getSessionGeneration())
  const isCurrent = useCallback(() => mounted.current && apiClient.getSessionGeneration() === ownerGeneration, [ownerGeneration])
  useNativePopupBlocker(checkinPending)

  const syncBalance = useCallback(async () => {
    try {
      if (!isCurrent()) return
      const result = await pointsApi.today()
      if (isCurrent()) { setBalance(result); setBalanceConfirmed(true); displayReadCache.put(dailyDisplayKey('points'), result, ownerGeneration) }
    } catch {
      // The confirmed check-in response contains the balance.
    }
  }, [isCurrent, ownerGeneration])

  const load = useCallback(async (refresh = false) => {
    if (!isCurrent() || mutationLock.current) return
    const epoch = ++loadEpoch.current
    setStatusConfirmed(false)
    setBalanceConfirmed(false)
    if (refresh) { setRefreshing(true); setMessagesRefreshKey(value => value + 1) }
    else setLoading(true)
    setLoadError(null)
    const [checkinResult, balanceResult] = await Promise.allSettled([
      displayReadCache.read(dailyDisplayKey('checkin'), checkinApi.status, 0, true),
      displayReadCache.read(dailyDisplayKey('points'), pointsApi.today, 0, true),
    ])
    if (epoch !== loadEpoch.current || !isCurrent()) return
    let failed = false
    if (checkinResult.status === 'fulfilled') { setCheckin(checkinResult.value); setStatusConfirmed(true) }
    else { failed = true; setStatusConfirmed(false); if ([401,403,404].includes(checkinResult.reason?.status)) setCheckin(null) }
    if (balanceResult.status === 'fulfilled') { setBalance(balanceResult.value); setBalanceConfirmed(true) }
    else { failed = true; if ([401,403,404].includes(balanceResult.reason?.status)) setBalance(null) }
    setLoadError(failed ? '部分服务暂时无法加载，请稍后重试。' : null)
    setLoading(false)
    setRefreshing(false)
  }, [isCurrent])

  useEffect(() => {
    mounted.current = true
    if (authStatus === 'authenticated') void load()
    return () => { mounted.current = false; loadEpoch.current += 1 }
  }, [authStatus, load])

  useEffect(() => {
    if (!checkin?.checkedToday) return
    // A completed check-in is a server-owned result, never an editable local draft.
    setSelectedMoodKey(null)
    setSelectedMoodType(null)
    setCustomMoodOpen(false)
    setCustomMoodEmoji(null)
    setCustomMoodText('')
    setCustomMoodError(null)
    setMessageText('')
    setCheckinError(null)
  }, [checkin?.checkedToday])

  const selectPresetMood = (key: string) => {
    if (selectedMoodType === 'PRESET' && selectedMoodKey === key) {
      setSelectedMoodKey(null)
      setSelectedMoodType(null)
      return
    }
    setSelectedMoodKey(key)
    setSelectedMoodType('PRESET')
    setCustomMoodOpen(false)
    setCustomMoodEmoji(null)
    setCustomMoodText('')
    setCustomMoodError(null)
  }

  const openCustomMood = () => {
    if (selectedMoodType === 'CUSTOM') {
      setSelectedMoodType(null)
      setSelectedMoodKey(null)
      setCustomMoodOpen(false)
      setCustomMoodError(null)
      return
    }
    previousPresetMoodRef.current = selectedMoodType === 'PRESET' ? selectedMoodKey : null
    setSelectedMoodKey(null)
    setSelectedMoodType('CUSTOM')
    setCustomMoodOpen(true)
    setCustomMoodError(null)
  }

  const cancelCustomMood = () => {
    const previousMood = previousPresetMoodRef.current
    setSelectedMoodKey(previousMood)
    setSelectedMoodType(previousMood ? 'PRESET' : null)
    setCustomMoodOpen(false)
    setCustomMoodError(null)
  }

  const applyCustomMood = () => {
    const validation = validateCustomMoodInput(customMoodEmoji, customMoodText)
    if (!validation.ok) {
      setCustomMoodError(validation.reason === 'emoji' ? '请选择一个系统 Emoji。' : validation.reason === 'too-long' ? `心情文字最多 ${CUSTOM_MOOD_MAX_GRAPHEMES} 个字。` : '请填写心情文字。')
      return validation
    }
    setCustomMoodEmoji(validation.emoji)
    setCustomMoodText(validation.text)
    setSelectedMoodKey(null)
    setSelectedMoodType('CUSTOM')
    setCustomMoodOpen(false)
    setCustomMoodError(null)
    return validation
  }

  const createCheckin = async () => {
    if (!statusConfirmed) return
    if (!isCurrent() || mutationLock.current || !checkin || checkin.checkedToday) return
    const customMood = checkin?.checkinMoodEnabled && selectedMoodType === 'CUSTOM' ? applyCustomMood() : null
    if (selectedMoodType === 'CUSTOM' && (!customMood || !customMood.ok)) return
    mutationLock.current = true
    displayReadCache.forget(dailyDisplayKey('checkin'))
    displayReadCache.forget(dailyDisplayKey('points'))
    loadEpoch.current += 1
    setCheckinPending(true)
    setCheckinError(null)
    try {
      const result = await checkinApi.create({
        moodKey: checkin?.checkinMoodEnabled && selectedMoodType === 'PRESET' ? selectedMoodKey : null,
        moodType: checkin?.checkinMoodEnabled ? selectedMoodType : null,
        moodEmoji: checkin?.checkinMoodEnabled && selectedMoodType === 'CUSTOM' && customMood?.ok ? customMood.emoji : null,
        moodText: checkin?.checkinMoodEnabled && selectedMoodType === 'CUSTOM' && customMood?.ok ? customMood.text : null,
        message: messageText,
      })
      if (!isCurrent()) return
      setCheckin(result)
      displayReadCache.put(dailyDisplayKey('checkin'), result, ownerGeneration)
      displayReadCache.forget(dailyDisplayKey('points'))
      setMessagesRefreshKey(value => value + 1)
      setBalance(null)
      try {
        const current = await checkinApi.status()
        if (isCurrent() && current.checkedToday) setCheckin(current)
      } catch { /* the confirmed result remains visible */ }
      if (!isCurrent()) return
      setSelectedMoodKey(null)
      setSelectedMoodType(null)
      setCustomMoodOpen(false)
      setCustomMoodEmoji(null)
      setCustomMoodText('')
      setMessageText('')
      await syncBalance()
    } catch (error) {
      let recovered = false
      if (isCurrent() && isMutationRecoveryCandidate(error)) {
        try {
          const current = await checkinApi.status()
          if (!isCurrent()) return
          setCheckin(current)
          displayReadCache.put(dailyDisplayKey('checkin'), current, ownerGeneration)
          recovered = checkinMutationCompleted(current)
          if (recovered) { setBalance(null); setMessagesRefreshKey(value => value + 1) }
          if (recovered) await syncBalance()
        } catch {
          recovered = false
        }
      }
      if (!recovered && isCurrent()) setCheckinError(errorMessage(error, '挂号未完成，请重新加载状态后再试。'))
    } finally {
      mutationLock.current = false
      if (isCurrent()) { setRefreshing(false); setLoading(false); setCheckinPending(false) }
    }
  }

  if (authStatus !== 'authenticated') return <LoadingView />

  const currentBalance = balance?.currentBalance ?? checkin?.points ?? null
  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.topAction}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        <Text style={[styles.title, { color: theme.colors.text }]}>每日挂号</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/checkin-history')} style={[styles.topAction, styles.topRight]}><Text style={[styles.back, { color: theme.colors.accent }]}>月历</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}>
        {loadError && checkin ? <ErrorView message={loadError} onRetry={() => void load()} /> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="查看医保余额流水" onPress={() => router.push('/points-history')} style={({ pressed }) => [styles.balanceCard, { backgroundColor: theme.colors.surfaceMuted, opacity: pressed ? 0.75 : 1 }]}>
          <View style={styles.balanceMain}><Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>{balanceConfirmed || statusConfirmed && !balance ? '当前医保余额' : currentBalance !== null ? '上次同步余额' : '医保余额'}</Text><Text style={[styles.balance, { color: theme.colors.text }]}>{currentBalance ?? '—'}</Text></View>
          <Text style={[styles.balanceIncome, { color: theme.colors.textMuted }]}>{balanceConfirmed ? '今日入账' : '上次同步入账'} {balance?.todayEarned ?? '—'}</Text>
          <Text style={[styles.link, { color: theme.colors.accent }]}>全部记录 ›</Text>
        </Pressable>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.cardHeader}><Text style={[styles.cardTitle, { color: theme.colors.text }]}>今日挂号</Text><Text style={[styles.serverDate, { color: theme.colors.textMuted }]}>{!statusConfirmed && checkin ? '上次同步' : checkin?.todayValue || '今天'}</Text></View>
          {checkin ? <>
            <View style={styles.statusRow}><Text style={[styles.status, { color: checkin.checkedToday ? theme.colors.success : theme.colors.text }]}>{checkin.checkedToday ? '✓ 今日已挂号' : '今日未挂号'}</Text>
              {checkin.checkedToday && checkin.todayCheckIn ? <Text style={[styles.reward, { color: theme.colors.success }]}>+{checkin.todayCheckIn.points} 挂号费</Text> : null}</View>
            <View style={[styles.streakRow, { backgroundColor: theme.colors.surfaceMuted }]}>
              {[{ label: '连续挂号', value: checkin.currentStreak }, { label: '最长连续', value: checkin.longestStreak }, { label: '累计挂号', value: checkin.totalCheckIns }].map(metric => <View key={metric.label} style={styles.metric}><Text style={[styles.metricValue, { color: theme.colors.text }]}>{metric.value}<Text style={[styles.metricUnit, { color: theme.colors.textMuted }]}> 天</Text></Text><Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>{metric.label}</Text></View>)}
            </View>
            {checkin.checkedToday && checkin.todayCheckIn ? <View style={styles.statusRow}><Text style={[styles.messageLabel, { color: theme.colors.text }]}>今日心情</Text><Text style={[styles.detail, { color: theme.colors.textMuted }]}>{formatCheckinMood(checkin.todayCheckIn) || '无心情'}</Text></View> : null}
            {checkin.checkedToday && checkin.todayCheckIn ? <View style={[styles.completedMessage, { borderTopColor: theme.colors.border }]}>
              <Text style={[styles.messageLabel, { color: theme.colors.text }]}>今日留言</Text>
              <Text style={[styles.completedMessageValue, { color: theme.colors.textMuted }]}>{checkin.todayCheckIn.message?.trim() || '今天没有留下留言'}</Text>
            </View> : null}
            {!checkin.checkedToday ? <>
              {checkin.checkinMoodEnabled ? <View style={styles.moodSection}>
              <Text style={[styles.moodTitle, { color: theme.colors.text }]}>今日心情（选填）</Text>
              <View style={styles.moodGrid}>
                {CHECKIN_MOOD_OPTIONS.map((option) => {
                  const selected = selectedMoodType === 'PRESET' && selectedMoodKey === option.key
                  return <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => { selectPresetMood(option.key); setCheckinError(null) }}
                    style={[styles.moodOption, { borderColor: selected ? theme.colors.accent : theme.colors.border, backgroundColor: selected ? theme.colors.accentSoft : theme.colors.background }]}
                  >
                    <Text style={styles.moodIcon}>{option.icon}</Text>
                    <Text numberOfLines={1} style={[styles.moodLabel, { color: selected ? theme.colors.accent : theme.colors.text }]}>{option.label}</Text>
                  </Pressable>
                })}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedMoodType === 'CUSTOM' }}
                  onPress={() => { openCustomMood(); setCheckinError(null) }}
                  style={[styles.customMoodOption, { borderColor: selectedMoodType === 'CUSTOM' ? theme.colors.accent : theme.colors.border, backgroundColor: selectedMoodType === 'CUSTOM' ? theme.colors.accentSoft : theme.colors.background }]}
                >
                  <Text style={styles.moodIcon}>{customMoodEmoji || '＋'}</Text>
                  <Text numberOfLines={1} style={[styles.moodLabel, { color: selectedMoodType === 'CUSTOM' ? theme.colors.accent : theme.colors.text }]}>{customMoodText || '自定义'}</Text>
                </Pressable>
              </View>
              {customMoodOpen ? <View style={[styles.customMoodPanel, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                <Text style={[styles.moodTitle, { color: theme.colors.text }]}>自定义心情</Text>
                <Text style={[styles.moodHint, { color: theme.colors.textMuted }]}>选择一个表情，并填写 1～{CUSTOM_MOOD_MAX_GRAPHEMES} 个字</Text>
                <View style={styles.quickEmojiRow}>
                  {CHECKIN_QUICK_MOOD_EMOJIS.map((emoji) => <Pressable key={emoji} accessibilityRole="button" accessibilityState={{ selected: customMoodEmoji === emoji }} onPress={() => { setCustomMoodEmoji(emoji); setCustomMoodError(null) }} style={[styles.emojiOption, { borderColor: customMoodEmoji === emoji ? theme.colors.accent : theme.colors.border, backgroundColor: customMoodEmoji === emoji ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={styles.emojiText}>{emoji}</Text></Pressable>)}
                </View>
                <Text style={[styles.inputLabel, { color: theme.colors.text }]}>自定义 Emoji</Text>
                <TextInput
                  value={customMoodEmoji ?? ''}
                    onChangeText={(value) => { setCustomMoodEmoji(truncateCustomMoodText(value, 1) || null); setCustomMoodError(null) }}
                  placeholder="例如 🥹"
                  placeholderTextColor={theme.colors.textMuted}
                  autoCorrect={false}
                  style={[styles.customMoodInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
                />
                <Text style={[styles.inputLabel, { color: theme.colors.text }]}>心情文字</Text>
                <TextInput
                  value={customMoodText}
                  onChangeText={(value) => { setCustomMoodText(truncateCustomMoodText(value)); setCustomMoodError(null) }}
                  placeholder="今天很开心"
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.customMoodInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
                />
                <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{countCustomMoodGraphemes(customMoodText)} / {CUSTOM_MOOD_MAX_GRAPHEMES}</Text>
                {customMoodError ? <Text style={[styles.error, { color: theme.colors.danger }]}>{customMoodError}</Text> : null}
                <View style={styles.customMoodActions}><Pressable onPress={cancelCustomMood} style={[styles.secondaryButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>取消</Text></Pressable><Pressable onPress={applyCustomMood} style={[styles.secondaryButton, { borderColor: theme.colors.accent }]}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>使用</Text></Pressable></View>
              </View> : null}
            </View> : null}
            <Text style={[styles.messageLabel, { color: theme.colors.text, marginTop: 12 }]}>今日留言（选填）</Text>
            <TextInput
              value={messageText}
              onChangeText={(value) => { setMessageText(value.slice(0, CHECKIN_MESSAGE_MAX_LENGTH)); setCheckinError(null) }}
              maxLength={CHECKIN_MESSAGE_MAX_LENGTH}
              multiline
              numberOfLines={3}
              placeholder="可以写一点今天的心情，也可以留空完成挂号。"
              placeholderTextColor={theme.colors.textMuted}
              style={[styles.messageInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background }]}
            />
            <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{messageText.length} / {CHECKIN_MESSAGE_MAX_LENGTH}</Text>
            {checkinError ? <Text style={[styles.error, { color: theme.colors.danger }]}>{checkinError}</Text> : null}
            <Pressable disabled={checkinPending || loading || !statusConfirmed} onPress={() => void createCheckin()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: checkinPending || loading || !statusConfirmed ? 0.55 : 1 }]}>
              {checkinPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>今日挂号</Text>}
            </Pressable>
            </> : null}
          </> : loading ? <ActivityIndicator color={theme.colors.accent} style={{ paddingVertical: 14 }} /> : <ErrorView message="请稍后再试" onRetry={() => void load()} />}
          <Pressable accessibilityRole="button" onPress={() => router.push('/checkin-history')} style={[styles.historyLink, { borderTopColor: theme.colors.border }]}><Text style={[styles.link, { color: theme.colors.accent }]}>查看挂号历史与月历</Text><Text style={[styles.link, { color: theme.colors.accent }]}>›</Text></Pressable>
        </View>
        {apiClient.getSessionGeneration() === ownerGeneration ? <CheckinMessagesPanel refreshKey={messagesRefreshKey} todayKey={checkin?.todayValue} /> : null}
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { paddingBottom: 24 },
  topBar: { minHeight: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topAction: { minWidth: 56, minHeight: 44, justifyContent: 'center' },
  topRight: { alignItems: 'flex-end' },
  back: { fontSize: 14, fontWeight: '600' }, title: { fontSize: 18, fontWeight: '800' },
  balanceCard: { marginHorizontal: 14, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceMain: { flex: 1 }, eyebrow: { fontSize: 11 }, balance: { marginTop: 3, fontSize: 23, fontWeight: '800', fontVariant: ['tabular-nums'] }, balanceIncome: { fontSize: 11 },
  card: { marginHorizontal: 14, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, cardTitle: { fontSize: 16, fontWeight: '800' }, serverDate: { fontSize: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10 }, status: { fontSize: 15, fontWeight: '700' }, reward: { fontSize: 13, fontWeight: '700' }, detail: { fontSize: 12, lineHeight: 18, flexShrink: 1 },
  streakRow: { flexDirection: 'row', paddingVertical: 10, borderRadius: 6, marginTop: 12 }, metric: { flex: 1, alignItems: 'center', gap: 3 }, metricValue: { fontSize: 21, fontWeight: '800', fontVariant: ['tabular-nums'] }, metricUnit: { fontSize: 11, fontWeight: '500' },
  error: { marginTop: 8, fontSize: 13, lineHeight: 19 }, moodSection: { marginTop: 13 }, moodTitle: { fontSize: 14, fontWeight: '700' }, moodHint: { marginTop: 4, fontSize: 12 }, moodGrid: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  moodOption: { width: '23%', minHeight: 54, paddingHorizontal: 3, paddingVertical: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  customMoodOption: { width: '23%', minHeight: 54, paddingHorizontal: 3, paddingVertical: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  moodIcon: { fontSize: 22 }, moodLabel: { marginTop: 3, fontSize: 11, fontWeight: '600', textAlign: 'center' }, customMoodPanel: { marginTop: 8, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
  quickEmojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 8 }, emojiOption: { width: 42, height: 42, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }, emojiText: { fontSize: 21 },
  inputLabel: { marginTop: 6, fontSize: 12, fontWeight: '700' }, customMoodInput: { minHeight: 42, marginTop: 4, paddingHorizontal: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, fontSize: 15 }, counter: { marginTop: 3, fontSize: 11, textAlign: 'right' },
  customMoodActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }, secondaryButton: { minHeight: 42, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  messageLabel: { fontSize: 14, fontWeight: '700' }, completedMessage: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth }, completedMessageValue: { marginTop: 4, fontSize: 13, lineHeight: 20 }, messageInput: { minHeight: 72, marginTop: 7, padding: 9, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, fontSize: 14, textAlignVertical: 'top' },
  primaryButton: { minHeight: 44, marginTop: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 7 }, primaryText: { color: '#fff', fontWeight: '700' },
  historyLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 42, marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth }, link: { fontSize: 12, fontWeight: '600' },
})
