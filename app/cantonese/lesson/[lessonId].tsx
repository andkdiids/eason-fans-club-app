import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_BEGINNER_COURSE, CANTONESE_LOCAL_COURSES } from '@/src/features/cantonese/content'
import { findLesson, isLessonUnlocked, makeLessonResult, playableExercises, scoredExerciseCorrect } from '@/src/features/cantonese/engine'
import { useLearningAudioProvider } from '@/src/features/cantonese/audio/provider'
import { formatAudioQaReport } from '@/src/features/cantonese/audio/qa-diagnostic'
import { isQaDiagnosticBuildEnabled } from '@/src/lib/qa-diagnostics'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import { LessonCompletionGate } from '@/src/features/cantonese/lesson-completion-gate'
import { ToneContourChart } from '@/src/features/cantonese/components/ToneContourChart'
import type { LessonSessionSnapshot, SavedPhrase } from '@/src/features/cantonese/domain'
import { ExerciseRenderer, type ExerciseResponse } from '@/src/features/cantonese/components/ExerciseRenderer'
import { FeedbackSheet, type FeedbackState } from '@/src/features/cantonese/components/FeedbackSheet'
import { ActionButton, CantonesePage, PageHeader, ProgressTrack, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'

type Phase = 'loading' | 'locked' | 'resume' | 'active' | 'saving' | 'complete' | 'error'
const audioQaBuild = isQaDiagnosticBuildEnabled()

export default function LessonScreen() {
  return <LocalLessonFixtureScreen />
}

function LocalLessonFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { lessonId, mode } = useLocalSearchParams<{ lessonId: string; mode?: string }>()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const lessonMatch = CANTONESE_LOCAL_COURSES.map((course) => ({ course, entry: findLesson(course, lessonId || '') })).find((match) => match.entry) || null
  const lessonCourse = lessonMatch?.course || null
  const lesson = lessonMatch?.entry?.lesson || null
  const exercises = useMemo(() => lesson ? playableExercises(lesson) : [], [lesson])
  const completionGate = useMemo(() => ({ lessonId: lesson?.id, gate: new LessonCompletionGate() }), [lesson?.id]).gate
  const audio = useLearningAudioProvider()
  const stopAudio = audio.stop
  const [phase, setPhase] = useState<Phase>('loading')
  const [reviewing, setReviewing] = useState(false)
  const [snapshot, setSnapshot] = useState<LessonSessionSnapshot | null>(null)
  const [resumeSnapshot, setResumeSnapshot] = useState<LessonSessionSnapshot | null>(null)
  const [finishOnResume, setFinishOnResume] = useState(false)
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const [savedIds, setSavedIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [qaPanelOpen, setQaPanelOpen] = useState(false)
  const [qaCopied, setQaCopied] = useState(false)
  const answerLock = useRef(false)
  const finishLock = useRef(false)
  const screenFocused = useRef(false)
  const lessonNumber = String(lesson?.order || 1).padStart(2, '0')

  useFocusEffect(useCallback(() => {
    let active = true
    screenFocused.current = true
    async function initialize() {
      if (!repository || !lessonCourse || !lesson) {
        if (active) { setErrorMessage('没有找到这节课程。'); setPhase('error') }
        return
      }
      if (exercises.length === 0) {
        if (active) { setErrorMessage('本课暂时没有可学习的题目。'); setPhase('error') }
        return
      }
      setPhase('loading')
      setErrorMessage(null)
      try {
        const [progress, saved, storedSession] = await Promise.all([
          repository.getProgress(),
          repository.getSavedItems(),
          repository.getSession(lesson.id),
        ])
        if (!active) return
        setSavedIds(saved.map((item: SavedPhrase) => item.knowledgeItemId))
        const alreadyCompleted = progress.completedLessonIds.includes(lesson.id)
        setReviewing(alreadyCompleted)
        if (!isLessonUnlocked(lessonCourse, lesson.id, progress.completedLessonIds)) {
          setPhase('locked')
          return
        }
        if (storedSession && storedSession.currentExerciseIndex < exercises.length) {
          setResumeSnapshot(storedSession)
          setPhase('resume')
          return
        }
        if (storedSession && storedSession.currentExerciseIndex >= exercises.length) {
          setSnapshot(storedSession)
          setFinishOnResume(true)
          setPhase('active')
          return
        }
        const startedAt = new Date().toISOString()
        const fresh: LessonSessionSnapshot = { lessonId: lesson.id, mode: alreadyCompleted ? 'REVIEW' : 'FIRST', currentExerciseIndex: 0, answers: [], startedAt, updatedAt: startedAt }
        await repository.saveSession(fresh)
        if (active) { setSnapshot(fresh); setPhase('active') }
      } catch {
        if (active) { setErrorMessage('本地学习进度暂时无法读取。'); setPhase('error') }
      }
    }
    void initialize()
    return () => {
      active = false
      screenFocused.current = false
      stopAudio()
    }
  }, [stopAudio, lessonCourse, lesson, exercises, repository]))

  const startOver = useCallback(async () => {
    if (!repository || !lesson) return
    setBusy(true)
    try {
      const startedAt = new Date().toISOString()
      const fresh: LessonSessionSnapshot = { lessonId: lesson.id, mode: reviewing ? 'REVIEW' : 'FIRST', currentExerciseIndex: 0, answers: [], startedAt, updatedAt: startedAt }
      await repository.saveSession(fresh)
      setSnapshot(fresh)
      setResumeSnapshot(null)
      setFeedback(null)
      setPhase('active')
    } catch {
      setErrorMessage('无法保存新的学习进度，请重试。')
    } finally {
      setBusy(false)
    }
  }, [lesson, repository, reviewing])

  const finishLesson = useCallback(async (finalSnapshot: LessonSessionSnapshot) => {
    if (!repository || !lesson || finishLock.current) return
    finishLock.current = true
    setBusy(true)
    setErrorMessage(null)
    setPhase('saving')
    try {
      // The saved final answer timestamp makes retries and process restoration idempotent.
      const completedAt = finalSnapshot.updatedAt
      const result = makeLessonResult({
        courseId: lessonCourse?.id || CANTONESE_BEGINNER_COURSE.id,
        lesson,
        answers: finalSnapshot.answers,
        exerciseCount: exercises.length,
        startedAt: finalSnapshot.startedAt,
        completedAt,
      })
      await completionGate.run(() => repository.completeLesson(lesson.id, result))
      if (!screenFocused.current) return
      setPhase('complete')
      router.replace({ pathname: '/cantonese/result', params: { mode: reviewing && mode === 'review' ? 'review' : 'single' } })
    } catch {
      if (!screenFocused.current) return
      setErrorMessage('本课结果暂时无法保存，请重试。')
      setPhase('error')
    } finally {
      finishLock.current = false
      if (screenFocused.current) setBusy(false)
    }
  }, [completionGate, exercises.length, lesson, lessonCourse, mode, repository, reviewing, router])

  useEffect(() => {
    if (!finishOnResume || !snapshot) return
    setFinishOnResume(false)
    void finishLesson(snapshot)
  }, [finishOnResume, finishLesson, snapshot])

  const submitAnswer = useCallback(async (response: ExerciseResponse, advance = true) => {
    if (!repository || !lesson || !snapshot || answerLock.current) return
    const exercise = exercises[snapshot.currentExerciseIndex]
    if (!exercise) {
      await finishLesson(snapshot)
      return
    }
    answerLock.current = true
    setBusy(true)
    setErrorMessage(null)
    try {
      await repository.recordAnswer({
        lessonId: lesson.id,
        exerciseId: exercise.id,
        knowledgeItemIds: response.knowledgeItemIds || exercise.knowledgeItemIds,
        correct: response.correct,
        answer: response.answer,
      })
      if (advance) {
        const answer = { exerciseId: exercise.id, correct: scoredExerciseCorrect(response.correct, exercise.id, snapshot.wrongExerciseIds), answer: response.answer, answeredAt: new Date().toISOString() }
        const next: LessonSessionSnapshot = {
          ...snapshot,
          currentExerciseIndex: snapshot.currentExerciseIndex + 1,
          answers: [...snapshot.answers, answer],
          updatedAt: answer.answeredAt,
        }
        await repository.saveSession(next)
        setSnapshot(next)
      } else if (!response.correct) {
        const next: LessonSessionSnapshot = {
          ...snapshot,
          wrongExerciseIds: [...new Set([...(snapshot.wrongExerciseIds || []), exercise.id])],
          updatedAt: new Date().toISOString(),
        }
        await repository.saveSession(next)
        setSnapshot(next)
      }
      setFeedback({ response, advance })
    } catch {
      setErrorMessage('答案暂时无法保存，请保持网络或存储空间正常后重试。')
    } finally {
      answerLock.current = false
      setBusy(false)
    }
  }, [exercises, finishLesson, lesson, repository, snapshot])

  const onFeedbackContinue = useCallback(() => {
    const currentFeedback = feedback
    setFeedback(null)
    if (currentFeedback?.advance && snapshot && lesson && snapshot.currentExerciseIndex >= exercises.length) {
      void finishLesson(snapshot)
    }
  }, [exercises.length, feedback, finishLesson, lesson, snapshot])

  const toggleSaved = useCallback(async (knowledgeItemId: string) => {
    if (!repository) return
    try {
      if (savedIds.includes(knowledgeItemId)) {
        await repository.removePhrase(knowledgeItemId)
        setSavedIds((current) => current.filter((id) => id !== knowledgeItemId))
      } else {
        await repository.savePhrase(knowledgeItemId)
        setSavedIds((current) => current.includes(knowledgeItemId) ? current : [...current, knowledgeItemId])
      }
    } catch {
      setErrorMessage('收藏暂时无法保存。')
    }
  }, [repository, savedIds])

  const retryFinish = () => {
    if (snapshot && snapshot.currentExerciseIndex >= exercises.length) void finishLesson(snapshot)
    else setPhase('active')
  }

  if (phase === 'loading') {
    return <CantonesePage><PageHeader title={'第 ' + lessonNumber + ' 课'} onBack={() => router.back()} /><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><StatusLine>正在读取本地进度…</StatusLine></View></CantonesePage>
  }

  if (phase === 'locked') {
    return <CantonesePage><PageHeader title={'第 ' + lessonNumber + ' 课'} onBack={() => router.back()} /><View style={styles.center}><Text style={[styles.screenTitle, { color: theme.colors.text }]}>{lesson?.title}</Text><StatusLine>完成上一课后，这一课就会开放。</StatusLine></View></CantonesePage>
  }

  if (phase === 'resume' && resumeSnapshot && lesson) {
    return (
      <CantonesePage>
        <PageHeader title={'第 ' + lessonNumber + ' 课'} onBack={() => router.back()} />
        <View style={styles.resume}>
          <Text accessibilityRole="header" style={[styles.screenTitle, { color: theme.colors.text }]}>{lesson.title}</Text>
          <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{reviewing ? '本次重温' : '上次学习'}完成 {resumeSnapshot.currentExerciseIndex} / {exercises.length} 题</Text>
          <ActionButton label={reviewing ? '继续重温' : '继续学习'} disabled={busy} onPress={() => { setSnapshot(resumeSnapshot); setPhase('active') }} />
          <ActionButton label={reviewing ? '从头重温' : '重新开始'} secondary disabled={busy} onPress={() => void startOver()} />
        </View>
      </CantonesePage>
    )
  }

  if (phase === 'error') {
    return (
      <CantonesePage>
        <PageHeader title={'第 ' + lessonNumber + ' 课'} onBack={() => router.back()} />
        <View style={styles.center}>
          <StatusLine tone="danger">{errorMessage || '学习进度暂时不可用。'}</StatusLine>
          {snapshot && lesson && snapshot.currentExerciseIndex >= exercises.length ? <ActionButton label="重试保存结果" onPress={retryFinish} /> : <ActionButton label="重新读取" onPress={() => router.replace({ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: lessonId || '', ...(mode === 'review' ? { mode } : {}) } })} />}
        </View>
      </CantonesePage>
    )
  }

  if (phase === 'saving') {
    return <CantonesePage><PageHeader title={'第 ' + lessonNumber + ' 课'} onBack={() => router.back()} /><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><StatusLine>正在保存本课结果…</StatusLine></View></CantonesePage>
  }

  if (phase === 'complete') {
    return <CantonesePage><PageHeader title={'第 ' + lessonNumber + ' 课'} onBack={() => router.back()} /><View style={styles.center}><Text accessibilityRole="header" style={[styles.screenTitle, { color: theme.colors.text }]}>本课已完成</Text><StatusLine>学习结果已保存。</StatusLine><ActionButton label="查看学习结果" onPress={() => router.replace({ pathname: '/cantonese/result', params: { mode: reviewing && mode === 'review' ? 'review' : 'single' } })} /><ActionButton label="返回课程" secondary onPress={() => router.back()} /></View></CantonesePage>
  }

  if (!lesson || !snapshot) return <CantonesePage><PageHeader title="粤语入门" onBack={() => router.back()} /><View style={styles.center}><StatusLine tone="danger">无法打开这一课。</StatusLine></View></CantonesePage>

  if (snapshot.currentExerciseIndex >= exercises.length) {
    return <CantonesePage><PageHeader title={'第 ' + lessonNumber + ' 课'} onBack={() => router.back()} /><View style={styles.center}><StatusLine>本课题目已完成。</StatusLine><ActionButton label={busy ? '正在保存…' : '保存并查看结果'} disabled={busy} onPress={() => void finishLesson(snapshot)} /><ActionButton label="返回课程" secondary onPress={() => router.back()} /></View></CantonesePage>
  }

  const exercise = exercises[snapshot.currentExerciseIndex]
  const currentKnowledgeId = exercise.type === 'INTRO' ? exercise.knowledgeItemId : exercise.knowledgeItemIds[0]
  const position = snapshot.currentExerciseIndex + 1

  return (
    <CantonesePage>
      <PageHeader title={'第 ' + lessonNumber + ' 课'} onBack={() => router.back()} />
      <View style={styles.progressHeader}>
        <ProgressTrack value={snapshot.currentExerciseIndex} total={exercises.length} />
        <Text style={[styles.progressText, { color: theme.colors.textMuted }]}>{reviewing ? '重温中 · ' : ''}{position} / {exercises.length}</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[styles.screenTitle, { color: theme.colors.text }]}>{lesson.title}</Text>
        <Text style={[styles.prompt, { color: theme.colors.text }]}>{exercise.prompt}</Text>
        {lesson.id === 'cantonese-foundation-tone-intro' && snapshot.currentExerciseIndex === 0 ? <ToneContourChart /> : null}
        <View pointerEvents={busy ? 'none' : 'auto'} style={styles.renderer}>
          <ExerciseRenderer
            key={exercise.id}
            audio={audio}
            course={lessonCourse || CANTONESE_BEGINNER_COURSE}
            exercise={exercise}
            isSaved={savedIds.includes(currentKnowledgeId)}
            onAnswer={(response, advance) => void submitAnswer(response, advance)}
            onToggleSave={(knowledgeItemId) => void toggleSaved(knowledgeItemId)}
          />
        </View>
        {errorMessage ? <View style={styles.error}><StatusLine tone="danger">{errorMessage}</StatusLine></View> : null}
        {audioQaBuild && audio.qaReport ? <View style={styles.qaPanel}>
          <Pressable accessibilityRole="button" onPress={() => setQaPanelOpen((value) => !value)} style={styles.qaAction}>
            <Text style={{ color: theme.colors.accent, fontSize: 13 }}>{qaPanelOpen ? '收起音频诊断' : '查看音频诊断'}</Text>
          </Pressable>
          {qaPanelOpen ? <>
            <Text selectable style={{ color: theme.colors.textMuted, fontSize: 11, lineHeight: 17 }}>{formatAudioQaReport(audio.qaReport)}</Text>
            <Pressable accessibilityRole="button" onPress={() => {
              const report = audio.qaReport
              if (!report) return
              void import('expo-clipboard').then(({ setStringAsync }) => setStringAsync(formatAudioQaReport(report)))
                .then(() => setQaCopied(true)).catch(() => setQaCopied(false))
            }} style={styles.qaAction}>
              <Text style={{ color: theme.colors.accent, fontSize: 13 }}>{qaCopied ? '已复制脱敏报告' : '复制脱敏报告'}</Text>
            </Pressable>
          </> : null}
        </View> : null}
      </ScrollView>
      <FeedbackSheet feedback={feedback} onContinue={onFeedbackContinue} />
    </CantonesePage>
  )
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 26 },
  resume: { flex: 1, justifyContent: 'center', paddingHorizontal: 26, gap: 15 },
  screenTitle: { fontSize: 25, lineHeight: 34, fontWeight: '600' },
  subtitle: { fontSize: 15, lineHeight: 23, marginBottom: 8 },
  progressHeader: { paddingHorizontal: 20, paddingTop: 13, gap: 7 },
  progressText: { textAlign: 'right', fontSize: 12 },
  content: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 30, flexGrow: 1 },
  prompt: { fontSize: 19, lineHeight: 28, marginTop: 15 },
  renderer: { flex: 1 },
  error: { marginTop: 20 },
  qaPanel: { marginTop: 18, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#8A9099', gap: 8 },
  qaAction: { minHeight: 44, justifyContent: 'center' },
})
