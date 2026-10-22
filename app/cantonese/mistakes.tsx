import { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { CANTONESE_BEGINNER_COURSE } from '@/src/features/cantonese/content'
import { correctAnswerForExercise, dateKeyForShanghai } from '@/src/features/cantonese/engine'
import { createLearningProgressRepository } from '@/src/features/cantonese/repository'
import type { MistakeRecord } from '@/src/features/cantonese/domain'
import { CantonesePage, Hairline, PageHeader, SectionLabel, StatusLine } from '@/src/features/cantonese/components/ui'
import { useAppTheme } from '@/src/theme'
import { isLocalCantoneseFixtureEnabled, LocalFixtureUnavailable } from '@/src/features/cantonese/components/LocalFixtureGate'

type Filter = 'today' | 'recent' | 'mastered'

export default function MistakesScreen() {
  if (!isLocalCantoneseFixtureEnabled()) return <LocalFixtureUnavailable />
  return <LocalMistakesFixtureScreen />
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

  const knowledgeById = new Map(CANTONESE_BEGINNER_COURSE.knowledgeItems.map((item) => [item.id, item]))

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
          const exercise = CANTONESE_BEGINNER_COURSE.units.flatMap((unit) => unit.lessons).flatMap((lesson) => lesson.exercises).find((candidate) => candidate.id === record.exerciseId)
          const mainText = item?.text || exercise?.prompt || '课程内容'
          const detail = item?.jyutping || record.lastWrongAnswer
          const correctAnswer = exercise ? correctAnswerForExercise(exercise, CANTONESE_BEGINNER_COURSE) : ''
          return (
            <View key={record.exerciseId}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'复习错题：' + mainText}
                onPress={() => router.push({ pathname: '/cantonese/review', params: { exerciseId: record.exerciseId } })}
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
})
