import { useMemo, useState } from 'react'
import { Redirect, useRouter } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { CANTONESE_LEGACY_LIFE_COURSE } from '@/src/features/cantonese/content'
import { useLearningAudioProvider } from '@/src/features/cantonese/audio/provider'
import type { LearningExercise } from '@/src/features/cantonese/domain'
import { ExerciseRenderer } from '@/src/features/cantonese/components/ExerciseRenderer'
import { FeedbackSheet, type FeedbackState } from '@/src/features/cantonese/components/FeedbackSheet'
import { ActionButton, CantonesePage, Hairline, PageHeader, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled, LocalFixtureUnavailable } from '@/src/features/cantonese/components/LocalFixtureGate'

export default function ExerciseGalleryScreen() {
  if (!isLocalCantoneseFixtureEnabled()) return <LocalFixtureUnavailable />
  return <ExerciseGalleryFixtureScreen />
}

function ExerciseGalleryFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const audio = useLearningAudioProvider()
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const course = CANTONESE_LEGACY_LIFE_COURSE
  const lesson = course.units[0].lessons[0]
  const exercises = useMemo(() => {
    const listen: LearningExercise = {
      id: 'gallery-listen-missing',
      type: 'LISTEN_CHOICE',
      prompt: '试听题型（当前没有课程录音）。',
      audioId: 'gallery.audio.required',
      knowledgeItemIds: ['greeting_morning'],
      choices: [{ id: 'morning', text: '早晨' }, { id: 'hello', text: '你好' }, { id: 'bye', text: '拜拜' }],
      correctChoiceId: 'morning',
    }
    const typed: LearningExercise = {
      id: 'gallery-type',
      type: 'TYPE',
      prompt: '输入「早晨」。',
      knowledgeItemIds: ['greeting_morning'],
      acceptedAnswers: ['早晨'],
      correctAnswer: '早晨',
    }
    const speak: LearningExercise = {
      id: 'gallery-speak-prep',
      type: 'SPEAK_PREP',
      prompt: '跟读准备示例。',
      knowledgeItemIds: ['greeting_morning'],
      modelText: '早晨',
      modelJyutping: 'zou2 san4',
    }
    return [lesson.exercises[0], lesson.exercises[2], listen, lesson.exercises[3], lesson.exercises[4], typed, speak]
  }, [lesson])

  if (!__DEV__) return <Redirect href="/cantonese" />

  return (
    <CantonesePage>
      <PageHeader title="题型预览" onBack={() => router.back()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <StatusLine>仅供 Development / QA；此页不会进入正式课程导航。</StatusLine>
        {exercises.map((exercise) => (
          <View key={exercise.id} style={styles.exercise}>
            <SectionLabel>{exercise.type}</SectionLabel>
            <Text style={[styles.prompt, { color: theme.colors.text }]}>{exercise.prompt}</Text>
            <ExerciseRenderer
              audio={audio}
              course={course}
              exercise={exercise}
              onAnswer={(response, advance = true) => setFeedback({ response, advance })}
            />
            <Hairline />
          </View>
        ))}
        <SectionLabel>FEEDBACK</SectionLabel>
        <View style={styles.previewButtons}>
          <ActionButton label="预览正确反馈" secondary onPress={() => setFeedback({ response: { correct: true, answer: '早晨', correctAnswer: '早上好', explanation: '用于早上见面的问候。' }, advance: false })} />
          <ActionButton label="预览错误反馈" secondary onPress={() => setFeedback({ response: { correct: false, answer: '再见', correctAnswer: '早上好', explanation: '「早晨」是早上问候。' }, advance: false })} />
        </View>
        <SectionLabel>RESULT</SectionLabel>
        <View style={styles.result}>
          <Text style={[styles.resultTitle, { color: theme.colors.text }]}>完成啦</Text>
          <Text style={[styles.resultNumber, { color: theme.colors.text }]}>8 / 10</Text>
          <Text style={[styles.resultMeta, { color: theme.colors.textMuted }]}>正确率 80%　·　用时 03:42</Text>
        </View>
      </ScrollView>
      <FeedbackSheet feedback={feedback} onContinue={() => setFeedback(null)} />
    </CantonesePage>
  )
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 42 },
  exercise: { paddingVertical: 17, gap: 9 },
  prompt: { fontSize: 17, lineHeight: 25 },
  previewButtons: { gap: 9, paddingVertical: 8 },
  result: { gap: 5, paddingVertical: 14 },
  resultTitle: { fontSize: 25, fontWeight: '600' },
  resultNumber: { fontSize: 32, fontWeight: '600' },
  resultMeta: { fontSize: 13 },
})
