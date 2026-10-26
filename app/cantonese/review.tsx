import { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { getCantoneseCourse, getCantoneseProgress, getCantoneseReviewQueue, submitCantoneseAnswer, type CantoneseReviewItem } from '@/src/features/cantonese/api/course'
import { CANTONESE_LOCAL_COURSES } from '@/src/features/cantonese/content'
import { allLessons, playableExercises, selectReviewMistakes } from '@/src/features/cantonese/engine'
import { useLearningAudioProvider } from '@/src/features/cantonese/audio/provider'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { Course, LearningExercise, MistakeRecord, SavedPhrase } from '@/src/features/cantonese/domain'
import { ExerciseRenderer, type ExerciseResponse } from '@/src/features/cantonese/components/ExerciseRenderer'
import { FeedbackSheet, type FeedbackState } from '@/src/features/cantonese/components/FeedbackSheet'
import { ActionButton, CantonesePage, PageHeader, ProgressTrack, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled } from '@/src/features/cantonese/components/LocalFixtureGate'

type ReviewItem = { record: MistakeRecord; exercise: LearningExercise; course: Course }

export default function ReviewScreen() {
  const { source } = useLocalSearchParams<{ source?: string }>()
  if (source === 'LEGACY_LOCAL') return <LocalReviewFixtureScreen />
  if (!isLocalCantoneseFixtureEnabled()) return <ServerReviewScreen />
  return <LocalReviewFixtureScreen />
}

function ServerReviewScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { questionId } = useLocalSearchParams<{ questionId?: string }>()
  const { status: authStatus, user } = useAuth()
  const userId = user?.id
  const audio = useLearningAudioProvider()
  const stopAudio = audio.stop
  const [items, setItems] = useState<CantoneseReviewItem[]>([])
  const [index, setIndex] = useState(0)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [correctCount, setCorrectCount] = useState(0)
  const [wrongCount, setWrongCount] = useState(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [progressSource, setProgressSource] = useState<'SERVER' | 'CACHE' | 'LOCAL_ONLY' | null>(null)

  const load = useCallback(async () => {
    if (authStatus === 'booting' || authStatus === 'restoring') return
    if (!userId) {
      setErrorMessage(authStatus === 'network-error' ? '登录状态暂时无法恢复，请检查网络后重试。' : '登录后即可复习个人错题。')
      setItems([])
      setLoading(false)
      return
    }
    setLoading(true)
    setErrorMessage(null)
    setCompleted(false)
    setIndex(0)
    setCorrectCount(0)
    setWrongCount(0)
    setSelectedIds([])
    try {
      const course = await getCantoneseCourse()
      const progress = await getCantoneseProgress(userId, course.source)
      setProgressSource(progress.source)
      const queue = await getCantoneseReviewQueue(questionId ? 'ALL' : 'DUE', questionId ? 1 : 8, questionId, 0, userId, progress.source)
      setItems(queue)
      if (queue.some((item) => item.source === 'LOCAL_ONLY')) setProgressSource('LOCAL_ONLY')
    } catch (cause) {
      setItems([])
      setErrorMessage(reviewErrorText(cause))
    } finally {
      setLoading(false)
    }
  }, [authStatus, questionId, userId])

  useFocusEffect(useCallback(() => {
    void load()
    return () => { void stopAudio() }
  }, [load, stopAudio]))

  const current = items[index]

  const checkAnswer = async () => {
    if (!current || !selectedIds.length || saving) return
    setSaving(true)
    setErrorMessage(null)
    try {
      const result = await submitCantoneseAnswer(current.questionId, selectedIds, 'REVIEW', { userId: user?.id, source: progressSource ?? undefined })
      if (result.correct) setCorrectCount((value) => value + 1)
      else setWrongCount((value) => value + 1)
      setFeedback({ advance: true, response: {
        correct: result.correct,
        answer: result.answer,
        correctAnswer: result.correctAnswer,
        ...(result.explanation ? { explanation: result.explanation } : {}),
      } })
    } catch (cause) {
      setErrorMessage(reviewErrorText(cause))
    } finally {
      setSaving(false)
    }
  }

  const continueReview = () => {
    setFeedback(null)
    setSelectedIds([])
    if (index + 1 >= items.length) setCompleted(true)
    else setIndex((value) => value + 1)
  }

  if (loading) return <CantonesePage><PageHeader title="复习" onBack={() => router.back()} /><View style={styles.center}><StatusLine>正在读取服务器复习队列…</StatusLine></View></CantonesePage>

  if (errorMessage && !items.length) return <CantonesePage><PageHeader title="复习" onBack={() => router.back()} /><View style={styles.empty}><StatusLine tone="danger">{errorMessage}</StatusLine><ActionButton label="重新读取" onPress={() => void load()} /><ActionButton label="返回学习首页" secondary onPress={() => router.replace('/cantonese')} /></View></CantonesePage>

  if (completed) return <CantonesePage><PageHeader title="复习" onBack={() => router.back()} /><View style={styles.finish}><Text accessibilityRole="header" style={[styles.finishTitle, { color: theme.colors.text }]}>复习完成</Text><Text style={[styles.finishScore, { color: theme.colors.text }]}>{correctCount} / {correctCount + wrongCount}</Text><Text style={[styles.finishNote, { color: theme.colors.textMuted }]}>{progressSource === 'LOCAL_ONLY' ? '本机保存 · LOCAL_ONLY' : '本轮答题已由服务器保存。'}</Text><ActionButton label="返回学习首页" onPress={() => router.replace('/cantonese')} /><ActionButton label="再复习一次" secondary onPress={() => void load()} /></View></CantonesePage>

  if (!current) return <CantonesePage><PageHeader title="复习" onBack={() => router.back()} /><View style={styles.empty}><Text accessibilityRole="header" style={[styles.finishTitle, { color: theme.colors.text }]}>{questionId ? '这道错题暂不可用' : '目前没有待复习题'}</Text><StatusLine>答错且仍可复习的题目会从已审核课程中载入。</StatusLine><ActionButton label="查看错题集" onPress={() => router.push('/cantonese/mistakes')} /><ActionButton label="返回学习首页" secondary onPress={() => router.replace('/cantonese')} /></View></CantonesePage>

  return <CantonesePage>
    <PageHeader title="复习" onBack={() => router.back()} />
    <View style={styles.progressHeader}><ProgressTrack value={index + 1} total={items.length} /><Text style={[styles.progressText, { color: theme.colors.textMuted }]}>{index + 1} / {items.length}</Text></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.serverContent}>
      {progressSource === 'LOCAL_ONLY' ? <StatusLine>本机复习 · LOCAL_ONLY</StatusLine> : null}
      <SectionLabel>{current.type === 'MULTI_SELECT' ? '选择所有正确选项' : current.type === 'LISTENING' ? '听音选择' : '选择答案'}</SectionLabel>
      <Text accessibilityRole="header" style={[styles.prompt, { color: theme.colors.text }]}>{current.prompt}</Text>
      {current.knowledge.map((item, itemIndex) => <View key={`${current.questionId}:${itemIndex}`} style={[styles.knowledge, { borderColor: theme.colors.border }]}>
        {item.text ? <Text style={[styles.knowledgeText, { color: theme.colors.text }]}>{item.text}</Text> : null}
        {item.jyutping ? <Text style={[styles.knowledgeJyutping, { color: theme.colors.textMuted }]}>{item.jyutping}</Text> : null}
        {item.meaning ? <Text style={[styles.knowledgeMeaning, { color: theme.colors.textMuted }]}>{item.meaning}</Text> : null}
        {item.audioId ? <Pressable accessibilityRole="button" accessibilityLabel="播放粤语标准音" onPress={() => void audio.play(item.audioId!, { approvedReadyServerAsset: true })} style={[styles.audioButton, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.text }}>▶　播放标准音</Text></Pressable> : null}
      </View>)}
      {current.options.map((option) => {
        const selected = selectedIds.includes(option.id)
        return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected }} disabled={saving} onPress={() => setSelectedIds(current.type === 'MULTI_SELECT' ? selected ? selectedIds.filter((id) => id !== option.id) : [...selectedIds, option.id] : [option.id])} style={[styles.option, { borderColor: selected ? theme.colors.accent : theme.colors.border, opacity: saving ? 0.6 : 1 }]}>
          <Text style={{ color: theme.colors.text }}>{selected ? '✓　' : ''}{option.text}</Text>
        </Pressable>
      })}
      {audio.error ? <StatusLine tone="danger">标准粤语音暂时无法播放，可以重试或继续答题。</StatusLine> : null}
      {errorMessage ? <StatusLine tone="danger">{errorMessage}</StatusLine> : null}
      <Pressable accessibilityRole="button" disabled={!selectedIds.length || saving} onPress={() => void checkAnswer()} style={[styles.submit, { backgroundColor: theme.colors.text, opacity: !selectedIds.length || saving ? 0.5 : 1 }]}><Text style={{ color: theme.colors.background, fontWeight: '700' }}>{saving ? '正在判分…' : '检查答案'}</Text></Pressable>
    </ScrollView>
    <FeedbackSheet feedback={feedback} onContinue={continueReview} />
  </CantonesePage>
}

function reviewErrorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return '登录状态已失效，请重新登录后继续。'
    if (error.status === 403) return '当前账号暂时不能读取个人复习记录。'
    if (error.status === 404) return '这道题已暂时下架。'
    if (error.status === 429) return '请求太频繁，请稍后重试。'
    if (error.status >= 500) return '服务器暂时无法读取复习记录，请稍后重试。'
    if (error.status === 0) return '网络暂时不可用，请联网后重试。'
  }
  return '复习记录暂时无法读取，请稍后重试。'
}

function LocalReviewFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { exerciseId } = useLocalSearchParams<{ exerciseId?: string }>()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const audio = useLearningAudioProvider()
  const stopAudio = audio.stop
  const [items, setItems] = useState<ReviewItem[]>([])
  const [savedIds, setSavedIds] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const [loading, setLoading] = useState(true)
  const [completed, setCompleted] = useState(false)
  const [rightCount, setRightCount] = useState(0)
  const [wrongCount, setWrongCount] = useState(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!repository) return
    setLoading(true)
    setCompleted(false)
    setIndex(0)
    setRightCount(0)
    setWrongCount(0)
    try {
      const [records, saved] = await Promise.all([repository.getMistakes(), repository.getSavedItems()])
      const exercises = new Map<string, { exercise: LearningExercise; course: Course }>()
      CANTONESE_LOCAL_COURSES.forEach((course) => allLessons(course).forEach((lesson) => playableExercises(lesson).forEach((exercise) => exercises.set(exercise.id, { exercise, course }))))
      const selected = (exerciseId ? records.filter((record) => record.exerciseId === exerciseId) : selectReviewMistakes(records, 8))
        .map((record) => ({ record, ...exercises.get(record.exerciseId) }))
        .filter((item): item is ReviewItem => Boolean(item.exercise && item.course))
      setItems(selected)
      setSavedIds(saved.map((item: SavedPhrase) => item.knowledgeItemId))
      setErrorMessage(null)
    } catch {
      setErrorMessage('无法读取本地错题。')
    } finally {
      setLoading(false)
    }
  }, [exerciseId, repository])

  useFocusEffect(useCallback(() => {
    void load()
    return () => stopAudio()
  }, [stopAudio, load]))

  const current = items[index]

  const answer = useCallback(async (response: ExerciseResponse, advance = true) => {
    if (!repository || !current) return
    setErrorMessage(null)
    try {
      await repository.recordAnswer({
        lessonId: current.record.lessonId,
        exerciseId: current.record.exerciseId,
        knowledgeItemIds: response.knowledgeItemIds || current.exercise.knowledgeItemIds,
        correct: response.correct,
        answer: response.answer,
      })
      if (!response.correct) setWrongCount((value) => value + 1)
      else if (advance) setRightCount((value) => value + 1)
      setFeedback({ response, advance })
    } catch {
      setErrorMessage('复习结果暂时无法保存。')
    }
  }, [current, repository])

  const continueReview = () => {
    const advance = feedback?.advance
    setFeedback(null)
    if (!advance) return
    if (index + 1 >= items.length) setCompleted(true)
    else setIndex(index + 1)
  }

  const toggleSaved = async (knowledgeItemId: string) => {
    if (!repository) return
    if (savedIds.includes(knowledgeItemId)) {
      await repository.removePhrase(knowledgeItemId)
      setSavedIds((currentIds) => currentIds.filter((id) => id !== knowledgeItemId))
    } else {
      await repository.savePhrase(knowledgeItemId)
      setSavedIds((currentIds) => currentIds.includes(knowledgeItemId) ? currentIds : [...currentIds, knowledgeItemId])
    }
  }

  return (
    <CantonesePage>
      <PageHeader title="复习" onBack={() => router.back()} />
      {loading ? <View style={styles.center}><StatusLine>正在准备复习…</StatusLine></View> : completed ? (
        <View style={styles.finish}>
          <Text accessibilityRole="header" style={[styles.finishTitle, { color: theme.colors.text }]}>复习完成</Text>
          <Text style={[styles.finishScore, { color: theme.colors.text }]}>{rightCount} / {items.length}</Text>
          <Text style={[styles.finishNote, { color: theme.colors.textMuted }]}>{wrongCount ? wrongCount + ' 次答错已记录，可以之后再练。' : '答错记录已更新。'}</Text>
          <ActionButton label="返回学习首页" onPress={() => router.replace('/cantonese')} />
          <ActionButton label="再复习一次" secondary onPress={() => void load()} />
        </View>
      ) : current ? (
        <>
          <View style={styles.progressHeader}>
            <ProgressTrack value={index} total={items.length} />
            <Text style={[styles.progressText, { color: theme.colors.textMuted }]}>{index + 1} / {items.length}</Text>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={[styles.prompt, { color: theme.colors.text }]}>再做一次：{current.exercise.prompt}</Text>
            <ExerciseRenderer
              key={current.exercise.id}
              audio={audio}
              course={current.course}
              exercise={current.exercise}
              isSaved={savedIds.includes(current.exercise.knowledgeItemIds[0])}
              onAnswer={(response, advance) => void answer(response, advance)}
              onToggleSave={(id) => void toggleSaved(id)}
            />
            {errorMessage ? <StatusLine tone="danger">{errorMessage}</StatusLine> : null}
          </ScrollView>
          <FeedbackSheet feedback={feedback} onContinue={continueReview} />
        </>
      ) : (
        <View style={styles.empty}>
          <Text accessibilityRole="header" style={[styles.finishTitle, { color: theme.colors.text }]}>目前没有待复习题</Text>
          <StatusLine>答错的词句会自动进入复习。完成课程时不会被错题挡住。</StatusLine>
          {errorMessage ? <StatusLine tone="danger">{errorMessage}</StatusLine> : null}
          <ActionButton label="查看错题集" onPress={() => router.push({ pathname: '/cantonese/mistakes', params: { source: 'LEGACY_LOCAL' } })} />
          <ActionButton label="返回学习首页" secondary onPress={() => router.replace('/cantonese')} />
        </View>
      )}
    </CantonesePage>
  )
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  finish: { flex: 1, justifyContent: 'center', paddingHorizontal: 25, gap: 14 },
  finishTitle: { fontSize: 28, lineHeight: 36, fontWeight: '600' },
  finishScore: { fontSize: 38, fontWeight: '600' },
  finishNote: { fontSize: 14, lineHeight: 22 },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 25, gap: 16 },
  progressHeader: { paddingHorizontal: 20, paddingTop: 13, gap: 7 },
  progressText: { textAlign: 'right', fontSize: 12 },
  serverContent: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 34, gap: 11 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 34 },
  prompt: { fontSize: 18, lineHeight: 27, marginBottom: 5 },
  knowledge: { gap: 5, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 7 },
  knowledgeText: { fontSize: 20, lineHeight: 29, fontWeight: '600' },
  knowledgeJyutping: { fontSize: 16, lineHeight: 23 },
  knowledgeMeaning: { fontSize: 14, lineHeight: 21 },
  audioButton: { minHeight: 44, alignSelf: 'flex-start', borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, justifyContent: 'center', paddingHorizontal: 12, marginTop: 6 },
  option: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 13, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, marginBottom: 7 },
  submit: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8, marginTop: 8 },
})
