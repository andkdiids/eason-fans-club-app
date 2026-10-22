import { useCallback, useMemo, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_BEGINNER_COURSE } from '@/src/features/cantonese/content'
import { allLessons, nextLessonInReview, nextUnlockedLesson } from '@/src/features/cantonese/engine'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { LearningProgress, MistakeRecord } from '@/src/features/cantonese/domain'
import { ActionButton, CantonesePage, PageHeader, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled, LocalFixtureUnavailable } from '@/src/features/cantonese/components/LocalFixtureGate'

function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(safe / 60)
  const remaining = safe % 60
  return String(minutes).padStart(2, '0') + ':' + String(remaining).padStart(2, '0')
}

export default function LessonResultScreen() {
  if (!isLocalCantoneseFixtureEnabled()) return <LocalFixtureUnavailable />
  return <LocalLessonResultFixtureScreen />
}

function LocalLessonResultFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { mode } = useLocalSearchParams<{ mode?: string }>()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const [progress, setProgress] = useState<LearningProgress | null>(null)
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const lessons = useMemo(() => allLessons(CANTONESE_BEGINNER_COURSE), [])

  const load = useCallback(async () => {
    if (!repository) { setLoading(false); return }
    setLoading(true)
    setLoadError(null)
    try {
      const [nextProgress, records] = await Promise.all([repository.getProgress(), repository.getMistakes()])
      setProgress(nextProgress)
      setMistakes(records)
    } catch {
      setProgress(null)
      setMistakes([])
      setLoadError('本课结果暂时无法读取。')
    } finally {
      setLoading(false)
    }
  }, [repository])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const result = progress?.lastResult
  const completedLesson = result ? lessons.find((lesson) => lesson.id === result.lessonId) : null
  const percent = result && result.answeredCount ? Math.round(result.correctCount * 100 / result.answeredCount) : 0
  const record = result ? progress?.lessonRecords?.[result.lessonId] : null
  const isReview = progress?.lastResultKind === 'REVIEW'
  const retryItems = mistakes.filter((item) => item.lessonId === result?.lessonId && item.mastery !== 'MASTERED').length
  const reviewItinerary = isReview && mode === 'review'
  const nextReviewLesson = reviewItinerary && result && progress ? nextLessonInReview(CANTONESE_BEGINNER_COURSE, result.lessonId, progress.completedLessonIds) : null
  const nextLesson = progress ? nextUnlockedLesson(CANTONESE_BEGINNER_COURSE, progress.completedLessonIds) : null
  const continueLearning = () => {
    if (reviewItinerary && nextReviewLesson) {
      router.replace({ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: nextReviewLesson.id, mode: 'review' } })
    } else if (nextLesson) {
      router.replace({ pathname: '/cantonese/lesson/[lessonId]', params: { lessonId: nextLesson.id } })
    } else {
      router.replace({ pathname: '/cantonese/course/[courseId]', params: { courseId: CANTONESE_BEGINNER_COURSE.id } })
    }
  }

  return (
    <CantonesePage>
      <PageHeader title="本课结果" onBack={() => router.replace('/cantonese')} />
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? <StatusLine>正在读取本地结果…</StatusLine> : result ? (
          <>
            <Text accessibilityRole="header" style={[styles.headline, { color: theme.colors.text }]}>{isReview ? '重温完成' : '完成啦'}</Text>
            <Text style={[styles.lessonName, { color: theme.colors.textMuted }]}>第 {String((completedLesson?.order || 1) + 1).padStart(2, '0')} 课　{result.lessonTitle}</Text>
            <View style={styles.scoreRow}>
              <Text style={[styles.score, { color: theme.colors.text }]}>{result.correctCount} / {result.answeredCount}</Text>
              <Text style={[styles.scoreLabel, { color: theme.colors.textMuted }]}>答对题数</Text>
            </View>
            <View style={[styles.metrics, { borderTopColor: theme.colors.border, borderBottomColor: theme.colors.border }]}>
              <Metric value={percent + '%'} label="正确率" />
              <View style={[styles.metricDivider, { backgroundColor: theme.colors.border }]} />
              <Metric value={isReview && record?.bestScorePercent !== null && record?.bestScorePercent !== undefined ? `${record.bestScorePercent}%` : formatDuration(result.elapsedSeconds)} label={isReview ? '历史最好' : '用时'} />
            </View>
            {isReview ? <Text style={[styles.reviewNote, { color: theme.colors.textMuted }]}>首次完成：{record?.firstCompletedAt ? new Date(record.firstCompletedAt).toLocaleDateString() : '旧版记录未保存时间'} · 累计重温 {record?.reviewCount ?? 0} 次</Text> : null}
            {retryItems > 0 ? <Text style={[styles.reviewNote, { color: theme.colors.textMuted }]}>{retryItems} 道需要复习</Text> : <Text style={[styles.reviewNote, { color: theme.colors.textMuted }]}>这课暂时没有待复习错题。</Text>}
            <View style={styles.actions}>
              <ActionButton
                label={reviewItinerary && nextReviewLesson ? '继续重温下一课' : nextLesson ? '继续下一课' : '返回课程'}
                onPress={continueLearning}
              />
              {retryItems > 0 ? <ActionButton label="复习错题" secondary onPress={() => router.push('/cantonese/review')} /> : null}
            </View>
          </>
        ) : <View style={styles.empty}><StatusLine tone={loadError ? 'danger' : 'muted'}>{loading ? '正在读取本地结果…' : loadError || '还没有完成课程。'}</StatusLine>{loadError ? <ActionButton label="重新读取" onPress={() => void load()} /> : null}<ActionButton label="返回学习首页" onPress={() => router.replace('/cantonese')} /></View>}
      </ScrollView>
    </CantonesePage>
  )
}

function Metric({ value, label }: { value: string; label: string }) {
  const theme = useAppTheme()
  return <View style={styles.metric}><Text style={[styles.metricValue, { color: theme.colors.text }]}>{value}</Text><Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>{label}</Text></View>
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 25, paddingTop: 54, paddingBottom: 36, flexGrow: 1 },
  headline: { fontSize: 32, lineHeight: 41, fontWeight: '600', marginBottom: 8 },
  lessonName: { fontSize: 15, lineHeight: 24 },
  scoreRow: { paddingTop: 42, paddingBottom: 27, alignItems: 'center', gap: 5 },
  score: { fontSize: 43, lineHeight: 54, fontWeight: '600' },
  scoreLabel: { fontSize: 13 },
  metrics: { minHeight: 78, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center' },
  metric: { flex: 1, alignItems: 'center', gap: 4 },
  metricValue: { fontSize: 20, fontWeight: '600' },
  metricLabel: { fontSize: 12 },
  metricDivider: { width: StyleSheet.hairlineWidth, height: 39 },
  reviewNote: { textAlign: 'center', marginTop: 20, fontSize: 14 },
  actions: { gap: 11, marginTop: 35 },
  empty: { flex: 1, justifyContent: 'center', gap: 20, padding: 20 },
})
