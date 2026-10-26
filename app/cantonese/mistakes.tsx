import { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { getCantoneseCourse, getCantoneseProgress, getCantoneseReviewQueue, type CantoneseReviewItem } from '@/src/features/cantonese/api/course'
import { useLearningAudioProvider } from '@/src/features/cantonese/audio/provider'
import { CANTONESE_LOCAL_COURSES } from '@/src/features/cantonese/content'
import { correctAnswerForExercise, dateKeyForShanghai } from '@/src/features/cantonese/engine'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { MistakeRecord } from '@/src/features/cantonese/domain'
import { CantonesePage, Hairline, PageHeader, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled } from '@/src/features/cantonese/components/LocalFixtureGate'

type Filter = 'today' | 'recent' | 'mastered'

export default function MistakesScreen() {
  const { source } = useLocalSearchParams<{ source?: string }>()
  if (source === 'LEGACY_LOCAL') return <LocalMistakesFixtureScreen />
  if (!isLocalCantoneseFixtureEnabled()) return <ServerMistakesScreen />
  return <LocalMistakesFixtureScreen />
}

function ServerMistakesScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status: authStatus, user } = useAuth()
  const userId = user?.id
  const audio = useLearningAudioProvider()
  const stopAudio = audio.stop
  const [items, setItems] = useState<CantoneseReviewItem[]>([])
  const [filter, setFilter] = useState<Filter>('today')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [serverOffset, setServerOffset] = useState(0)
  const [progressSource, setProgressSource] = useState<'SERVER' | 'CACHE' | 'LOCAL_ONLY' | null>(null)

  const load = useCallback(async () => {
    if (authStatus === 'booting' || authStatus === 'restoring') return
    if (!userId) {
      setItems([])
      setLoading(false)
      setLoadError(authStatus === 'network-error' ? '登录状态暂时无法恢复，请检查网络后重试。' : '登录后即可读取个人错题。')
      return
    }
    setLoading(true)
    setLoadError(null)
    try {
      const state = filter === 'mastered' ? 'MASTERED' : filter === 'recent' ? 'DUE' : 'ALL'
      const course = await getCantoneseCourse()
      const progress = await getCantoneseProgress(userId, course.source)
      setProgressSource(progress.source)
      const next = await getCantoneseReviewQueue(state, 50, undefined, 0, userId, progress.source)
      if (next.some((item) => item.source === 'LOCAL_ONLY')) setProgressSource('LOCAL_ONLY')
      const filtered = filter === 'today'
        ? next.filter((item) => item.lastWrongAt && dateKeyForShanghai(item.lastWrongAt) === dateKeyForShanghai(new Date()))
        : next
      setItems(filtered)
      setServerOffset(next.length)
      setHasMore(next.length === 50)
    } catch (cause) {
      setItems([])
      setHasMore(false)
      setLoadError(mistakeErrorText(cause))
    } finally {
      setLoading(false)
    }
  }, [authStatus, filter, userId])

  useFocusEffect(useCallback(() => {
    void load()
    return () => { void stopAudio() }
  }, [load, stopAudio]))

  const loadMore = async () => {
    if (!userId || loadingMore) return
    setLoadingMore(true)
    setLoadError(null)
    try {
      const state = filter === 'mastered' ? 'MASTERED' : filter === 'recent' ? 'DUE' : 'ALL'
      const next = await getCantoneseReviewQueue(state, 50, undefined, serverOffset, userId, progressSource ?? undefined)
      const filtered = filter === 'today'
        ? next.filter((item) => item.lastWrongAt && dateKeyForShanghai(item.lastWrongAt) === dateKeyForShanghai(new Date()))
        : next
      setItems((current) => [...current, ...filtered.filter((item) => !current.some((existing) => existing.questionId === item.questionId))])
      setServerOffset((current) => current + next.length)
      setHasMore(next.length === 50)
    } catch (cause) {
      setLoadError(mistakeErrorText(cause))
    } finally {
      setLoadingMore(false)
    }
  }

  const title = filter === 'today' ? '今天答错' : filter === 'recent' ? '最近需要复习' : '已掌握'
  return <CantonesePage>
    <PageHeader title="错题集" onBack={() => router.back()} />
    <View style={[styles.tabs, { borderBottomColor: theme.colors.border }]}>
      <FilterButton selected={filter === 'today'} label="今天" onPress={() => setFilter('today')} />
      <FilterButton selected={filter === 'recent'} label="最近" onPress={() => setFilter('recent')} />
      <FilterButton selected={filter === 'mastered'} label="已掌握" onPress={() => setFilter('mastered')} />
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      <SectionLabel>{title}</SectionLabel>
      {progressSource === 'LOCAL_ONLY' ? <StatusLine>本机错题记录 · LOCAL_ONLY</StatusLine> : null}
      {loading ? <StatusLine>正在读取错题…</StatusLine> : loadError && !items.length ? <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.empty}><StatusLine tone="danger">{loadError}　点击重试</StatusLine></Pressable> : items.length ? items.map((item, index) => <View key={item.questionId}>
        <View style={styles.serverRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={'复习错题：' + (item.knowledge[0]?.text || item.prompt)} onPress={() => router.push({ pathname: '/cantonese/review', params: { questionId: item.questionId } })} style={({ pressed }) => [styles.rowText, { opacity: pressed ? 0.65 : 1 }]}>
            {item.knowledge.map((knowledge, knowledgeIndex) => <View key={`${item.questionId}:${knowledgeIndex}`} style={styles.knowledge}>
              {knowledge.text ? <Text style={[styles.phrase, { color: theme.colors.text }]}>{knowledge.text}</Text> : null}
              {knowledge.jyutping ? <Text style={[styles.detail, { color: theme.colors.accent }]}>{knowledge.jyutping}</Text> : null}
              {knowledge.meaning ? <Text style={[styles.meaning, { color: theme.colors.textMuted }]}>{knowledge.meaning}</Text> : null}
            </View>)}
            <Text style={[styles.detail, { color: theme.colors.text }]}>{item.prompt}</Text>
            {wrongAnswerText(item.lastWrongAnswer) ? <Text style={[styles.meaning, { color: theme.colors.textMuted }]}>上次选择：{wrongAnswerText(item.lastWrongAnswer)}</Text> : null}
            {item.correctAnswer.length ? <Text style={[styles.meaning, { color: theme.colors.textMuted }]}>正确答案：{item.correctAnswer.join(' / ')}</Text> : null}
            <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{item.wrongCount} 次答错 · {item.mastery === 'MASTERED' ? '已掌握' : '待复习'}</Text>
          </Pressable>
          {item.knowledge.find((knowledge) => knowledge.audioId)?.audioId ? <Pressable accessibilityRole="button" accessibilityLabel="播放粤语标准音" onPress={() => void audio.play(item.knowledge.find((knowledge) => knowledge.audioId)!.audioId!, { approvedReadyServerAsset: true })} style={styles.audioAction}><Text style={{ color: theme.colors.accent }}>▶</Text></Pressable> : null}
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </View>
        {index < items.length - 1 ? <Hairline /> : null}
      </View>) : <View style={styles.empty}><StatusLine>{filter === 'today' ? '今天还没有错题。' : filter === 'mastered' ? '还没有已掌握的错题。' : '错题会留在这里，之后可以再练。'}</StatusLine></View>}
      {audio.error ? <StatusLine tone="danger">标准粤语音暂时无法播放，请稍后重试。</StatusLine> : null}
      {hasMore ? <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => void loadMore()} style={styles.loadMore}><Text style={{ color: theme.colors.accent, fontWeight: '600' }}>{loadingMore ? '正在读取…' : '加载更多'}</Text></Pressable> : null}
      {loadError && items.length ? <StatusLine tone="danger">{loadError}</StatusLine> : null}
    </ScrollView>
  </CantonesePage>
}

function wrongAnswerText(value: unknown) {
  if (typeof value === 'string') return value
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return value.join(' / ')
  return ''
}

function mistakeErrorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return '登录状态已失效，请重新登录后查看。'
    if (error.status === 403) return '当前账号暂时不能读取个人错题。'
    if (error.status === 429) return '请求太频繁，请稍后重试。'
    if (error.status >= 500) return '服务器暂时无法读取错题，请稍后重试。'
    if (error.status === 0) return '网络暂时不可用，请联网后重试。'
  }
  return '错题记录暂时无法读取，请重试。'
}

function LocalMistakesFixtureScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { user } = useAuth()
  const userId = user?.id
  const repository = useMemo(() => userId ? createLearningProgressRepository(userId) : null, [userId])
  const [items, setItems] = useState<MistakeRecord[]>([])
  const [filter, setFilter] = useState<Filter>('today')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!repository) { setLoading(false); return }
    setLoading(true)
    setLoadError(null)
    try {
      setItems(await repository.getMistakes())
    } catch {
      setItems([])
      setLoadError('本地错题暂时无法读取。')
    } finally {
      setLoading(false)
    }
  }, [repository])

  useFocusEffect(useCallback(() => {
    void load()
  }, [load]))

  const today = dateKeyForShanghai(new Date())
  const filtered = items.filter((item) => {
    if (filter === 'mastered') return item.mastery === 'MASTERED'
    if (filter === 'today') return item.mastery !== 'MASTERED' && dateKeyForShanghai(item.lastWrongAt) === today
    return item.mastery !== 'MASTERED'
  }).slice().sort((a, b) => filter === 'recent'
    ? Date.parse(b.lastWrongAt) - Date.parse(a.lastWrongAt)
    : b.wrongCount - a.wrongCount || Date.parse(b.lastWrongAt) - Date.parse(a.lastWrongAt))

  const knowledgeById = new Map(CANTONESE_LOCAL_COURSES.flatMap((course) => course.knowledgeItems).map((item) => [item.id, item]))

  return (
    <CantonesePage>
      <PageHeader title="错题集" onBack={() => router.back()} />
      <View style={[styles.tabs, { borderBottomColor: theme.colors.border }]}>
        <FilterButton selected={filter === 'today'} label="今天" onPress={() => setFilter('today')} />
        <FilterButton selected={filter === 'recent'} label="最近" onPress={() => setFilter('recent')} />
        <FilterButton selected={filter === 'mastered'} label="已掌握" onPress={() => setFilter('mastered')} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <SectionLabel>{filter === 'today' ? '今天答错' : filter === 'recent' ? '最近需要复习' : '已掌握'}</SectionLabel>
        {loading ? <StatusLine>正在读取本地错题…</StatusLine> : loadError ? <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.empty}><StatusLine tone="danger">{loadError}　点击重试</StatusLine></Pressable> : filtered.length ? filtered.map((record, index) => {
          const item = record.knowledgeItemIds.map((id) => knowledgeById.get(id)).find(Boolean)
          const exerciseCourse = CANTONESE_LOCAL_COURSES.find((course) => course.units.some((unit) => unit.lessons.some((lesson) => lesson.exercises.some((candidate) => candidate.id === record.exerciseId))))
          const exercise = exerciseCourse?.units.flatMap((unit) => unit.lessons).flatMap((lesson) => lesson.exercises).find((candidate) => candidate.id === record.exerciseId)
          const mainText = item?.text || exercise?.prompt || '课程内容'
          const detail = item?.jyutping || record.lastWrongAnswer
          const correctAnswer = exercise ? correctAnswerForExercise(exercise, exerciseCourse || CANTONESE_LOCAL_COURSES[0]) : ''
          return (
            <View key={record.exerciseId}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'复习错题：' + mainText}
                onPress={() => router.push({ pathname: '/cantonese/review', params: { exerciseId: record.exerciseId, source: 'LEGACY_LOCAL' } })}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.62 : 1 }]}
              >
                <View style={styles.rowText}>
                  <Text style={[styles.phrase, { color: theme.colors.text }]}>{mainText}</Text>
                  <Text style={[styles.detail, { color: theme.colors.accent }]}>{detail}</Text>
                  {item?.meaning ? <Text style={[styles.meaning, { color: theme.colors.textMuted }]}>{item.meaning}</Text> : null}
                  {correctAnswer ? <Text style={[styles.meaning, { color: theme.colors.textMuted }]}>正确答案：{correctAnswer}</Text> : null}
                  <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{record.wrongCount} 次错误 · {record.mastery === 'MASTERED' ? '已掌握' : '待复习'}</Text>
                </View>
                <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
              </Pressable>
              {index < filtered.length - 1 ? <Hairline /> : null}
            </View>
          )
        }) : <View style={styles.empty}><StatusLine>{filter === 'today' ? '今天还没有错题。' : filter === 'mastered' ? '还没有已掌握的错题。' : '错题会留在这里，之后可以再复习。'}</StatusLine></View>}
      </ScrollView>
    </CantonesePage>
  )
}

function FilterButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useAppTheme()
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={onPress} style={[styles.tab, { borderBottomColor: selected ? theme.colors.accent : 'transparent' }]}>
      <Text style={{ color: selected ? theme.colors.text : theme.colors.textMuted, fontWeight: selected ? '700' : '500' }}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent' },
  tab: { minHeight: 47, flex: 1, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2 },
  content: { paddingHorizontal: 20, paddingTop: 21, paddingBottom: 35 },
  row: { minHeight: 78, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowText: { flex: 1, gap: 3 },
  phrase: { fontSize: 18, fontWeight: '600' },
  detail: { fontSize: 14 },
  meaning: { fontSize: 13, lineHeight: 20 },
  meta: { fontSize: 12, marginTop: 2 },
  chevron: { fontSize: 25 },
  empty: { paddingVertical: 16 },
  serverRow: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 12 },
  knowledge: { gap: 2 },
  audioAction: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  loadMore: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
})
