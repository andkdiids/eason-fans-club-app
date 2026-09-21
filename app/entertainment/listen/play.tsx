import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { entertainmentApi } from '@/src/api/entertainment'
import { Screen } from '@/src/components/Screen'
import { ErrorView } from '@/src/components/ErrorView'
import { pauseAudio, replaceAudioSource } from '@/src/lib/audio-player'
import { useAppTheme } from '@/src/theme'
import type { ListenAnswerResult, ListenSession } from '@/src/types/entertainment'

type Candidate = { title: string; artist: string | null; albumTitle: string | null }

export default function ListenPlayScreen() {
  const theme = useAppTheme(); const router = useRouter(); const params = useLocalSearchParams<{ sessionId?: string | string[] }>()
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId
  const player = useAudioPlayer(null, { updateInterval: 250 }); const audioStatus = useAudioPlayerStatus(player)
  const [session, setSession] = useState<ListenSession | null>(null); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null); const [audioError, setAudioError] = useState<string | null>(null); const [result, setResult] = useState<ListenAnswerResult | null>(null)
  const [answerText, setAnswerText] = useState(''); const [candidates, setCandidates] = useState<Candidate[]>([]); const [searching, setSearching] = useState(false)
  const answerLock = useRef(false); const searchSerial = useRef(0); const previousQuestionId = useRef<string | null>(null)
  const mountedRef = useRef(true); const focusedRef = useRef(true); const playRequestSerial = useRef(0)

  const isScreenActive = useCallback(() => mountedRef.current && focusedRef.current, [])
  const isCurrentPlayRequest = useCallback((requestSerial: number) => isScreenActive() && playRequestSerial.current === requestSerial, [isScreenActive])

  useFocusEffect(useCallback(() => {
    focusedRef.current = true
    return () => { focusedRef.current = false; playRequestSerial.current += 1 }
  }, []))

  useEffect(() => () => { mountedRef.current = false; focusedRef.current = false; playRequestSerial.current += 1 }, [])

  const stopAudio = useCallback(() => { pauseAudio(player) }, [player])
  const reload = useCallback(async () => {
    if (!sessionId) { if (isScreenActive()) { setError('缺少听听场次'); setLoading(false) }; return }
    try {
      const next = await entertainmentApi.session(sessionId)
      if (isScreenActive()) { setSession(next); setError(null) }
    } catch (caught) {
      if (isScreenActive()) setError(caught instanceof ApiError ? caught.message : '无法读取听听场次')
    } finally {
      if (isScreenActive()) setLoading(false)
    }
  }, [isScreenActive, sessionId])

  useEffect(() => { void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => undefined); void reload() }, [reload])
  useEffect(() => { const subscription = AppState.addEventListener('change', (state) => { if (state !== 'active' && isScreenActive()) pauseAudio(player) }); return () => subscription.remove() }, [isScreenActive, player])
  useEffect(() => {
    const questionId = session?.question?.publicId || null
    if (previousQuestionId.current !== questionId) { previousQuestionId.current = questionId; playRequestSerial.current += 1; stopAudio(); setAnswerText(''); setCandidates([]); setAudioError(null) }
  }, [session?.question?.publicId, stopAudio])

  useEffect(() => {
    if (session?.mode !== 'EXPERT' || answerText.trim().length < 1) { setCandidates([]); setSearching(false); return }
    const serial = ++searchSerial.current; setSearching(true)
    const timer = setTimeout(() => { entertainmentApi.search(answerText.trim()).then((data) => { if (serial === searchSerial.current && isScreenActive()) setCandidates(data.candidates) }).catch(() => { if (serial === searchSerial.current && isScreenActive()) setCandidates([]) }).finally(() => { if (serial === searchSerial.current && isScreenActive()) setSearching(false) }) }, 280)
    return () => clearTimeout(timer)
  }, [answerText, isScreenActive, session?.mode])

  const requestPlay = async () => {
    if (!session?.question || busy || result || session.status !== 'IN_PROGRESS') return
    const requestSerial = playRequestSerial.current + 1
    playRequestSerial.current = requestSerial
    setBusy(true); setAudioError(null)
    try {
      const playback = await entertainmentApi.play(session)
      if (!isCurrentPlayRequest(requestSerial)) return
      if (playback.cheatDetected) { await reload(); if (isCurrentPlayRequest(requestSerial)) setError('本场状态异常，已从服务端刷新'); return }
      if (!playback.audioUrl) { await reload(); if (isCurrentPlayRequest(requestSerial)) setAudioError('本题暂时没有可播放音频，请稍后重试'); return }
      if (!isCurrentPlayRequest(requestSerial)) return
      setSession((current) => current?.question ? { ...current, expiresAt: playback.expiresAt, totalPlayCount: current.totalPlayCount + 1, question: { ...current.question, playCount: playback.playCount, remainingPlayCount: playback.remainingPlayCount, answerDeadlineAt: playback.answerDeadlineAt, answerAvailableAt: playback.answerAvailableAt } } : current)
      const audioSource = entertainmentApi.audioSource(playback.audioUrl)
      if (!replaceAudioSource(player, audioSource)) { if (isCurrentPlayRequest(requestSerial)) setAudioError('本题暂时没有可播放音频，请稍后重试'); return }
      player.play()
    } catch (caught) { if (isCurrentPlayRequest(requestSerial)) setAudioError(caught instanceof ApiError ? caught.message : '音频播放请求失败') }
    finally { if (isCurrentPlayRequest(requestSerial)) setBusy(false) }
  }

  const submitAnswer = async (answer: { optionKey?: string; answerText?: string; skip?: boolean }) => {
    if (!session?.question || answerLock.current || result || session.status !== 'IN_PROGRESS') return
    answerLock.current = true; playRequestSerial.current += 1; setBusy(true); setError(null); pauseAudio(player)
    try {
      const next = await entertainmentApi.answer(session, answer)
      if (!isScreenActive()) return
      setResult(next); setSession(next.session)
    }
    catch (caught) {
      if (isScreenActive()) {
        setError(caught instanceof ApiError ? caught.message : '答案提交结果未知，已重新同步场次')
        try { const snapshot = await entertainmentApi.session(session.id); if (isScreenActive()) setSession(snapshot) } catch { /* Keep the original error and let the user retry snapshot. */ }
      }
    } finally { answerLock.current = false; if (isScreenActive()) setBusy(false) }
  }

  const pauseSession = async () => { if (!session || busy) return; playRequestSerial.current += 1; setBusy(true); pauseAudio(player); try { const next = await entertainmentApi.pause(session.id); if (isScreenActive()) setSession(next.session) } catch (caught) { if (isScreenActive()) setError(caught instanceof ApiError ? caught.message : '暂停失败') } finally { if (isScreenActive()) setBusy(false) } }
  const resumeSession = async () => { if (!session || busy) return; playRequestSerial.current += 1; setBusy(true); try { const next = await entertainmentApi.resume(session.id); if (isScreenActive()) setSession(next.session) } catch (caught) { if (isScreenActive()) setError(caught instanceof ApiError ? caught.message : '恢复失败') } finally { if (isScreenActive()) setBusy(false) } }
  const abandon = () => { if (!session || busy) return; const currentSessionId = session.id; Alert.alert('退出本场？', '退出后本场会由服务端标记为放弃。', [{ text: '继续游戏', style: 'cancel' }, { text: '退出', style: 'destructive', onPress: () => { if (!isScreenActive()) return; playRequestSerial.current += 1; setBusy(true); stopAudio(); void (async () => { try { await entertainmentApi.abandon(currentSessionId); if (isScreenActive()) router.replace('/entertainment/listen') } catch (caught) { if (isScreenActive()) setError(caught instanceof ApiError ? caught.message : '退出失败') } finally { if (isScreenActive()) setBusy(false) } })() } }]) }

  if (loading) return <Screen edges={['bottom']}><ActivityIndicator color={theme.colors.accent} style={styles.loader} /></Screen>
  if (!session) return <Screen edges={['bottom']}><ErrorView message={error || '听听场次不存在'} onRetry={() => void reload()} /></Screen>
  const question = session.question
  const ended = session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED'
  return <Screen edges={['bottom']}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <View style={[styles.statusCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <Text style={[styles.mode, { color: theme.colors.text }]}>{session.modeLabel}</Text>
      <Text style={[styles.stats, { color: theme.colors.textMuted }]}>分数 {session.score}　生命 {session.livesRemaining}　连击 {session.currentStreak}</Text>
      <Text style={[styles.stats, { color: theme.colors.textMuted }]}>正确 {session.correctCount}　错误 {session.wrongCount}　第 {session.currentPosition} 题</Text>
    </View>
    {error ? <ErrorView message={error} onRetry={() => void reload()} /> : null}
    {ended ? <View style={styles.center}><Text style={[styles.ended, { color: theme.colors.text }]}>本场已结束</Text><Text style={{ color: theme.colors.textMuted }}>最终得分 {session.score} · 最高连击 {session.maxStreak}</Text><ActionButton label="返回听听" onPress={() => router.replace('/entertainment/listen')} /></View> : null}
    {session.status === 'PAUSED' ? <View style={styles.center}><Text style={[styles.ended, { color: theme.colors.text }]}>本场已暂停</Text><ActionButton disabled={busy} label="恢复游戏" onPress={() => void resumeSession()} /></View> : null}
    {session.status === 'IN_PROGRESS' && question ? <>
      <View style={styles.center}><Text style={[styles.question, { color: theme.colors.text }]}>第 {question.position} 题</Text><Text style={{ color: theme.colors.textMuted }}>{question.playbackDurationSeconds} 秒前奏 · 剩余播放 {question.remainingPlayCount}/{question.maxPlayCount}</Text>
        <ActionButton disabled={busy || Boolean(result) || question.remainingPlayCount <= 0} label={audioStatus.isBuffering ? '缓冲中…' : audioStatus.playing ? '重新播放' : '播放前奏'} onPress={() => void requestPlay()} />
        {audioStatus.isLoaded ? <Pressable onPress={() => audioStatus.playing ? pauseAudio(player) : player.play()}><Text style={[styles.link, { color: theme.colors.accent }]}>{audioStatus.playing ? '暂停音频' : `继续音频 ${Math.round(audioStatus.currentTime)}s`}</Text></Pressable> : null}
        {audioError ? <Text style={[styles.errorText, { color: theme.colors.danger }]}>{audioError}</Text> : null}
      </View>
      {question.answerMode === 'CHOICE' ? <View style={styles.options}>{question.options.map((option) => <Pressable accessibilityRole="button" disabled={busy || Boolean(result)} key={option.key} onPress={() => void submitAnswer({ optionKey: option.key })} style={({ pressed }) => [styles.option, { borderColor: theme.colors.border, backgroundColor: pressed ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={[styles.optionText, { color: theme.colors.text }]}>{option.label}</Text></Pressable>)}</View> : <View style={styles.expert}>
        <TextInput autoCorrect={false} editable={!busy && !result} onChangeText={setAnswerText} placeholder="输入歌曲名" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { color: theme.colors.text, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} value={answerText} />
        {searching ? <ActivityIndicator color={theme.colors.accent} /> : candidates.map((candidate) => <Pressable key={`${candidate.title}-${candidate.albumTitle || ''}`} onPress={() => setAnswerText(candidate.title)} style={[styles.candidate, { borderBottomColor: theme.colors.border }]}><Text style={{ color: theme.colors.text, fontWeight: '700' }}>{candidate.title}</Text><Text style={{ color: theme.colors.textMuted }}>{[candidate.artist, candidate.albumTitle].filter(Boolean).join(' · ')}</Text></Pressable>)}
        <ActionButton disabled={busy || Boolean(result) || !answerText.trim()} label="提交歌名" onPress={() => void submitAnswer({ answerText: answerText.trim() })} />
      </View>}
      <Pressable disabled={busy || Boolean(result)} onPress={() => void submitAnswer({ skip: true })}><Text style={[styles.skip, { color: theme.colors.textMuted }]}>跳过本题</Text></Pressable>
      {result ? <View style={[styles.result, { backgroundColor: result.correct ? theme.colors.accentSoft : theme.colors.surfaceMuted }]}><Text style={[styles.resultTitle, { color: result.correct ? theme.colors.success : theme.colors.danger }]}>{result.correct ? `回答正确 +${result.awardedScore}` : '回答错误'}</Text><Text style={{ color: theme.colors.text }}>正确答案：{result.correctSongTitle}{result.correctSongArtist ? ` · ${result.correctSongArtist}` : ''}</Text><ActionButton label={result.session.status === 'IN_PROGRESS' ? '继续下一题' : '查看本场结果'} onPress={() => setResult(null)} /></View> : null}
      <View style={styles.controls}><ActionButton disabled={busy} label="暂停本场" secondary onPress={() => void pauseSession()} /><ActionButton disabled={busy} label="退出本场" secondary onPress={abandon} /></View>
    </> : null}
  </ScrollView></Screen>
}

function ActionButton({ label, onPress, disabled = false, secondary = false }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  const theme = useAppTheme(); return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, { backgroundColor: secondary ? theme.colors.surface : theme.colors.accent, borderColor: secondary ? theme.colors.border : theme.colors.accent, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }]}><Text style={{ color: secondary ? theme.colors.text : theme.colors.surface, fontWeight: '800' }}>{label}</Text></Pressable>
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 36 }, loader: { marginTop: 80 }, statusCard: { borderWidth: 1, borderRadius: 12, padding: 15, marginBottom: 16 }, mode: { fontSize: 21, fontWeight: '800' }, stats: { fontSize: 14, marginTop: 7 }, center: { alignItems: 'center', gap: 10, paddingVertical: 16 }, question: { fontSize: 22, fontWeight: '800' }, ended: { fontSize: 22, fontWeight: '800' },
  button: { borderWidth: 1, borderRadius: 9, minHeight: 44, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, link: { fontWeight: '700', paddingVertical: 7 }, errorText: { textAlign: 'center' }, options: { gap: 10, paddingVertical: 12 }, option: { borderWidth: 1, borderRadius: 10, padding: 15 }, optionText: { fontSize: 16, fontWeight: '600' }, expert: { gap: 8, paddingVertical: 12 }, input: { borderWidth: 1, borderRadius: 9, minHeight: 48, paddingHorizontal: 13, fontSize: 16 }, candidate: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 }, skip: { textAlign: 'center', paddingVertical: 14, textDecorationLine: 'underline' }, result: { borderRadius: 10, padding: 15, gap: 6, marginTop: 6 }, resultTitle: { fontSize: 18, fontWeight: '800' }, controls: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 18 },
})
