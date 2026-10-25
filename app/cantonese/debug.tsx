import { useCallback, useMemo, useState } from 'react'
import { Redirect, useRouter } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_LEGACY_LIFE_COURSE } from '@/src/features/cantonese/content'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import { allLessons } from '@/src/features/cantonese/engine'
import { CantonesePage, ActionButton, Hairline, PageHeader, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled, LocalFixtureUnavailable } from '@/src/features/cantonese/components/LocalFixtureGate'

export default function LearningDebuggerScreen() {
  if (!isLocalCantoneseFixtureEnabled()) return <LocalFixtureUnavailable />
  return <LearningDebuggerFixtureScreen />
}

function LearningDebuggerFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const [notice, setNotice] = useState<string | null>(null)
  const course = CANTONESE_LEGACY_LIFE_COURSE
  const lessons = allLessons(course)

  const resetLesson = useCallback(async (lessonId: string) => {
    if (!repository) return
    const lesson = lessons.find((candidate) => candidate.id === lessonId)
    if (!lesson) return
    await repository.resetLesson(lessonId, lesson.exercises.map((exercise) => exercise.id))
    setNotice('已重置：' + lesson.title)
  }, [lessons, repository])

  const resetCourse = useCallback(async () => {
    if (!repository) return
    await repository.resetCourse(lessons.map((lesson) => lesson.id), lessons.flatMap((lesson) => lesson.exercises.map((exercise) => exercise.id)))
    setNotice('已重置这套课程的学习进度和错题。')
  }, [lessons, repository])

  const markComplete = useCallback(async (lessonId: string) => {
    if (!repository) return
    const lesson = lessons.find((candidate) => candidate.id === lessonId)
    if (!lesson) return
    const completedAt = new Date().toISOString()
    await repository.completeLesson(lesson.id, {
      courseId: course.id,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      answeredCount: lesson.exercises.length,
      exerciseCount: lesson.exercises.length,
      correctCount: lesson.exercises.length,
      wrongCount: 0,
      elapsedSeconds: 0,
      completedAt,
    })
    setNotice('QA 标记完成：' + lesson.title)
  }, [course.id, lessons, repository])

  if (!__DEV__) return <Redirect href="/cantonese" />

  return (
    <CantonesePage>
      <PageHeader title="学习调试器" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <StatusLine>仅 Development / QA 可访问。课程内容为本地静态数据。</StatusLine>
        {notice ? <Text style={[styles.notice, { color: theme.colors.success }]}>{notice}</Text> : null}
        <SectionLabel>COURSES</SectionLabel>
        <Text style={[styles.title, { color: theme.colors.text }]}>{course.title}</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{course.id} · {course.type} · {course.contentStatus}</Text>
        <SectionLabel>UNITS / LESSONS</SectionLabel>
        {course.units.map((unit) => (
          <View key={unit.id}>
            <Text style={[styles.unit, { color: theme.colors.text }]}>{unit.id} · {unit.title}</Text>
            {unit.lessons.map((lesson) => (
              <View key={lesson.id} style={styles.lesson}>
                <Text style={[styles.lessonTitle, { color: theme.colors.text }]}>{String(lesson.order).padStart(2, '0')} · {lesson.title}</Text>
                <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{lesson.estimatedMinutes} min · {lesson.exercises.length} exercises</Text>
                <View style={styles.actions}>
                  <ActionButton label="打开课程" secondary onPress={() => router.push({ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: lesson.id } })} />
                  <ActionButton label="QA 标记完成" secondary onPress={() => void markComplete(lesson.id)} />
                  <ActionButton label="重置本课" secondary onPress={() => void resetLesson(lesson.id)} />
                </View>
                {lesson.exercises.map((exercise, index) => (
                  <Text key={exercise.id} style={[styles.exercise, { color: theme.colors.textMuted }]}>
                    {String(index + 1).padStart(2, '0')} · {exercise.type} · {exercise.id}
                    {exercise.type === 'LISTEN_CHOICE' ? ' · ' + exercise.audioId : ''}
                  </Text>
                ))}
                <Hairline />
              </View>
            ))}
          </View>
        ))}
        <SectionLabel>KNOWLEDGE ITEMS</SectionLabel>
        {course.knowledgeItems.map((item) => (
          <Text key={item.id} style={[styles.knowledge, { color: theme.colors.textMuted }]}>{item.id} · {item.text} · {item.jyutping} · {item.audioId || 'AUDIO ID MISSING'}</Text>
        ))}
        <View style={styles.bottom}><ActionButton label="重置整套课程进度" secondary onPress={() => void resetCourse()} /></View>
        <ActionButton label="打开题型预览" secondary onPress={() => router.push('/cantonese/gallery')} />
      </ScrollView>
    </CantonesePage>
  )
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 9, paddingBottom: 40 },
  notice: { fontSize: 14 },
  title: { fontSize: 20, fontWeight: '600' },
  meta: { fontSize: 12, lineHeight: 18 },
  unit: { fontSize: 15, fontWeight: '600', marginTop: 5 },
  lesson: { paddingVertical: 12, gap: 8 },
  lessonTitle: { fontSize: 16, fontWeight: '600' },
  actions: { gap: 7, marginVertical: 6 },
  exercise: { fontSize: 12, lineHeight: 18 },
  knowledge: { fontSize: 12, lineHeight: 18 },
  bottom: { marginTop: 12, marginBottom: 8 },
})
