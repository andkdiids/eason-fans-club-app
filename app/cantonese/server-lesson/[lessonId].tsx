import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { CantonesePage, PageHeader, ProgressTrack, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { LocalSpeakingPractice } from '@/src/features/cantonese/components/LocalSpeakingPractice'
import { FeedbackSheet, type FeedbackState } from '@/src/features/cantonese/components/FeedbackSheet'
import { useLearningAudioProvider } from '@/src/features/cantonese/audio/provider'
import { isLocalCourseAudioAvailable } from '@/src/features/cantonese/audio/catalog'
import { getCantoneseCourse, getCantoneseProgress, submitCantoneseAnswer, updateCantoneseLessonProgress } from '@/src/features/cantonese/api/course'
import { getQuestionOptions, isPlayableServerAudio, resolveCantoneseLessonAccess, type CantoneseCourseSnapshot, type CantoneseLesson, type CantoneseLessonContent, type CantoneseLessonQuestion, type CantoneseProgressAction, type CantoneseServerProgress } from '@/src/features/cantonese/server-course'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { LessonSessionSnapshot } from '@/src/features/cantonese/domain'
import { useAppTheme } from '@/src/theme'

type RunnerItem = { kind: 'CONTENT'; id: string; content: CantoneseLessonContent } | { kind: 'QUESTION'; id: string; question: CantoneseLessonQuestion }

export default function ServerLessonScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>()
  const { status: authStatus, user } = useAuth()
  const sessionRepository = useMemo(() => user?.id ? createLearningProgressRepository(user.id) : null, [user])
  const audio = useLearningAudioProvider()
  const stopAudio = audio.stop
  const playAudio = audio.play
  const userPlaybackStop = useRef<() => void>(() => undefined)
  const [snapshot, setSnapshot] = useState<CantoneseCourseSnapshot | null>(null)
  const [progress, setProgress] = useState<CantoneseServerProgress | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [audioError, setAudioError] = useState<string | null>(null)
  const [progressError, setProgressError] = useState<string | null>(null)
  const [progressSaving, setProgressSaving] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [questionSelections, setQuestionSelections] = useState<Record<string, string[]>>({})
  const [submittedQuestionIds, setSubmittedQuestionIds] = useState<string[]>([])
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const [answerSaving, setAnswerSaving] = useState(false)
  const [sessionReady, setSessionReady] = useState(false)
  const sessionStartedAt = useRef(new Date().toISOString())

  const load = useCallback(async (pull = false) => {
    if (authStatus === 'booting' || authStatus === 'restoring') {
      setLoading(true)
      return
    }
    if (authStatus !== 'authenticated') {
      setSnapshot(null)
      setProgress(null)
      setLoading(false)
      setError(authStatus === 'network-error' ? '登录状态暂时无法恢复，请检查网络后重试。' : '登录后即可读取正式课程。')
      return
    }
    if (pull) setRefreshing(true)
    else setLoading(true)
    setError(null)
    setSessionReady(false)
    try {
      if (!user?.id) throw new ApiError(401, 'UNAUTHENTICATED', '请先登录')
      const [next, sessionResult] = await Promise.all([
        getCantoneseCourse(),
        sessionRepository ? sessionRepository.getSession(lessonId).catch(() => null) : Promise.resolve(null),
      ])
      const nextProgress = await getCantoneseProgress(user.id, next.source)
      setProgress(nextProgress)
      if (next.source !== 'LOCAL_BUNDLED_V2' && !next.approvedOnly) throw new Error('COURSE_CONTRACT_NOT_APPROVED_ONLY')
      if (!nextProgress) throw new Error('PROGRESS_CONTRACT_INVALID')
      let currentProgress = nextProgress
      const access = resolveCantoneseLessonAccess(next.lessons, currentProgress)[lessonId]
      const lessonProgress = currentProgress.lessons.find((item) => item.lessonId === lessonId)
      const savedSession = sessionResult
      const nextLesson = next.lessons.find((item) => item.id === lessonId)
      const nextSequence: RunnerItem[] = nextLesson ? [
        ...nextLesson.content.map((content) => ({ kind: 'CONTENT' as const, id: content.id, content })),
        ...nextLesson.questions.map((question) => ({ kind: 'QUESTION' as const, id: question.id, question })),
      ] : []
      const answeredIds = lessonProgress?.answeredQuestionIds ?? []
      const savedSelections = savedSession?.selectedOptionsByQuestion ?? {}
      let resumeIndex = Math.min(savedSession?.currentSequenceIndex ?? 0, Math.max(0, nextSequence.length - 1))
      while (resumeIndex < nextSequence.length - 1) {
        const item = nextSequence[resumeIndex]
        if (item.kind !== 'QUESTION' || !isGradeableQuestion(item.question) || !answeredIds.includes(item.id)) break
        resumeIndex += 1
      }
      setProgressError(null)
      if ((nextProgress.source === 'SERVER' || nextProgress.source === 'LOCAL_ONLY') && access === 'AVAILABLE' && !lessonProgress?.startedAt) {
        try {
          currentProgress = await updateCantoneseLessonProgress(user.id, lessonId, 'START', next.source)
        } catch {
          setProgressError('学习进度暂时未同步，完成课程时可重试。')
        }
      }
      setSnapshot(next)
      setProgress(currentProgress)
      setSubmittedQuestionIds(answeredIds)
      setCurrentIndex(resumeIndex)
      setQuestionSelections(savedSelections)
      setFeedback(null)
      sessionStartedAt.current = savedSession?.startedAt ?? new Date().toISOString()
      setAudioError(null)
      setSessionReady(true)
    } catch (cause) {
      setSnapshot(null)
      setSessionReady(false)
      setError(lessonLoadErrorText(cause))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [authStatus, lessonId, sessionRepository, user])

  useFocusEffect(useCallback(() => {
    void load()
    return () => {
      userPlaybackStop.current()
      stopAudio()
    }
  }, [stopAudio, load]))

  const lesson = snapshot?.lessons.find((item) => item.id === lessonId) ?? null
  const access = snapshot && lesson && progress ? resolveCantoneseLessonAccess(snapshot.lessons, progress)[lesson.id] : null
  const questionsRequired = Boolean(lesson && lesson.assessmentAvailability === 'READY' && lesson.approvedQuestionCount > 0)
  const requiredQuestionIds = lesson?.questions
    .filter((question) => isGradeableQuestion(question))
    .map((question) => question.id) ?? []
  const unansweredRequiredQuestion = requiredQuestionIds.some((id) => !submittedQuestionIds.includes(id))
  const sequence = useMemo<RunnerItem[]>(() => lesson ? [
    ...lesson.content.map((content) => ({ kind: 'CONTENT' as const, id: content.id, content })),
    ...lesson.questions.map((question) => ({ kind: 'QUESTION' as const, id: question.id, question })),
  ] : [], [lesson])
  const current = sequence[currentIndex] ?? null
  const currentNeedsAnswer = current?.kind === 'QUESTION' && isGradeableQuestion(current.question)
  const currentIsAnswered = current?.kind === 'QUESTION' && submittedQuestionIds.includes(current.id)

  useEffect(() => {
    if (!sessionReady || !sessionRepository || !lessonId) return
    const session: LessonSessionSnapshot = {
      lessonId,
      currentExerciseIndex: 0,
      currentSequenceIndex: currentIndex,
      selectedOptionsByQuestion: questionSelections,
      answers: [],
      startedAt: sessionStartedAt.current,
      updatedAt: new Date().toISOString(),
    }
    void sessionRepository.saveSession(session).catch(() => setProgressError('续学位置暂时无法保存；已提交的答题记录仍已保留。'))
  }, [currentIndex, lessonId, questionSelections, sessionReady, sessionRepository])

  const syncProgress = async (action: CantoneseProgressAction) => {
    if (!user?.id) throw new ApiError(401, 'UNAUTHENTICATED', '请先登录')
    setProgressSaving(true)
    try {
      const updated = await updateCantoneseLessonProgress(user.id, lessonId, action, snapshot?.source ?? (progress?.source === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : undefined))
      setProgress(updated)
      setProgressError(null)
      return updated
    } catch (cause) {
      setProgressError(progressErrorText(cause))
      throw cause
    } finally {
      setProgressSaving(false)
    }
  }

  const markTeachingComplete = async () => {
    let current = progress
    if (!current?.lessons.find((item) => item.lessonId === lessonId)?.startedAt) {
      current = await syncProgress('START')
    }
    if (!current.lessons.find((item) => item.lessonId === lessonId)?.teachingCompletedAt) {
      current = await syncProgress('TEACHING_COMPLETE')
    }
    return current
  }

  const advance = async () => {
    if (currentNeedsAnswer && !currentIsAnswered) {
      setProgressError('请先提交这题的答案，再继续。')
      return
    }
    if (current?.kind === 'CONTENT' && lesson && currentIndex === lesson.content.length - 1 && sequence[currentIndex + 1]?.kind === 'QUESTION') {
      try {
        await markTeachingComplete()
      } catch {
        return
      }
    }
    setProgressError(null)
    setCurrentIndex((index) => Math.min(sequence.length - 1, index + 1))
    userPlaybackStop.current()
    stopAudio()
  }

  const submitAnswer = async () => {
    if (current?.kind !== 'QUESTION' || !currentNeedsAnswer || currentIsAnswered || !user?.id) return
    const selectedIds = questionSelections[current.question.id] ?? []
    if (!selectedIds.length) {
      setProgressError('请选择答案后再检查。')
      return
    }
    setAnswerSaving(true)
    setProgressError(null)
    try {
      const result = await submitCantoneseAnswer(current.question.id, selectedIds, 'LESSON', {
        userId: user.id,
        source: progress?.source === 'LOCAL_ONLY' ? 'LOCAL_ONLY' : snapshot?.source,
      })
      setSubmittedQuestionIds((ids) => ids.includes(current.question.id) ? ids : [...ids, current.question.id])
      setFeedback({
        advance: true,
        response: {
          correct: result.correct,
          answer: result.answer,
          correctAnswer: result.correctAnswer,
          ...(result.explanation ? { explanation: result.explanation } : {}),
        },
      })
    } catch (cause) {
      setProgressError(answerErrorText(cause))
    } finally {
      setAnswerSaving(false)
    }
  }

  const continueAfterFeedback = () => {
    setFeedback(null)
    if (currentIndex < sequence.length - 1) {
      setCurrentIndex((index) => index + 1)
      userPlaybackStop.current()
      stopAudio()
    }
  }

  const completeLesson = async () => {
    if (!lesson || !progress) return
    if (questionsRequired && lesson.questions.length < lesson.approvedQuestionCount) {
      setProgressError('題目尚未完整載入，請刷新课程后重试。')
      return
    }
    if (questionsRequired && unansweredRequiredQuestion) {
      setProgressError('請先完成所有可答題目；跟讀題不需要評分。')
      return
    }
    try {
      let current = await markTeachingComplete()
      if (questionsRequired && !current.lessons.find((item) => item.lessonId === lessonId)?.questionsCompletedAt) {
        current = await syncProgress('QUESTIONS_COMPLETE')
      }
      current = await syncProgress('COMPLETE')
      setProgress(current)
      setProgressError(null)
      setSessionReady(false)
      await sessionRepository?.clearSession(lessonId).catch(() => undefined)
      router.replace({ pathname: '/cantonese/result', params: { lessonId } })
    } catch {
      // The Server response is authoritative; the screen remains retryable.
    }
  }
  const playReference = async (audioId: string, lessonAudio: LessonAudioStatus) => {
    if (!isLocalCourseAudioAvailable(audioId) && !isPlayableServerAudio(audioId, lessonAudio.audio)) return
    userPlaybackStop.current()
    stopAudio()
    const result = await playAudio(audioId, { approvedReadyServerAsset: true })
    setAudioError(result === 'PLAYING' ? null : '标准音频暂时无法播放，请刷新后重试。')
  }

  if (loading) {
    return <CantonesePage><PageHeader title="粤语课程" onBack={() => router.back()} /><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><StatusLine>正在读取粤语课程…</StatusLine></View></CantonesePage>
  }

  if (error) {
    return <CantonesePage><PageHeader title="粤语课程" onBack={() => router.back()} /><View style={styles.center}><StatusLine tone="danger">{error}</StatusLine>{progress?.source === 'CACHE' ? <StatusLine>上次服务器同步：已完成 {progress.lessons.filter((item) => item.state === 'COMPLETED').length} 课；离线状态下不能继续新的课程。</StatusLine> : null}<Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>重试</Text></Pressable></View></CantonesePage>
  }

  if (!lesson || (snapshot?.source !== 'LOCAL_BUNDLED_V2' && !snapshot?.approvedOnly) || access === 'NOT_RELEASED' || access === null) {
    return <CantonesePage><PageHeader title="粤语课程" onBack={() => router.back()} /><View style={styles.center}><Text style={[styles.heading, { color: theme.colors.text }]}>暂未开放</Text><StatusLine>课程正式内容准备好后会自动显示。</StatusLine><Pressable accessibilityRole="button" onPress={() => void load(true)} style={styles.retry}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>刷新课程</Text></Pressable></View></CantonesePage>
  }

  if (access === 'LOCKED') {
    return <CantonesePage><PageHeader title={lesson.title} onBack={() => router.back()} /><View style={styles.center}><StatusLine>完成前置课程后解锁。</StatusLine></View></CantonesePage>
  }

  if (!sequence.length) {
    return <CantonesePage><PageHeader title={lesson.title} onBack={() => router.back()} /><View style={styles.center}><Text style={[styles.heading, { color: theme.colors.text }]}>课程内容准备中</Text><StatusLine>目前没有可显示的已审核教学内容。</StatusLine></View></CantonesePage>
  }

  return (
    <CantonesePage>
      <PageHeader title={`Lesson ${String(lesson.lessonNumber).padStart(2, '0')}`} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      >
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.text }]}>{lesson.title}</Text>
        {lesson.description ? <Text style={[styles.description, { color: theme.colors.textMuted }]}>{lesson.description}</Text> : null}
        <View style={styles.progress}>
          <ProgressTrack value={currentIndex + 1} total={sequence.length} />
          <Text style={[styles.counter, { color: theme.colors.textMuted }]}>{currentIndex + 1} / {sequence.length}</Text>
        </View>

        {current?.kind === 'CONTENT' ? <ContentStep
          content={current.content}
          lesson={lesson}
          userId={user?.id ?? ''}
          onPlay={(id) => void playReference(id, lesson)}
          onRegisterUserPlayback={(stopper) => { userPlaybackStop.current = stopper }}
          onBeforeUserPlayback={() => { audio.stop() }}
          onBeforeRecording={() => { audio.stop() }}
        /> : null}
        {current?.kind === 'QUESTION' ? <QuestionStep
          question={current.question}
          lesson={lesson}
          speakingContent={lesson.content.find((item) => item.id === current.question.speakingReferenceId) ?? null}
          selectedIds={questionSelections[current.question.id] ?? []}
          answered={submittedQuestionIds.includes(current.question.id)}
          answerSaving={answerSaving}
          setSelectedIds={(ids) => setQuestionSelections((existing) => ({ ...existing, [current.question.id]: ids }))}
          userId={user?.id ?? ''}
          onPlay={(id) => void playReference(id, lesson)}
          onRegisterUserPlayback={(stopper) => { userPlaybackStop.current = stopper }}
          onBeforeUserPlayback={() => { audio.stop() }}
          onBeforeRecording={() => { audio.stop() }}
        /> : null}
        {audioError || audio.error ? <StatusLine tone="danger">{audioError || '标准音频暂时无法播放，请重试。'}</StatusLine> : null}
        {progressError ? <StatusLine tone="danger">{progressError}</StatusLine> : null}
        {progress?.source === 'LOCAL_ONLY' ? <StatusLine>本机保存的学习进度 · LOCAL_ONLY</StatusLine> : progress?.source === 'CACHE' ? <StatusLine>正在显示上次同步的进度；离线状态不会开放新的课程。</StatusLine> : null}

        <View style={styles.navigation}>
          <Pressable accessibilityRole="button" disabled={currentIndex === 0 || progressSaving} onPress={() => { setCurrentIndex((index) => Math.max(0, index - 1)); setProgressError(null); userPlaybackStop.current(); audio.stop() }} style={[styles.navButton, { borderColor: theme.colors.border, opacity: currentIndex === 0 || progressSaving ? 0.4 : 1 }]}>
            <Text style={{ color: theme.colors.text }}>上一步</Text>
          </Pressable>
          {(() => {
            const needsSubmit = Boolean(currentNeedsAnswer && !currentIsAnswered)
            const hasNext = currentIndex < sequence.length - 1
            const disabled = answerSaving || progressSaving || (needsSubmit && !questionSelections[(current as Extract<RunnerItem, { kind: 'QUESTION' }>).question.id]?.length) || (!needsSubmit && !hasNext && questionsRequired && (lesson.questions.length < lesson.approvedQuestionCount || unansweredRequiredQuestion))
            const label = needsSubmit ? '检查答案' : hasNext ? '下一步' : progressSaving ? '正在保存…' : '完成本课'
            const onPress = needsSubmit ? () => void submitAnswer() : hasNext ? () => void advance() : () => void completeLesson()
            return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.navButton, { backgroundColor: theme.colors.text, borderColor: theme.colors.text, opacity: disabled ? 0.5 : 1 }]}>
              <Text style={{ color: theme.colors.background, fontWeight: '700' }}>{answerSaving ? '正在判分…' : label}</Text>
            </Pressable>
          })()}
        </View>
      </ScrollView>
      <FeedbackSheet feedback={feedback} onContinue={continueAfterFeedback} />
    </CantonesePage>
  )
}

function progressErrorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'LESSON_LOCKED') return '完成前置课程后才能同步本课进度。'
    if (error.code === 'LESSON_NOT_RELEASED') return '本课暂未开放，课程刷新后再试。'
    if (error.code === 'LESSON_NOT_STARTED') return '课程进度尚未开始，请重试。'
    if (error.code === 'TEACHING_NOT_COMPLETE') return '请先完成本课教学内容。'
    if (error.code === 'QUESTIONS_NOT_READY') return '本课题目尚未开放，暂时无法完成题目部分。'
    if (error.code === 'LEARNING_PARTS_INCOMPLETE') return '请完成本课可用的学习部分后再提交。'
    if (error.status === 401) return '登录状态已失效，请重新登录后同步进度。'
    if (error.status === 403) return '当前账号暂时不能同步学习进度。'
    if (error.status === 404) return '本课暂时不可用，请刷新课程。'
    if (error.status === 429) return '同步请求太频繁，请稍后重试。'
    if (error.status >= 500) return '服务器暂时无法同步进度，请稍后重试。'
    if (error.status === 0) return '网络暂时不可用，请联网后重试。'
  }
  return '学习进度暂时无法保存，请稍后重试。'
}

function lessonLoadErrorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return '登录状态已失效，请重新登录后重试。'
    if (error.status === 403) return '当前账号暂时不能读取正式课程。'
    if (error.status === 404) return '本课已暂时下架，请刷新课程列表。'
    if (error.status === 429) return '请求太频繁，请稍后重试。'
    if (error.status >= 500) return '服务器暂时无法读取课程，请稍后重试。'
    if (error.status === 0) return '网络暂时不可用，请联网后重试。'
  }
  return '课程数据暂时无法读取，请稍后重试。'
}

function answerErrorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return '登录状态已失效，请重新登录后重试。'
    if (error.status === 403) return '当前账号暂时不能提交这道题。'
    if (error.status === 404) return '这道题已暂时下架，请刷新课程。'
    if (error.status === 409) return '课程状态已变化，请刷新后继续。'
    if (error.status === 429) return '提交太频繁，请稍后重试。'
    if (error.status >= 500) return '服务器暂时无法判分，请稍后重试。'
    if (error.status === 0) return '网络暂时不可用，答案尚未提交；联网后可以重试。'
  }
  return '答案暂时无法保存，请稍后重试。'
}

function isGradeableQuestion(question: CantoneseLessonQuestion) {
  return ['SINGLE_SELECT', 'MULTI_SELECT', 'TRUE_FALSE', 'LISTENING'].includes(question.type)
}

type LessonAudioStatus = Pick<CantoneseLesson, 'audio'>

function ContentStep({ content, lesson, userId, onPlay, onRegisterUserPlayback, onBeforeUserPlayback, onBeforeRecording }: {
  content: CantoneseLessonContent
  lesson: LessonAudioStatus
  userId: string
  onPlay: (audioId: string) => void
  onRegisterUserPlayback: (stopper: () => void) => void
  onBeforeUserPlayback: () => void
  onBeforeRecording: () => void
}) {
  const theme = useAppTheme()
  const standardAudioReady = isLocalCourseAudioAvailable(content.audioId ?? '') || isPlayableServerAudio(content.audioId, lesson.audio)
  return (
    <View style={styles.card}>
      <SectionLabel>{content.section ?? content.stageId ?? content.contentType ?? '学习内容'}</SectionLabel>
      {content.title ? <Text style={[styles.itemTitle, { color: theme.colors.text }]}>{content.title}</Text> : null}
      {content.displayText ? <Text style={[styles.displayText, { color: theme.colors.text }]}>{content.displayText}</Text> : content.body ? <Text style={[styles.body, { color: theme.colors.text }]}>{content.body}</Text> : <StatusLine>此条内容暂时没有可显示的文本。</StatusLine>}
      {content.jyutping ? <Text style={[styles.jyutping, { color: theme.colors.textMuted }]}>{content.jyutping}</Text> : null}
      {content.translation ? <Text style={[styles.body, { color: theme.colors.textMuted }]}>{content.translation}</Text> : null}
      {content.explanation ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>{content.explanation}</Text> : null}
      {content.usageNote ? <Text style={[styles.note, { color: theme.colors.textMuted }]}>{content.usageNote}</Text> : null}
      {standardAudioReady && content.audioId ? <Pressable accessibilityRole="button" onPress={() => onPlay(content.audioId!)} style={[styles.audioButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text, fontWeight: '600' }}>▶　播放标准音</Text></Pressable> : content.requiresAudio || content.requiresSpeaking ? <StatusLine>标准音频尚未开放</StatusLine> : null}
      {content.requiresSpeaking ? standardAudioReady && content.displayText && userId ? <LocalSpeakingPractice
        userId={userId}
        contentId={content.id}
        onBeforeRecording={onBeforeRecording}
        onBeforeUserPlayback={onBeforeUserPlayback}
        registerStopPlayback={onRegisterUserPlayback}
      /> : <StatusLine>标准音频准备好后可开始本地跟读。</StatusLine> : null}
    </View>
  )
}

function QuestionStep({ question, lesson, speakingContent, selectedIds, answered, answerSaving, setSelectedIds, userId, onPlay, onRegisterUserPlayback, onBeforeUserPlayback, onBeforeRecording }: {
  question: CantoneseLessonQuestion
  lesson: LessonAudioStatus
  speakingContent: CantoneseLessonContent | null
  selectedIds: string[]
  answered: boolean
  answerSaving: boolean
  setSelectedIds: (ids: string[]) => void
  userId: string
  onPlay: (audioId: string) => void
  onRegisterUserPlayback: (stopper: () => void) => void
  onBeforeUserPlayback: () => void
  onBeforeRecording: () => void
}) {
  const theme = useAppTheme()
  const options = getQuestionOptions(question.options)
  const listeningReady = isLocalCourseAudioAvailable(question.audioId ?? '') || isPlayableServerAudio(question.audioId, lesson.audio)
  const choices = question.type === 'TRUE_FALSE' && options.length === 0
    ? [{ id: 'true', label: '正確' }, { id: 'false', label: '錯誤' }]
    : options

  return (
    <View style={styles.card}>
      <SectionLabel>{question.type === 'UNKNOWN' ? '暂不支持的题型' : question.type === 'SPEAKING' ? '跟读练习 · 不评分' : question.type}</SectionLabel>
      <Text style={[styles.displayText, { color: theme.colors.text }]}>{question.prompt}</Text>
      {question.type === 'UNKNOWN' ? <StatusLine>此题型暂不支持，课程其他内容仍可继续。</StatusLine> : null}
      {question.type === 'LISTENING' && !listeningReady ? <StatusLine>标准音频准备中，此题暂不可用。</StatusLine> : null}
      {question.type === 'LISTENING' && listeningReady && question.audioId ? <Pressable accessibilityRole="button" onPress={() => onPlay(question.audioId!)} style={[styles.audioButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text, fontWeight: '600' }}>▶　播放标准音</Text></Pressable> : null}
      {question.type === 'SPEAKING' ? <StatusLine>此题不评分，只做本地录音和自我对比。</StatusLine> : null}
      {question.type === 'SPEAKING' && speakingContent && userId && (isLocalCourseAudioAvailable(speakingContent.audioId ?? '') || isPlayableServerAudio(speakingContent.audioId, lesson.audio)) && speakingContent.displayText ? <LocalSpeakingPractice
        userId={userId}
        contentId={speakingContent.id}
        onBeforeRecording={onBeforeRecording}
        onBeforeUserPlayback={onBeforeUserPlayback}
        registerStopPlayback={onRegisterUserPlayback}
      /> : question.type === 'SPEAKING' ? <StatusLine>标准音频准备好后可开始本地跟读。</StatusLine> : null}
      {question.type !== 'SPEAKING' && question.type !== 'UNKNOWN' && (question.type !== 'LISTENING' || listeningReady) ? choices.map((option) => {
        const selected = selectedIds.includes(option.id)
        return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => {
          if (answered || answerSaving) return
          if (question.type === 'MULTI_SELECT') setSelectedIds(selected ? selectedIds.filter((id) => id !== option.id) : [...selectedIds, option.id])
          else setSelectedIds([option.id])
        }} disabled={answered || answerSaving} style={[styles.option, { borderColor: selected ? theme.colors.accent : theme.colors.border, backgroundColor: theme.colors.surface, opacity: answered ? 0.7 : 1 }]}>
          <Text style={{ color: theme.colors.text }}>{selected ? '✓　' : ''}{option.label}</Text>
        </Pressable>
      }) : null}
      {answered ? <StatusLine>这题已有答题记录。</StatusLine> : null}
      {question.type === 'UNKNOWN' ? <StatusLine>此题型不参与本课必做进度。</StatusLine> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 13, padding: 25 },
  retry: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 6 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36, flexGrow: 1, gap: 14 },
  heading: { fontSize: 23, lineHeight: 32, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 22 },
  progress: { gap: 7, marginTop: 4 },
  counter: { textAlign: 'right', fontSize: 12 },
  card: { gap: 11, paddingVertical: 10 },
  itemTitle: { fontSize: 18, lineHeight: 25, fontWeight: '700' },
  displayText: { fontSize: 20, lineHeight: 30, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 25 },
  jyutping: { fontSize: 16, lineHeight: 23 },
  note: { fontSize: 13, lineHeight: 20 },
  audioButton: { minHeight: 46, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, justifyContent: 'center', paddingHorizontal: 13 },
  option: { minHeight: 45, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, justifyContent: 'center', paddingHorizontal: 13 },
  navigation: { marginTop: 'auto', paddingTop: 20, flexDirection: 'row', alignItems: 'center', gap: 9 },
  navButton: { flex: 1, minHeight: 46, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
})
