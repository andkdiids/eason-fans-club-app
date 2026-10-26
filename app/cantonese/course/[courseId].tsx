import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_LOCAL_COURSES } from '@/src/features/cantonese/content'
import { allLessons, isLessonUnlocked, playableExercises } from '@/src/features/cantonese/engine'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { LearningProgress, LessonSessionSnapshot } from '@/src/features/cantonese/domain'
import { ActionButton, CantonesePage, Hairline, PageHeader, ProgressTrack, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'

export default function CourseScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { courseId } = useLocalSearchParams<{ courseId: string }>()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const course = CANTONESE_LOCAL_COURSES.find((item) => item.id === courseId) || null
  const [progress, setProgress] = useState<LearningProgress | null>(null)
  const [sessions, setSessions] = useState<Record<string, LessonSessionSnapshot | null>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!repository || !course) { setLoading(false); return }
    setLoading(true)
    setLoadError(null)
    try {
      const nextProgress = await repository.getProgress()
      const pairs = await Promise.all(allLessons(course).map(async (lesson) => [lesson.id, await repository.getSession(lesson.id)] as const))
      setProgress(nextProgress)
      setSessions(Object.fromEntries(pairs))
    } catch {
      setProgress(null)
      setSessions({})
      setLoadError('本地课程进度暂时无法读取。')
    } finally {
      setLoading(false)
    }
  }, [course, repository])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  if (!course) {
    return <CantonesePage><PageHeader title="课程" onBack={() => router.back()} /><View style={styles.center}><StatusLine tone="danger">没有找到这套课程。</StatusLine></View></CantonesePage>
  }

  const completed = progress?.completedLessonIds || []
  const orderedLessons = allLessons(course)
  const completedCount = orderedLessons.filter((lesson) => completed.includes(lesson.id)).length

  return (
    <CantonesePage>
      <PageHeader title={course.title} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        {loadError ? <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><StatusLine tone="danger">{loadError}　点击重试</StatusLine></Pressable> : null}
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{course.subtitle}</Text>
        <View style={styles.summary}>
          <View style={styles.summaryRow}>
            <Text style={[styles.courseTitle, { color: theme.colors.text }]}>{course.title}</Text>
            <Text style={[styles.summaryCount, { color: theme.colors.textMuted }]}>{completedCount} / {orderedLessons.length} 课</Text>
          </View>
          <ProgressTrack value={completedCount} total={orderedLessons.length} />
          {orderedLessons.length > 0 && orderedLessons.every((lesson) => completed.includes(lesson.id)) ? <ActionButton label="从第一课重温全套课程" secondary onPress={() => router.push({ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: orderedLessons[0].id, mode: 'review' } })} /> : null}
        </View>
        {course.units.slice().sort((a, b) => a.order - b.order).map((unit) => (
          <View key={unit.id} style={styles.unit}>
            <SectionLabel>{String(unit.order).padStart(2, '0')}　{unit.title}</SectionLabel>
            {unit.lessons.slice().sort((a, b) => a.order - b.order).map((lesson, index) => {
              const isCompleted = completed.includes(lesson.id)
              const unlocked = isCompleted || isLessonUnlocked(course, lesson.id, completed)
              const session = sessions[lesson.id]
              const exerciseCount = playableExercises(lesson).length
              const progressValue = session ? session.currentExerciseIndex : isCompleted ? exerciseCount : 0
              return (
                <View key={lesson.id}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !unlocked }}
                    disabled={!unlocked}
                    onPress={() => router.push({ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: lesson.id, ...(isCompleted ? { mode: 'review' } : {}) } })}
                    style={({ pressed }) => [styles.lessonRow, { opacity: !unlocked ? 0.42 : pressed ? 0.62 : 1 }]}
                  >
                    <Text style={[styles.lessonOrder, { color: theme.colors.textMuted }]}>{String(index + 1).padStart(2, '0')}</Text>
                    <View style={styles.lessonInfo}>
                      <Text style={[styles.lessonTitle, { color: theme.colors.text }]}>{lesson.title}</Text>
                      <Text style={[styles.lessonMeta, { color: theme.colors.textMuted }]}>
                        {isCompleted ? session ? '重温中 · ' + progressValue + ' / ' + exerciseCount + ' 题' : '已完成 · 重温课程' : !unlocked ? '完成上一课后开放' : session ? '继续 · ' + progressValue + ' / ' + exerciseCount + ' 题' : '约 ' + lesson.estimatedMinutes + ' 分钟'}
                      </Text>
                      {unlocked && progressValue > 0 ? <ProgressTrack value={progressValue} total={exerciseCount} /> : null}
                    </View>
                    <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>{unlocked ? '›' : '·'}</Text>
                  </Pressable>
                  {index < unit.lessons.length - 1 ? <Hairline /> : null}
                </View>
              )
            })}
          </View>
        ))}
        {loading ? <View style={styles.loading}><ActivityIndicator color={theme.colors.accent} /><StatusLine>正在读取本地进度…</StatusLine></View> : null}
        {!loading && !progress ? <StatusLine tone="danger">本地进度暂时无法读取，请重试。</StatusLine> : null}
      </ScrollView>
    </CantonesePage>
  )
}

const styles = StyleSheet.create({
  retry: { minHeight: 44, justifyContent: 'center', marginBottom: 8 },
  content: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 35 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loading: { gap: 8 },
  subtitle: { fontSize: 14, marginBottom: 20 },
  summary: { gap: 12, marginBottom: 28 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  courseTitle: { fontSize: 21, fontWeight: '600' },
  summaryCount: { fontSize: 13 },
  unit: { marginBottom: 27 },
  lessonRow: { minHeight: 69, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 10 },
  lessonOrder: { width: 25, fontSize: 13, fontWeight: '700' },
  lessonInfo: { flex: 1, gap: 4 },
  lessonTitle: { fontSize: 16, fontWeight: '600' },
  lessonMeta: { fontSize: 12 },
  chevron: { fontSize: 25, paddingHorizontal: 4 },
})