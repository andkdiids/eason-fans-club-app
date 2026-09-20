import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { phase4Api, normalizeSearchPost } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { PostCard } from '@/src/components/PostCard'
import { Screen } from '@/src/components/Screen'
import { profileRouteForUid, userIdentityKey } from '@/src/lib/user-identity'
import type { PostSummary } from '@/src/types/post'
import type { GlobalSearchUser, SearchResponse } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

type ResultTab = 'posts' | 'users'

export default function SearchScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const [input, setInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [tab, setTab] = useState<ResultTab>('posts')
  const [data, setData] = useState<SearchResponse | null>(null)
  const [posts, setPosts] = useState<PostSummary[]>([])
  const [users, setUsers] = useState<GlobalSearchUser[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const requestSerial = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(input.trim()), 500)
    return () => clearTimeout(timer)
  }, [input])

  const load = useCallback(async (nextPage = 1, replace = true) => {
    const serial = ++requestSerial.current
    if (replace) setRefreshing(nextPage > 1)
    else setLoading(true)
    setErrorMessage(null)
    try {
      if (!keyword) {
        setData({ users: [], topics: [], posts: [], hotKeywords: [] })
        setPosts([]); setUsers([]); setPage(1); setHasMore(false)
        return
      }
      const response = await phase4Api.search(keyword, nextPage)
      if (serial !== requestSerial.current) return
      const nextPosts = (response.posts || []).map((post) => normalizeSearchPost(post)).filter((post) => post.id)
      setData(response)
      setPosts((current) => replace ? nextPosts : [...current, ...nextPosts.filter((item) => !current.some((row) => row.id === item.id))])
      setUsers(response.users || [])
      setPage(response.pagination?.page || nextPage)
      setHasMore(Boolean(response.pagination?.hasMore))
    } catch (error) {
      if (serial !== requestSerial.current) return
      setErrorMessage(error instanceof ApiError ? error.message : '搜索暂时无法完成')
    } finally {
      if (serial === requestSerial.current) { setLoading(false); setRefreshing(false) }
    }
  }, [keyword])

  useEffect(() => { if (status === 'authenticated') void load(1, true) }, [keyword, load, status])

  const header = <View>
    <View style={styles.searchRow}><TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setInput} placeholder="搜索帖子、用户、话题" placeholderTextColor={theme.colors.textMuted} returnKeyType="search" style={[styles.searchInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} value={input} /><Pressable onPress={() => setInput('')}><Text style={{ color: theme.colors.textMuted }}>清除</Text></Pressable></View>
    <View style={styles.tabs}>{(['posts', 'users'] as const).map((value) => <Pressable key={value} onPress={() => setTab(value)} style={[styles.tab, { borderColor: tab === value ? theme.colors.accent : theme.colors.border, backgroundColor: tab === value ? theme.colors.accentSoft : theme.colors.surface }]}><Text style={{ color: tab === value ? theme.colors.accent : theme.colors.textMuted }}>{value === 'posts' ? '帖子' : '用户'}</Text></Pressable>)}</View>
    {!keyword && data?.hotKeywords?.length ? <View style={styles.hot}><Text style={[styles.hotTitle, { color: theme.colors.textMuted }]}>大家在搜</Text><View style={styles.hotRow}>{data.hotKeywords.slice(0, 8).map((item) => <Pressable key={item} onPress={() => setInput(item)}><Text style={{ color: theme.colors.accent }}>#{item}</Text></Pressable>)}</View></View> : null}
  </View>

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能搜索。" /></Screen>
  const empty = keyword.length < 2 && !loading
  return <Screen edges={['top']}>
    {tab === 'posts' ? <FlatList
      data={posts}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={header}
      ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(1, true)} /> : empty ? <EmptyView message="输入至少 2 个字开始搜索" /> : <EmptyView message="没有找到帖子" />}
      ListFooterComponent={loading && posts.length ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : null}
      onEndReached={() => { if (hasMore && !loading) void load(page + 1, false) }}
      onEndReachedThreshold={0.4}
      onRefresh={() => void load(1, true)}
      refreshing={refreshing}
      renderItem={({ item }) => <PostCard post={item} onPress={() => router.push({ pathname: '/post/[postId]', params: { postId: item.id } })} />}
    /> : <FlatList
      data={users}
      keyExtractor={userIdentityKey}
      ListHeaderComponent={header}
      ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(1, true)} /> : empty ? <EmptyView message="输入至少 2 个字开始搜索" /> : <EmptyView message="没有找到用户" />}
      onRefresh={() => void load(1, true)}
      refreshing={refreshing}
      renderItem={({ item }) => <Pressable onPress={() => { const route = profileRouteForUid(item.uid); if (route) router.push(route) }} style={[styles.userRow, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Avatar uri={item.avatarUrl || item.profile?.avatarUrl} label={item.nickname} size={44} /><View style={styles.userText}><Text style={[styles.userName, { color: theme.colors.text }]}>{item.nickname}</Text><Text style={[styles.userMeta, { color: theme.colors.textMuted }]}>UID {item.uid}</Text><Text numberOfLines={2} style={[styles.userBio, { color: theme.colors.textMuted }]}>{item.profile?.bio || '这位院友还没有简介'}</Text></View><Text style={{ color: theme.colors.accent }}>›</Text></Pressable>}
    />}
  </Screen>
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  searchInput: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderRadius: 2 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderWidth: 1, borderRadius: 2 },
  hot: { paddingHorizontal: 16, paddingBottom: 14 },
  hotTitle: { fontSize: 12, marginBottom: 8 },
  hotRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  spinner: { paddingVertical: 28 },
  userRow: { marginHorizontal: 16, marginBottom: 10, padding: 14, borderWidth: 1, borderRadius: 2, flexDirection: 'row', alignItems: 'center', gap: 11 },
  userText: { flex: 1 },
  userName: { fontSize: 15, fontWeight: '700' },
  userMeta: { marginTop: 3, fontSize: 12 },
  userBio: { marginTop: 5, fontSize: 13 },
})
