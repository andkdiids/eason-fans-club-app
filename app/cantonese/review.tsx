import { useCallback, useMemo, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_BEGINNER_COURSE } from '@/src/features/cantonese/content'
import { playableExercises, selectReviewMistakes } from '@/src/features/cantonese/engine'
import { useLearningAudioProvider } from '@/src/features/cantonese/audio/provider'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { LearningExercise, MistakeRecord, SavedPhrase } from '@/src/features/cantonese/domain'
import { ExerciseRenderer, type ExerciseResponse } from '@/src/features/cantonese/components/ExerciseRenderer'
import { FeedbackSheet, type FeedbackState } from '@/src/features/cantonese/components/FeedbackSheet'
import { ActionButton, CantonesePage, PageHeader, ProgressTrack, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled, LocalFixtureUnavailable } from '@/src/features/cantonese/components/LocalFixtureGate'

type ReviewItem = { record: MistakeRecord; exercise: LearningExercise }

export default function ReviewScreen() {
  if (!isLocalCantoneseFixtureEnabled()) return <LocalFixtureUnavailable />
  return <LocalReviewFixtureScreen />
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
      const exercises = new Map<string, LearningExercise>()
      CANTONESE_BEGINNER_COURSE.units.flatMap((unit) => unit.lessons).forEach((lesson) => playableExercises(lesson).forEach((exercise) => exercises.set(exercise.id, exercise)))
      const selected = (exerciseId ? records.filter((record) => record.exerciseId === exerciseId) : selectReviewMistakes(records, 8))
        .map((record) => ({ record, exercise: exercises.get(record.exerciseId) }))
        .filter((item): item is ReviewItem => Boolean(item.exercise))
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
              course={CANTONESE_BEGINNER_COURSE}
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
          <ActionButton label="查看错题集" onPress={() => router.push('/cantonese/mistakes')} />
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
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 34 },
  prompt: { fontSize: 18, lineHeight: 27, marginBottom: 5 },
})
