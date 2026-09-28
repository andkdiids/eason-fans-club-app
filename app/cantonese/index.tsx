import { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_BEGINNER_COURSE } from '@/src/features/cantonese/content'
import { allLessons, dateKeyForShanghai, nextUnlockedLesson, playableExercises, visibleStreakDays } from '@/src/features/cantonese/engine'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { LearningProgress, LessonSessionSnapshot } from '@/src/features/cantonese/domain'
import { ActionButton, CantonesePage, Hairline, PageHeader, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'

export default function CantoneseHomeScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const [progress, setProgress] = useState<LearningProgress | null>(null)
  const [currentLesson, setCurrentLesson] = useState<ReturnType<typeof nextUnlockedLesson>>(null)
  const [session, setSession] = useState<LessonSessionSnapshot | null>(null)
  const [mistakeCount, setMistakeCount] = useState(0)
  const [savedCount, setSavedCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const lessons = useMemo(() => allLessons(CANTONESE_BEGINNER_COURSE), [])

  const load = useCallback(async () => {
    if (!repository) { setLoading(false); setLoadError('请先登录后继续学习。'); return }
    setLoading(true)
    setLoadError(null)
    try {
      const [nextProgress, mistakes, saved] = await Promise.all([
        repository.getProgress(),
        repository.getMistakes(),
        repository.getSavedItems(),
      ])
      const lesson = nextUnlockedLesson(CANTONESE_BEGINNER_COURSE, nextProgress.completedLessonIds)
      const selectedLesson = lesson || lessons[lessons.length - 1] || null
      const nextSession = selectedLesson ? await repository.getSession(selectedLesson.id) : null
      setProgress(nextProgress)
      setCurrentLesson(selectedLesson)
      setSession(nextSession)
      setMistakeCount(mistakes.filter((item) => item.mastery !== 'MASTERED').length)
      setSavedCount(saved.length)
    } catch {
      setProgress(null)
      setCurrentLesson(null)
      setSession(null)
      setLoadError('本地学习进度暂时无法读取。')
    } finally {
      setLoading(false)
    }
  }, [lessons, repository])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const completedCount = progress?.completedLessonIds.filter((id) => lessons.some((lesson) => lesson.id === id)).length || 0
  const todayKey = dateKeyForShanghai(new Date())
  const currentStreak = progress ? visibleStreakDays(progress.streakDays, progress.lastCompletedDay, todayKey) : 0
  const todayLessonCount = progress?.activityDay === todayKey ? progress.activityLessonCount : 0
  const nextLessonNumber = currentLesson ? String(currentLesson.order).padStart(2, '0') : '01'
  const exerciseCount = currentLesson ? playableExercises(currentLesson).length : 0
  const exercisePosition = session ? Math.min(session.currentExerciseIndex, exerciseCount) : 0
  const continueLesson = () => {
    if (currentLesson) router.push({ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: currentLesson.id } })
  }

  return (
    <CantonesePage>
      <PageHeader title="番茄牛腩面不吃辣" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>学几句粤语。</Text>

        <View style={styles.continueSection}>
          <SectionLabel>继续学习</SectionLabel>
          {loading ? <StatusLine>正在读取本地进度…</StatusLine> : loadError ? <><StatusLine tone="danger">{loadError}</StatusLine><ActionButton label="重新读取" onPress={() => void load()} /></> : currentLesson ? (
            <>
              <Text accessibilityRole="header" style={[styles.lessonTitle, { color: theme.colors.text }]}>第 {nextLessonNumber} 课　{currentLesson.title}</Text>
              <Text style={[styles.progressText, { color: theme.colors.textMuted }]}>
                {session ? '做到 ' + exercisePosition + ' / ' + exerciseCount + ' 题' : completedCount + ' / ' + lessons.length + ' 课完成'}
              </Text>
              <ActionButton label={session ? '继续学习' : '开始这一课'} onPress={continueLesson} />
            </>
          ) : <StatusLine>课程内容即将开放。</StatusLine>}
        </View>

        <View style={[styles.stats, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]}>
          <View style={styles.stat}>
            <Text style={[styles.statValue, { color: theme.colors.text }]}>{currentStreak} 天</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>连续学习</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.colors.border }]} />
          <View style={styles.stat}>
            <Text style={[styles.statValue, { color: theme.colors.text }]}>{todayLessonCount} 课</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>今天完成</Text>
          </View>
        </View>

        <View style={styles.links}>
          <MenuRow label="课程" detail="粤语入门" onPress={() => router.push({ pathname: '/cantonese/course/[courseId]', params: { courseId: CANTONESE_BEGINNER_COURSE.id } })} />
          <Hairline />
          <MenuRow label="复习" detail={mistakeCount ? '从错题开始' : '目前没有待复习错题'} onPress={() => router.push('/cantonese/review')} />
          <Hairline />
          <MenuRow label="错题" detail={String(mistakeCount) + ' 道待复习'} onPress={() => router.push('/cantonese/mistakes')} />
          <Hairline />
          <MenuRow label="收藏" detail={String(savedCount) + ' 条词句'} onPress={() => router.push('/cantonese/saved')} />
        </View>

        {!loading && progress?.lastResult ? (
          <Text style={[styles.lastResult, { color: theme.colors.textMuted }]}>
            上次完成：第 {String(lessons.find((lesson) => lesson.id === progress.lastResult?.lessonId)?.order || 1).padStart(2, '0')} 课 · {progress.lastResult.correctCount} / {progress.lastResult.exerciseCount}
          </Text>
        ) : null}
      </ScrollView>
    </CantonesePage>
  )
}

function MenuRow({ label, detail, onPress }: { label: string; detail: string; onPress: () => void }) {
  const theme = useAppTheme()
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.menuRow, { opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[styles.menuLabel, { color: theme.colors.text }]}>{label}</Text>
      <Text style={[styles.menuDetail, { color: theme.colors.textMuted }]}>{detail}　›</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 34 },
  subtitle: { fontSize: 14, lineHeight: 22, marginBottom: 26 },
  continueSection: { gap: 11, paddingBottom: 24 },
  lessonTitle: { fontSize: 22, lineHeight: 31, fontWeight: '600' },
  progressText: { fontSize: 14 },
  stats: { minHeight: 73, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', marginBottom: 21 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 17, fontWeight: '700' },
  statLabel: { fontSize: 12 },
  statDivider: { height: 34, width: StyleSheet.hairlineWidth },
  links: { gap: 0 },
  menuRow: { minHeight: 58, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  menuLabel: { fontSize: 16, fontWeight: '600' },
  menuDetail: { flexShrink: 1, textAlign: 'right', fontSize: 13 },
  lastResult: { marginTop: 24, fontSize: 12 },
})
