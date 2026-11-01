import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { topicsApi } from '@/src/api/topics'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import type { TopicSummary } from '@/src/types/topic'
import { useAppTheme } from '@/src/theme'

export default function TopicListScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status, signOut } = useAuth()
  const [topics, setTopics] = useState<TopicSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      const response = await topicsApi.list()
      setTopics(response.topics)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await signOut()
        return
      }
      setErrorMessage(getUserFacingErrorMessage(error, '话题暂时无法加载'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [signOut])

  useEffect(() => {
    if (status === 'authenticated') void load()
  }, [load, status])

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后即可浏览话题。" /></Screen>
  return (
    <Screen edges={['top']}>
      <View style={styles.topBar}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>话题</Text><View style={styles.spacer} /></View>
      <FlatList
        contentContainerStyle={topics.length ? styles.list : styles.emptyList}
        data={topics}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(true)} /> : <EmptyView message="暂无公开话题" />}
        onRefresh={() => void load(true)}
        refreshing={refreshing}
        renderItem={({ item }) => <Pressable onPress={() => router.push({ pathname: '/topic/[topicId]', params: { topicId: item.id } })} style={({ pressed }) => [styles.item, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface, opacity: pressed ? 0.75 : 1 }]}><View style={styles.itemText}><Text style={[styles.name, { color: theme.colors.text }]}>#{item.name}</Text>{item.description ? <Text numberOfLines={2} style={[styles.description, { color: theme.colors.textMuted }]}>{item.description}</Text> : null}<Text style={[styles.meta, { color: theme.colors.textMuted }]}>{item.postCount || 0} 篇帖子 · {item.participantCount || 0} 位参与者</Text></View><Text style={[styles.arrow, { color: theme.colors.textMuted }]}>›</Text></Pressable>}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, paddingHorizontal: 16 },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '800' },
  spacer: { width: 48 },
  list: { paddingBottom: 24 },
  emptyList: { flexGrow: 1, paddingBottom: 24 },
  item: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 10, padding: 14, borderWidth: 1, borderRadius: 2 },
  itemText: { flex: 1 },
  name: { fontSize: 16, fontWeight: '700' },
  description: { marginTop: 5, fontSize: 13, lineHeight: 19 },
  meta: { marginTop: 7, fontSize: 12 },
  arrow: { marginLeft: 12, fontSize: 24 },
  spinner: { paddingVertical: 28 },
})
