import { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_BEGINNER_COURSE } from '@/src/features/cantonese/content'
import { allLessons, isLessonUnlocked, playableExercises } from '@/src/features/cantonese/engine'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import { createSecureFoundationRepository } from '@/src/features/cantonese/foundation-repository'
import { FOUNDATION_TITLE, type FoundationProgress } from '@/src/features/cantonese/foundation'
import type { LearningProgress, LessonSessionSnapshot } from '@/src/features/cantonese/domain'
import { ActionButton, CantonesePage, Hairline, PageHeader, ProgressTrack, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled, LocalFixtureUnavailable } from '@/src/features/cantonese/components/LocalFixtureGate'

export default function CourseScreen() {
  if (!isLocalCantoneseFixtureEnabled()) return <LocalFixtureUnavailable />
  return <LocalCourseFixtureScreen />
}

function LocalCourseFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { courseId } = useLocalSearchParams<{ courseId: string }>()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const foundationRepository = useMemo(() => userId ? createSecureFoundationRepository(userId) : null, [userId])
  const [foundation, setFoundation] = useState<FoundationProgress | null>(null)
  const [progress, setProgress] = useState<LearningProgress | null>(null)
  const [sessions, setSessions] = useState<Record<string, LessonSessionSnapshot | null>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const course = courseId === CANTONESE_BEGINNER_COURSE.id ? CANTONESE_BEGINNER_COURSE : null

  const load = useCallback(async () => {
    if (!repository || !foundationRepository || !course) { setLoading(false); return }
    setLoading(true)
    setLoadError(null)
    try {
      const [nextProgress, nextFoundation] = await Promise.all([repository.getProgress(), foundationRepository.get()])
      const pairs = await Promise.all(course.units.flatMap((unit) => unit.lessons.map(async (lesson) => [lesson.id, await repository.getSession(lesson.id)] as const)))
      setProgress(nextProgress)
      setFoundation(nextFoundation)
      setSessions(Object.fromEntries(pairs))
    } catch {
      setProgress(null)
      setFoundation(null)
      setSessions({})
      setLoadError('本地课程进度暂时无法读取。')
    } finally {
      setLoading(false)
    }
  }, [course, foundationRepository, repository])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  if (!course) {
    return <CantonesePage><PageHeader title="课程" onBack={() => router.back()} /><View style={styles.center}><StatusLine tone="danger">没有找到这套课程。</StatusLine></View></CantonesePage>
  }

  const completed = progress?.completedLessonIds || []
  const orderedLessons = allLessons(course)
  const totalLessons = 1 + course.units.reduce((sum, unit) => sum + unit.lessons.length, 0)
  const completedCount = (foundation?.completedAt ? 1 : 0) + completed.filter((id) => course.units.some((unit) => unit.lessons.some((lesson) => lesson.id === id))).length

  return (
    <CantonesePage>
      <PageHeader title={course.title} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        {loadError ? <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retry}><StatusLine tone="danger">{loadError}　点击重试</StatusLine></Pressable> : null}
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{course.subtitle}</Text>
        <View style={styles.summary}>
          <View style={styles.summaryRow}>
            <Text style={[styles.courseTitle, { color: theme.colors.text }]}>{course.title}</Text>
            <Text style={[styles.summaryCount, { color: theme.colors.textMuted }]}>{completedCount} / {totalLessons} 课</Text>
          </View>
          <ProgressTrack value={completedCount} total={totalLessons} />
          {orderedLessons.length > 0 && orderedLessons.every((lesson) => completed.includes(lesson.id)) ? <ActionButton label="从第一课重温全套课程" secondary onPress={() => router.push({ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: orderedLessons[0].id, mode: 'review' } })} /> : null}
        </View>
        <View style={styles.unit}>
          <SectionLabel>基础发音</SectionLabel>
          <Pressable accessibilityRole="button" onPress={() => router.push('/cantonese/foundation')} style={styles.lessonRow}>
            <Text style={[styles.lessonOrder, { color: theme.colors.textMuted }]}>01</Text>
            <View style={styles.lessonInfo}>
              <Text style={[styles.lessonTitle, { color: theme.colors.text }]}>{FOUNDATION_TITLE}</Text>
              <Text style={[styles.lessonMeta, { color: theme.colors.textMuted }]}>{foundation?.completedAt ? '已完成 · 可重温' : foundation?.step ? `继续 · 第 ${foundation.step + 1} 步` : '从这里开始'}</Text>
            </View>
            <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
          </Pressable>
        </View>
        {course.units.slice().sort((a, b) => a.order - b.order).map((unit) => (
          <View key={unit.id} style={styles.unit}>
            <SectionLabel>{String(unit.order).padStart(2, '0')}　{unit.title}</SectionLabel>
            {unit.lessons.slice().sort((a, b) => a.order - b.order).map((lesson, index) => {
              const isCompleted = completed.includes(lesson.id)
              const unlocked = isCompleted || (Boolean(foundation?.completedAt) && isLessonUnlocked(course, lesson.id, completed))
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
                    <Text style={[styles.lessonOrder, { color: theme.colors.textMuted }]}>{String(index + 2).padStart(2, '0')}</Text>
                    <View style={styles.lessonInfo}>
                      <Text style={[styles.lessonTitle, { color: theme.colors.text }]}>{lesson.title}</Text>
                      <Text style={[styles.lessonMeta, { color: theme.colors.textMuted }]}>
                        {isCompleted ? session ? '重温中 · ' + progressValue + ' / ' + exerciseCount + ' 题' : '已完成 · 重温课程' : !unlocked ? '完成基础发音及上一课后开放' : session ? '继续 · ' + progressValue + ' / ' + exerciseCount + ' 题' : '约 ' + lesson.estimatedMinutes + ' 分钟'}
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
        <View style={[styles.upcoming, { borderTopColor: theme.colors.border }]}>
          <Text style={[styles.upcomingTitle, { color: theme.colors.text }]}>后续章节</Text>
          <StatusLine>即将开放</StatusLine>
        </View>
        {loading ? <StatusLine>正在读取本地进度…</StatusLine> : null}
        {!loading && !progress ? <StatusLine tone="danger">本地进度暂时无法读取，请重试。</StatusLine> : null}
      </ScrollView>
    </CantonesePage>
  )
}

const styles = StyleSheet.create({
  retry: { minHeight: 44, justifyContent: 'center', marginBottom: 8 },
  content: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 35 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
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
  upcoming: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 18, gap: 5 },
  upcomingTitle: { fontSize: 14, fontWeight: '600' },
})
