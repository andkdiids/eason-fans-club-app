import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled, LocalFixtureUnavailable } from '@/src/features/cantonese/components/LocalFixtureGate'
import { useLearningAudioProvider } from '@/src/features/cantonese/audio/provider'
import { formatAudioQaReport } from '@/src/features/cantonese/audio/qa-diagnostic'
import { isQaDiagnosticBuildEnabled } from '@/src/lib/qa-diagnostics'
import { CANTONESE_BEGINNER_COURSE } from '@/src/features/cantonese/content'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import {
  FOUNDATION_LESSON_ID, FOUNDATION_NAME, FOUNDATION_PHRASE_AUDIO_ID, FOUNDATION_QUIZ_START, FOUNDATION_STEP_COUNT,
  FOUNDATION_TITLE, FOUNDATION_TONES, emptyFoundationProgress, nextFoundationProgress, type FoundationProgress,
  foundationLessonResult,
} from '@/src/features/cantonese/foundation'
import { createSecureFoundationRepository } from '@/src/features/cantonese/foundation-repository'
import { ActionButton, CantonesePage, PageHeader, ProgressTrack, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'

const quiz = [
  { prompt: '「茄 ke2」是第几声？', answer: '2', options: ['1', '2', '3', '4'], explanation: 'ke2 是第二声 · 阴上。' },
  { prompt: '「吃 hek3」属于哪一种入声？', answer: '中入', options: ['阴入', '中入', '阳入'], explanation: 'hek3 以 -k 收尾，属于中入；粤拼仍写 3。' },
  { prompt: '听发音，选出声调。', answer: '4', options: ['3', '4', '5', '6'], explanation: '牛 ngau4 是第四声 · 阳平。' },
] as const
const audioQaBuild = isQaDiagnosticBuildEnabled()

export default function FoundationLessonScreen() {
  if (!isLocalCantoneseFixtureEnabled()) return <LocalFixtureUnavailable />
  return <FoundationLessonFixtureScreen />
}

function FoundationLessonFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createSecureFoundationRepository(userId) : null, [userId])
  const learningRepository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const audio = useLearningAudioProvider()
  const stopAudio = audio.stop
  const [progress, setProgress] = useState<FoundationProgress | null>(null)
  const [reviewProgress, setReviewProgress] = useState<FoundationProgress | null>(null)
  const [reviewSummary, setReviewSummary] = useState<{ score: number; best: number | null; count: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [textFallback, setTextFallback] = useState(false)
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null)
  const [audioMessage, setAudioMessage] = useState<string | null>(null)
  const [qaPanelOpen, setQaPanelOpen] = useState(false)
  const [qaCopied, setQaCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const syncCompletion = useCallback(async (completedProgress: FoundationProgress) => {
    if (!learningRepository) return
    const result = foundationLessonResult(completedProgress, CANTONESE_BEGINNER_COURSE.id)
    if (!result) return
    const learningProgress = await learningRepository.getProgress()
    if (!learningProgress.completedLessonIds.includes(FOUNDATION_LESSON_ID)) {
      await learningRepository.completeLesson(FOUNDATION_LESSON_ID, result)
    }
  }, [learningRepository])

  const load = useCallback(async () => {
    if (!repository) { setLoading(false); setError('请先登录后继续学习。'); return }
    setLoading(true)
    try {
      const [stored, review] = await Promise.all([repository.get(), repository.getReviewSession()])
      await syncCompletion(stored)
      if (stored.completedAt && review?.completedAt && learningRepository) {
        const result = foundationLessonResult(review, CANTONESE_BEGINNER_COURSE.id)
        if (result) await learningRepository.completeLesson(FOUNDATION_LESSON_ID, result)
        await repository.clearReviewSession()
      }
      setProgress(stored)
      setReviewProgress(stored.completedAt && !review?.completedAt ? review : null)
      if (stored.completedAt && learningRepository) {
        const learning = await learningRepository.getProgress()
        const record = learning.lessonRecords?.[FOUNDATION_LESSON_ID]
        setReviewSummary(record ? { score: record.lastReviewScorePercent ?? 0, best: record.bestScorePercent, count: record.reviewCount } : null)
      }
      setError(null)
    } catch {
      setError('本地学习进度暂时无法读取。')
    } finally {
      setLoading(false)
    }
  }, [learningRepository, repository, syncCompletion])

  const startReview = async () => {
    if (!repository || !learningRepository || !progress?.completedAt || busy) return
    setBusy(true)
    try {
      const fresh = emptyFoundationProgress()
      await repository.saveReviewSession(fresh)
      setReviewProgress(fresh)
      setSelected(null)
      setError(null)
    } catch {
      setError('无法保存重温进度，请重试。')
    } finally {
      setBusy(false)
    }
  }

  const restartFirstLearning = async () => {
    if (!repository || !progress || progress.completedAt || busy) return
    setBusy(true)
    try {
      const fresh = emptyFoundationProgress()
      await repository.save(fresh)
      setProgress(fresh)
      setSelected(null)
      setError(null)
    } catch {
      setError('无法重新开始，请重试。')
    } finally {
      setBusy(false)
    }
  }

  useFocusEffect(useCallback(() => {
    void load()
    return () => stopAudio()
  }, [load, stopAudio]))

  const play = async (audioId: string) => {
    setAudioMessage(null)
    setQaCopied(false)
    const result = await audio.play(audioId)
    if (result === 'PLAYING') setActiveAudioId(audioId)
    else {
      setActiveAudioId(null)
      if (audioId === FOUNDATION_TONES[3].audioId) setTextFallback(true)
      setAudioMessage('这段粤语音频暂时不可用。可以继续阅读，稍后重试播放。')
    }
  }

  const advance = async (answer?: boolean) => {
    if (!repository || !progress || busy) return
    setBusy(true)
    setError(null)
    try {
      if (reviewProgress && learningRepository) {
        const next = nextFoundationProgress(reviewProgress, answer)
        await repository.saveReviewSession(next)
        if (next.completedAt && learningRepository) {
          const result = foundationLessonResult(next, CANTONESE_BEGINNER_COURSE.id)
          if (result) {
            const learning = await learningRepository.completeLesson(FOUNDATION_LESSON_ID, result)
            const record = learning.lessonRecords?.[FOUNDATION_LESSON_ID]
            setReviewSummary(record ? { score: record.lastReviewScorePercent ?? 0, best: record.bestScorePercent, count: record.reviewCount } : null)
          }
          await repository.clearReviewSession()
          setReviewProgress(null)
        } else setReviewProgress(next)
      } else {
        const next = nextFoundationProgress(progress, answer)
        await repository.save(next)
        await syncCompletion(next)
        setProgress(next)
      }
      setSelected(null)
      setTextFallback(false)
      setActiveAudioId(null)
      setAudioMessage(null)
    } catch {
      setError('进度暂时无法保存，请重试。')
    } finally {
      setBusy(false)
    }
  }

  const visibleProgress = reviewProgress ?? progress
  const step = visibleProgress?.step ?? 0
  const inQuiz = step >= FOUNDATION_QUIZ_START && step < FOUNDATION_STEP_COUNT
  const question = inQuiz ? quiz[step - FOUNDATION_QUIZ_START] : null
  const tone = step >= 2 && step <= 7 ? FOUNDATION_TONES[step - 2] : null
  const completed = Boolean(progress?.completedAt) && !reviewProgress

  return (
    <CantonesePage>
      <PageHeader title={FOUNDATION_TITLE} onBack={() => router.back()} />
      <View style={styles.progress}>
        <ProgressTrack value={step} total={FOUNDATION_STEP_COUNT} />
        <Text style={[styles.progressLabel, { color: theme.colors.textMuted }]}>{completed ? '已完成' : reviewProgress ? `重温中 · ${step + 1} / ${FOUNDATION_STEP_COUNT}` : `${step + 1} / ${FOUNDATION_STEP_COUNT}`}</Text>
      </View>
      {loading ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : error && !progress ? (
        <View style={styles.center}><StatusLine tone="danger">{error}</StatusLine><ActionButton label="重新读取" onPress={() => void load()} /></View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === 0 ? <>
            <SectionLabel>从声音开始</SectionLabel>
            <Text accessibilityRole="header" style={[styles.hero, { color: theme.colors.text }]}>{FOUNDATION_NAME}</Text>
            <Text style={[styles.body, { color: theme.colors.textMuted }]}>先学，再听，再跟着读。熟悉六个声调和三个入声后，才会开始答题。</Text>
            <View style={styles.mnemonic}>{FOUNDATION_TONES.map((item) => <View key={item.audioId} style={styles.mnemonicItem}><Text style={[styles.mnemonicCharacter, { color: theme.colors.text }]}>{item.character}</Text><Text style={[styles.jyutping, { color: theme.colors.textMuted }]}>{item.jyutping}</Text></View>)}</View>
          </> : null}

          {step === 1 ? <>
            <SectionLabel>先认识六调</SectionLabel>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>六种音高走向</Text>
            <Text style={[styles.body, { color: theme.colors.textMuted }]}>粤拼用 1–6 标示声调。先听这六个字，再逐个认识它们的声音。</Text>
            {FOUNDATION_TONES.slice(0, 6).map((item) => <ToneRow key={item.audioId} tone={item} active={activeAudioId === item.audioId} onPlay={() => void play(item.audioId)} />)}
          </> : null}

          {tone ? <>
            <SectionLabel>认识第 {tone.tone} 声 · {tone.category}</SectionLabel>
            <Text accessibilityRole="header" style={[styles.giant, { color: theme.colors.text }]}>{tone.character}</Text>
            <Text style={[styles.giantJyutping, { color: theme.colors.textMuted }]}>{tone.jyutping}</Text>
            <Text style={[styles.body, { color: theme.colors.text }]}>{tone.description}</Text>
            <AudioButton label="播放发音 / 再听一遍" onPress={() => void play(tone.audioId)} />
            <Text style={[styles.note, { color: theme.colors.textMuted }]}>听过后，试着自己读一遍。这里暂不评估发音。</Text>
          </> : null}

          {step === 8 ? <>
            <SectionLabel>再认识入声</SectionLabel>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>不 · 吃 · 辣</Text>
            <Text style={[styles.body, { color: theme.colors.textMuted }]}>“九声六调”不是九条完全不同的音高曲线。阴入、中入、阳入沿用 1、3、6 的调值；入声音节以 -p、-t 或 -k 收尾，听起来较短促。</Text>
            {FOUNDATION_TONES.slice(6).map((item) => <ToneRow key={item.audioId} tone={item} active={activeAudioId === item.audioId} onPlay={() => void play(item.audioId)} />)}
          </> : null}

          {step === 9 ? <>
            <SectionLabel>听一遍</SectionLabel>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>{FOUNDATION_NAME}</Text>
            <Text style={[styles.body, { color: theme.colors.textMuted }]}>先听整句，再点每个字。留意第 1–6 声和最后三个短促的入声。</Text>
            <AudioButton label="播放整句" onPress={() => void play(FOUNDATION_PHRASE_AUDIO_ID)} />
            {FOUNDATION_TONES.map((item) => <ToneRow key={item.audioId} tone={item} active={activeAudioId === item.audioId} onPlay={() => void play(item.audioId)} />)}
          </> : null}

          {step === 10 ? <>
            <SectionLabel>跟着读</SectionLabel>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>听一遍，跟着读一遍</Text>
            <Text style={[styles.body, { color: theme.colors.textMuted }]}>{FOUNDATION_NAME}</Text>
            <AudioButton label="再听整句" onPress={() => void play(FOUNDATION_PHRASE_AUDIO_ID)} />
            <Text style={[styles.note, { color: theme.colors.textMuted }]}>自己跟读即可。本阶段没有录音或发音评分。</Text>
          </> : null}

          {step === 11 ? <>
            <SectionLabel>辨一辨</SectionLabel>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>对比不同声调</Text>
            <Text style={[styles.body, { color: theme.colors.textMuted }]}>依次点两边，比较它们的音高。可以反复听。</Text>
            {[0, 1, 2, 3, 4, 5].map((index) => <ToneRow key={index} tone={FOUNDATION_TONES[index]} active={activeAudioId === FOUNDATION_TONES[index].audioId} onPlay={() => void play(FOUNDATION_TONES[index].audioId)} />)}
          </> : null}

          {step === 12 ? <>
            <SectionLabel>练一练</SectionLabel>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>先自己说出声调</Text>
            <Text style={[styles.body, { color: theme.colors.textMuted }]}>看字、听音，试着说出调号，再对照粤拼。准备好后开始三道小题。</Text>
            {FOUNDATION_TONES.slice(0, 6).map((item) => <ToneRow key={item.audioId} tone={item} active={activeAudioId === item.audioId} onPlay={() => void play(item.audioId)} />)}
          </> : null}

          {question ? <>
            <SectionLabel>答题 · {step - FOUNDATION_QUIZ_START + 1} / 3</SectionLabel>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>{question.prompt}</Text>
            {step === 15 ? <>
              <AudioButton label="播放发音" onPress={() => void play(FOUNDATION_TONES[3].audioId)} />
              {textFallback ? <Text style={[styles.body, { color: theme.colors.text }]}>文字练习：牛是第几声？</Text> : <Pressable accessibilityRole="button" onPress={() => setTextFallback(true)} style={styles.fallbackButton}><Text style={{ color: theme.colors.textMuted, fontSize: 13 }}>音频不可用？改看文字题</Text></Pressable>}
            </> : null}
            <View style={styles.options}>{question.options.map((option) => <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: selected === option }} disabled={selected !== null} onPress={() => setSelected(option)} style={[styles.option, { borderColor: selected === option ? theme.colors.accent : theme.colors.border, backgroundColor: theme.colors.surface }]}><Text style={[styles.optionText, { color: theme.colors.text }]}>{option}</Text></Pressable>)}</View>
            {selected ? <Text accessibilityLiveRegion="polite" style={[styles.feedback, { color: selected === question.answer ? theme.colors.success : theme.colors.danger }]}>{selected === question.answer ? '✓ 答对了。' : `× 正确答案：${question.answer}。`} {question.explanation}</Text> : null}
          </> : null}

          {completed ? <>
            <SectionLabel>{reviewSummary?.count ? '本次重温完成' : '第一课完成'}</SectionLabel>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>{reviewSummary?.count ? '重温完成' : '完成啦'}</Text>
            <Text style={[styles.body, { color: theme.colors.textMuted }]}>九声六调已经学过一遍。首次完成于 {progress?.completedAt ? new Date(progress.completedAt).toLocaleDateString() : '此前'}，可以随时从头重温。</Text>
            {reviewSummary?.count ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>本次成绩 {reviewSummary.score}% · 历史最好 {reviewSummary.best === null ? '暂无记录' : `${reviewSummary.best}%`} · 累计重温 {reviewSummary.count} 次</Text> : null}
          </> : null}

          {audioMessage || audio.error ? <StatusLine tone="danger">{audioMessage || '这段粤语音频暂时无法播放，请稍后重试。'}</StatusLine> : null}
          {audioQaBuild && audio.qaReport ? <View style={styles.qaPanel}>
            <Pressable accessibilityRole="button" onPress={() => setQaPanelOpen((value) => !value)} style={styles.qaAction}>
              <Text style={{ color: theme.colors.accent, fontSize: 13 }}>{qaPanelOpen ? '收起音频诊断' : '查看音频诊断'}</Text>
            </Pressable>
            {qaPanelOpen ? <>
              <Text selectable style={{ color: theme.colors.textMuted, fontSize: 11, lineHeight: 17 }}>
                {formatAudioQaReport(audio.qaReport)}
              </Text>
              <Pressable accessibilityRole="button" onPress={() => {
                void import('expo-clipboard').then(({ setStringAsync }) => setStringAsync(formatAudioQaReport(audio.qaReport!)))
                  .then(() => setQaCopied(true)).catch(() => setQaCopied(false))
              }} style={styles.qaAction}>
                <Text style={{ color: theme.colors.accent, fontSize: 13 }}>{qaCopied ? '已复制脱敏报告' : '复制脱敏报告'}</Text>
              </Pressable>
            </> : null}
          </View> : null}
          {error && progress ? <StatusLine tone="danger">{error}</StatusLine> : null}
          <View style={styles.footer}>{completed ? <><ActionButton label="重温课程" disabled={busy} onPress={() => void startReview()} /><ActionButton label="进入课程" secondary onPress={() => router.replace('/cantonese')} /></> : <><ActionButton label={inQuiz ? '继续' : step === 0 ? reviewProgress ? '从头重温' : '开始学习' : step === 12 ? '开始答题' : '继续'} disabled={busy || (inQuiz && selected === null)} onPress={() => void advance(inQuiz ? selected === question?.answer : undefined)} />{reviewProgress && step > 0 ? <ActionButton label="从头重温" secondary disabled={busy} onPress={() => void startReview()} /> : !progress?.completedAt && step > 0 ? <ActionButton label="重新学习" secondary disabled={busy} onPress={() => void restartFirstLearning()} /> : null}</>}</View>
        </ScrollView>
      )}
    </CantonesePage>
  )
}

function AudioButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.audioButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text, fontSize: 15, fontWeight: '600' }}>▶　{label}</Text></Pressable>
}

function ToneRow({ tone, active, onPlay }: { tone: typeof FOUNDATION_TONES[number]; active: boolean; onPlay: () => void }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" accessibilityLabel={`播放 ${tone.character} ${tone.jyutping}，${tone.category}`} onPress={onPlay} style={[styles.toneRow, { borderBottomColor: theme.colors.border, backgroundColor: active ? theme.colors.surfaceMuted : undefined }]}><Text style={[styles.rowCharacter, { color: theme.colors.text }]}>{tone.character}</Text><View style={styles.rowInfo}><Text style={[styles.rowJyutping, { color: theme.colors.text }]}>{tone.jyutping}</Text><Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{tone.category}</Text></View><Text style={{ color: theme.colors.textMuted, fontSize: 20 }}>▶</Text></Pressable>
}

const styles = StyleSheet.create({
  progress: { paddingHorizontal: 20, paddingTop: 12, gap: 7 },
  progressLabel: { fontSize: 12, textAlign: 'right' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 15, padding: 24 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, gap: 14 },
  hero: { fontSize: 29, lineHeight: 39, fontWeight: '700' },
  heading: { fontSize: 25, lineHeight: 35, fontWeight: '600' },
  giant: { fontSize: 84, lineHeight: 108, fontWeight: '600', marginTop: 22 },
  giantJyutping: { fontSize: 22, marginTop: -10 },
  body: { fontSize: 16, lineHeight: 25 },
  note: { fontSize: 13, lineHeight: 21 },
  mnemonic: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 12 },
  mnemonicItem: { alignItems: 'center', minWidth: 51, gap: 4 },
  mnemonicCharacter: { fontSize: 27, fontWeight: '600' },
  jyutping: { fontSize: 12 },
  audioButton: { borderWidth: 1, borderRadius: 8, minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  toneRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, gap: 16 },
  rowCharacter: { fontSize: 25, width: 42 },
  rowInfo: { flex: 1, gap: 2 },
  rowJyutping: { fontSize: 16, fontWeight: '600' },
  options: { gap: 10, marginTop: 12 },
  fallbackButton: { minHeight: 44, justifyContent: 'center' },
  option: { borderWidth: 1, borderRadius: 8, minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  optionText: { fontSize: 17 },
  feedback: { fontSize: 14, lineHeight: 22, marginTop: 3 },
  footer: { marginTop: 24 },
  qaPanel: { gap: 8, paddingVertical: 8 },
  qaAction: { minHeight: 44, justifyContent: 'center' },
})
