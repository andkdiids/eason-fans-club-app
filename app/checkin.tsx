import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import type { View as NativeView } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { checkinApi } from '@/src/api/checkin'
import { pointsApi } from '@/src/api/points'
import { prescriptionApi } from '@/src/api/prescription'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { PrescriptionArtwork } from '@/src/components/PrescriptionSleeve'
import { PrescriptionSaveAction } from '@/src/components/PrescriptionSaveAction'
import { Screen } from '@/src/components/Screen'
import { CHECKIN_MOOD_OPTIONS, CHECKIN_QUICK_MOOD_EMOJIS, countCustomMoodGraphemes, CUSTOM_MOOD_MAX_GRAPHEMES, formatCheckinMood, truncateCustomMoodText, validateCustomMoodInput } from '@/src/lib/checkin-mood'
import { CHECKIN_MESSAGE_MAX_LENGTH } from '@/src/lib/checkin-contract'
import { isMutationRecoveryCandidate, checkinMutationCompleted, prescriptionMutationCompleted } from '@/src/lib/mutation-recovery'
import type { CheckinStatus, PointsToday, PrescriptionStatus } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

export default function CheckinScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { width: screenWidth } = useWindowDimensions()
  const prescriptionArtworkWidth = Math.max(0, Math.min(screenWidth - 72, 360))
  const { status: authStatus, user } = useAuth()
  const [checkin, setCheckin] = useState<CheckinStatus | null>(null)
  const [prescription, setPrescription] = useState<PrescriptionStatus | null>(null)
  const [balance, setBalance] = useState<PointsToday | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [checkinError, setCheckinError] = useState<string | null>(null)
  const [prescriptionError, setPrescriptionError] = useState<string | null>(null)
  const [checkinPending, setCheckinPending] = useState(false)
  const [prescriptionPending, setPrescriptionPending] = useState(false)
  const [selectedMoodKey, setSelectedMoodKey] = useState<string | null>(null)
  const [selectedMoodType, setSelectedMoodType] = useState<'PRESET' | 'CUSTOM' | null>(null)
  const [customMoodOpen, setCustomMoodOpen] = useState(false)
  const [customMoodEmoji, setCustomMoodEmoji] = useState<string | null>(null)
  const [customMoodText, setCustomMoodText] = useState('')
  const [customMoodError, setCustomMoodError] = useState<string | null>(null)
  const [messageText, setMessageText] = useState('')
  const previousPresetMoodRef = useRef<string | null>(null)
  const prescriptionArtworkRef = useRef<NativeView>(null)
  const [prescriptionAvatarReady, setPrescriptionAvatarReady] = useState(false)
  const onPrescriptionAvatarReady = useCallback(() => setPrescriptionAvatarReady(true), [])

  useEffect(() => {
    setPrescriptionAvatarReady(!user?.avatarUrl)
  }, [user?.avatarUrl])

  const syncBalance = useCallback(async () => {
    try {
      setBalance(await pointsApi.today())
    } catch {
      // The check-in and prescription responses also contain the server balance.
    }
  }, [])

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setLoadError(null)
    const [checkinResult, prescriptionResult, balanceResult] = await Promise.allSettled([
      checkinApi.status(),
      prescriptionApi.status(),
      pointsApi.today(),
    ])
    let failed = false
    if (checkinResult.status === 'fulfilled') setCheckin(checkinResult.value)
    else failed = true
    if (prescriptionResult.status === 'fulfilled') setPrescription(prescriptionResult.value)
    else failed = true
    if (balanceResult.status === 'fulfilled') setBalance(balanceResult.value)
    else failed = true
    setLoadError(failed ? '部分服务暂时无法加载，请稍后重试。' : null)
    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    if (authStatus === 'authenticated') void load()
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
    if (checkinPending || checkin?.checkedToday) return
    const customMood = checkin?.checkinMoodEnabled && selectedMoodType === 'CUSTOM' ? applyCustomMood() : null
    if (selectedMoodType === 'CUSTOM' && (!customMood || !customMood.ok)) return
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
      const current = await checkinApi.status()
      setCheckin(current.checkedToday ? current : result)
      setSelectedMoodKey(null)
      setSelectedMoodType(null)
      setCustomMoodOpen(false)
      setCustomMoodEmoji(null)
      setCustomMoodText('')
      setMessageText('')
      await syncBalance()
    } catch (error) {
      let recovered = false
      if (isMutationRecoveryCandidate(error)) {
        try {
          const current = await checkinApi.status()
          setCheckin(current)
          recovered = checkinMutationCompleted(current)
          if (recovered) await syncBalance()
        } catch {
          recovered = false
        }
      }
      if (!recovered) setCheckinError(errorMessage(error, '挂号未完成，请重新加载状态后再试。'))
    } finally {
      setCheckinPending(false)
    }
  }

  const drawPrescription = async () => {
    if (prescriptionPending || prescription?.hasDrawn) return
    setPrescriptionPending(true)
    setPrescriptionError(null)
    try {
      const result = await prescriptionApi.draw()
      setPrescription(result)
      await syncBalance()
    } catch (error) {
      let recovered = false
      if (isMutationRecoveryCandidate(error)) {
        try {
          const current = await prescriptionApi.status()
          setPrescription(current)
          recovered = prescriptionMutationCompleted(current)
          if (recovered) await syncBalance()
        } catch {
          recovered = false
        }
      }
      if (!recovered) setPrescriptionError(errorMessage(error, '今日处方未完成，请重新加载状态后再试。'))
    } finally {
      setPrescriptionPending(false)
    }
  }

  if (authStatus !== 'authenticated') return <LoadingView />
  if (loading && !checkin && !prescription) return <LoadingView label="正在读取今日状态…" />

  const currentBalance = balance?.currentBalance ?? checkin?.points ?? prescription?.totalPoints ?? null
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      >
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
          <Text style={[styles.title, { color: theme.colors.text }]}>每日处方</Text>
          <View style={styles.topSpacer} />
        </View>
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>挂号与处方是两个独立操作，状态均以服务端为准。</Text>

        {loadError ? <ErrorView message={loadError} onRetry={() => void load()} /> : null}

        <View style={[styles.balanceCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>当前医保余额</Text>
          {currentBalance === null ? <ActivityIndicator color={theme.colors.accent} /> : <Text style={[styles.balance, { color: theme.colors.text }]}>{currentBalance}</Text>}
          <Text style={[styles.caption, { color: theme.colors.textMuted }]}>服务端 User.points · 不在客户端累加流水</Text>
        </View>

        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.cardHeader}><Text style={[styles.cardTitle, { color: theme.colors.text }]}>每日挂号</Text><Text style={[styles.serverDate, { color: theme.colors.textMuted }]}>{checkin?.todayValue || '服务端日期'}</Text></View>
          {checkin ? <>
            <Text style={[styles.status, { color: checkin.checkedToday ? theme.colors.success : theme.colors.text }]}>{checkin.checkedToday ? '今日已挂号' : '今日未挂号'}</Text>
            {checkin.checkedToday && checkin.todayCheckIn ? <Text style={[styles.detail, { color: theme.colors.textMuted }]}>今日获得挂号费：{checkin.todayCheckIn.points}</Text> : null}
            <Text style={[styles.detail, { color: theme.colors.textMuted }]}>连续记录：{checkin.currentStreak} 天 · 最长：{checkin.longestStreak} 天</Text>
            {checkin.checkedToday && checkin.todayCheckIn ? <Text style={[styles.detail, { color: theme.colors.textMuted }]}>今日心情：{formatCheckinMood(checkin.todayCheckIn) || '无心情'}</Text> : null}
            {checkin.checkedToday && checkin.todayCheckIn ? <View style={[styles.completedMessage, { borderTopColor: theme.colors.border }]}>
              <Text style={[styles.messageLabel, { color: theme.colors.text }]}>今日留言</Text>
              <Text style={[styles.completedMessageValue, { color: theme.colors.textMuted }]}>{checkin.todayCheckIn.message?.trim() || '今天没有留下留言'}</Text>
            </View> : null}
            {!checkin.checkedToday ? <>
              {checkin.checkinMoodEnabled ? <View style={styles.moodSection}>
              <Text style={[styles.moodTitle, { color: theme.colors.text }]}>选择今日心情</Text>
              <Text style={[styles.moodHint, { color: theme.colors.textMuted }]}>可选择预设或自定义，也可以留空</Text>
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
                <Text style={[styles.moodHint, { color: theme.colors.textMuted }]}>输入一个 Web 允许的系统 Emoji，并填写 1～{CUSTOM_MOOD_MAX_GRAPHEMES} 个字</Text>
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
            <Text style={[styles.messageLabel, { color: theme.colors.text }]}>今日留言</Text>
            <TextInput
              value={messageText}
              onChangeText={(value) => { setMessageText(value.slice(0, CHECKIN_MESSAGE_MAX_LENGTH)); setCheckinError(null) }}
              maxLength={CHECKIN_MESSAGE_MAX_LENGTH}
              multiline
              numberOfLines={4}
              placeholder="可以写一点今天的心情，也可以留空完成挂号。"
              placeholderTextColor={theme.colors.textMuted}
              style={[styles.messageInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background }]}
            />
            <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{messageText.length} / {CHECKIN_MESSAGE_MAX_LENGTH}</Text>
            {checkinError ? <Text style={[styles.error, { color: theme.colors.danger }]}>{checkinError}</Text> : null}
            <Pressable disabled={checkinPending} onPress={() => void createCheckin()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: checkinPending ? 0.55 : 1 }]}>
              {checkinPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>今日挂号</Text>}
            </Pressable>
            </> : null}
          </> : <ErrorView message="挂号状态暂时无法加载" onRetry={() => void load()} />}
          <Pressable onPress={() => router.push('/checkin-history')}><Text style={[styles.link, { color: theme.colors.accent }]}>查看挂号历史与月历 →</Text></Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.cardHeader}><Text style={[styles.cardTitle, { color: theme.colors.text }]}>每日处方</Text><Text style={[styles.serverDate, { color: theme.colors.textMuted }]}>{prescription?.todayDateKey || '服务端日期'}</Text></View>
          {prescription ? <>
            <Text style={[styles.status, { color: prescription.hasDrawn ? theme.colors.success : theme.colors.text }]}>{prescription.hasDrawn ? '今日处方已领取' : '今日未领取处方'}</Text>
            {prescription.draw?.lyric ? <>
              <View ref={prescriptionArtworkRef} collapsable={false} style={{ width: prescriptionArtworkWidth, height: prescriptionArtworkWidth * 4 / 3, alignSelf: 'center', overflow: 'hidden', borderRadius: 2, marginTop: 12 }}>
                <PrescriptionArtwork draw={prescription.draw} width={prescriptionArtworkWidth} height={prescriptionArtworkWidth * 4 / 3} uid={user?.uid} avatarUrl={user?.avatarUrl} onAvatarReady={onPrescriptionAvatarReady} />
              </View>
              <PrescriptionSaveAction draw={prescription.draw} compact uid={user?.uid} avatarUrl={user?.avatarUrl} captureTarget={prescriptionArtworkRef} captureReady={prescriptionAvatarReady} />
            </> : <EmptyView message={prescription.hasDrawn ? '今日处方暂无歌词内容' : '领取后查看今日歌词'} />}
            {prescription.hasDrawn && prescription.draw ? <Text style={[styles.detail, { color: theme.colors.textMuted }]}>今日获得挂号费：{prescription.draw.points} · 累计：{prescription.draw.totalPoints}</Text> : null}
            {prescriptionError ? <Text style={[styles.error, { color: theme.colors.danger }]}>{prescriptionError}</Text> : null}
            <Pressable disabled={prescriptionPending || prescription.hasDrawn} onPress={() => void drawPrescription()} style={[styles.primaryButton, { backgroundColor: theme.colors.accent, opacity: prescriptionPending || prescription.hasDrawn ? 0.55 : 1 }]}>
              {prescriptionPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{prescription.hasDrawn ? '今日已领取' : '获取今日处方'}</Text>}
            </Pressable>
          </> : <ErrorView message="处方状态暂时无法加载" onRetry={() => void load()} />}
          <Pressable onPress={() => router.push('/prescription-history')}><Text style={[styles.link, { color: theme.colors.accent }]}>我的处方唱片架 →</Text></Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.cardHeader}><Text style={[styles.cardTitle, { color: theme.colors.text }]}>挂号费流水</Text><Text style={[styles.serverDate, { color: theme.colors.textMuted }]}>{balance?.dateKey || checkin?.todayValue || ''}</Text></View>
          <Text style={[styles.detail, { color: theme.colors.textMuted }]}>今日收入：{balance?.todayEarned ?? '—'} · 当前余额：{balance?.currentBalance ?? currentBalance ?? '—'}</Text>
          <Pressable onPress={() => router.push('/points-history')}><Text style={[styles.link, { color: theme.colors.accent }]}>查看余额流水 →</Text></Pressable>
        </View>
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { paddingBottom: 30 },
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  topSpacer: { width: 48 },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { marginHorizontal: 16, marginBottom: 12, fontSize: 13, lineHeight: 20 },
  balanceCard: { marginHorizontal: 16, marginBottom: 12, padding: 16, borderWidth: 1, borderRadius: 2 },
  eyebrow: { fontSize: 12 },
  balance: { marginTop: 5, fontSize: 29, fontWeight: '800' },
  caption: { marginTop: 5, fontSize: 12 },
  card: { marginHorizontal: 16, marginBottom: 12, padding: 16, borderWidth: 1, borderRadius: 2 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  cardTitle: { fontSize: 18, fontWeight: '800' },
  serverDate: { fontSize: 12 },
  status: { marginTop: 14, fontSize: 16, fontWeight: '700' },
  detail: { marginTop: 8, fontSize: 13, lineHeight: 20 },
  lyricBox: { marginTop: 12, padding: 12, borderRadius: 2 },
  lyric: { fontSize: 16, lineHeight: 25 },
  error: { marginTop: 10, fontSize: 13, lineHeight: 20 },
  moodSection: { marginTop: 16 },
  moodTitle: { fontSize: 15, fontWeight: '800' },
  moodHint: { marginTop: 4, fontSize: 12 },
  moodGrid: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  moodOption: { width: '31%', minHeight: 68, paddingHorizontal: 6, paddingVertical: 8, borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  customMoodOption: { width: '100%', minHeight: 68, paddingHorizontal: 6, paddingVertical: 8, borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  moodIcon: { fontSize: 24 },
  moodLabel: { marginTop: 4, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  customMoodPanel: { marginTop: 10, padding: 12, borderWidth: 1, borderRadius: 2 },
  quickEmojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 10 },
  emojiOption: { width: 44, height: 44, borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 22 },
  inputLabel: { marginTop: 8, fontSize: 12, fontWeight: '700' },
  customMoodInput: { minHeight: 44, marginTop: 4, paddingHorizontal: 10, borderWidth: 1, borderRadius: 2, fontSize: 16 },
  counter: { marginTop: 4, fontSize: 12, textAlign: 'right' },
  customMoodActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
  secondaryButton: { minHeight: 38, paddingHorizontal: 14, borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  messageLabel: { marginTop: 16, fontSize: 15, fontWeight: '700' },
  completedMessage: { marginTop: 14, paddingTop: 12, borderTopWidth: 1 },
  completedMessageValue: { marginTop: 6, fontSize: 13, lineHeight: 20 },
  messageInput: { minHeight: 96, marginTop: 8, padding: 10, borderWidth: 1, borderRadius: 2, fontSize: 15, textAlignVertical: 'top' },
  primaryButton: { minHeight: 42, marginTop: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 2 },
  primaryText: { color: '#fff', fontWeight: '700' },
  link: { marginTop: 14, fontSize: 13, fontWeight: '600' },
})
