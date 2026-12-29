import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols'
import { useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { phase4Api, normalizeSearchPost } from '@/src/api/phase4'
import { topicsApi } from '@/src/api/topics'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { profileRouteForUid, userIdentityKey } from '@/src/lib/user-identity'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { subscribePostMutations } from '@/src/lib/post-mutation-events'
import { clearSearchHistory, normalizeSearchHistory, readSearchHistory, saveSearchHistory } from '@/src/lib/search-history'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { ScopedPostCoverImage } from '@/src/components/ScopedPostCoverImage'
import type { PostSummary } from '@/src/types/post'
import type { SearchResponse } from '@/src/types/phase4'
import type { TopicSummary } from '@/src/types/topic'
import { useAppTheme } from '@/src/theme'

type ResultTab = 'posts' | 'users' | 'topics'
type SearchPost = PostSummary & { coverUrl?: string | null }
type SearchTopic = { id: string; name: string; description?: string | null; postCount?: number }

function topicKey(name: string) { return name.trim().toLocaleLowerCase() }

function SearchPostRow({ post, onPress }: { post: SearchPost; onPress: () => void }) {
  const theme = useAppTheme()
  const cover = resolveMediaUrl(post.coverUrl)
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.postRow, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border, opacity: pressed ? 0.8 : 1 }]}>
    {cover ? <ScopedPostCoverImage uri={cover} resizeMode="cover" style={[styles.postImage, { backgroundColor: theme.colors.surfaceMuted }]} /> : null}
    <View style={styles.postCopy}>
      <Text numberOfLines={2} style={[styles.postTitle, { color: theme.colors.text }]}>{post.title}</Text>
      {post.isPinned || post.isFeatured ? <View style={styles.statusRow}>{post.isPinned ? <Text style={[styles.status, { color: theme.colors.accent }]}>置顶</Text> : null}{post.isFeatured ? <Text style={[styles.status, { color: theme.colors.accent }]}>精华</Text> : null}</View> : null}
      <Text numberOfLines={2} style={[styles.postExcerpt, { color: theme.colors.textMuted }]}>{post.contentPreview || post.content}</Text>
      <Text numberOfLines={1} style={[styles.postAuthor, { color: theme.colors.textMuted }]}>{post.author.displayName || post.author.nickname} · {post.board.name}</Text>
    </View>
  </Pressable>
}

export default function SearchScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const [input, setInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [tab, setTab] = useState<ResultTab>('posts')
  const [data, setData] = useState<SearchResponse | null>(null)
  const [posts, setPosts] = useState<SearchPost[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState<string[]>([])
  const [discoveryTopics, setDiscoveryTopics] = useState<TopicSummary[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const requestSerial = useRef(0)
  const trimmedInput = input.trim()
  const queryReady = keyword.length >= 2 && keyword === trimmedInput

  useEffect(() => {
    if (status !== 'authenticated') return
    let active = true
    void readSearchHistory().then((items) => { if (active) setHistory(items) })
    void topicsApi.list().then((response) => { if (active) setDiscoveryTopics(response.topics || []) }).catch(() => { if (active) setDiscoveryTopics([]) })
    return () => { active = false }
  }, [status])

  useEffect(() => {
    const next = trimmedInput
    if (next.length < 2) {
      setKeyword('')
      setData(null)
      setPosts([])
      setHasMore(false)
      setLoading(false)
      return
    }
    setLoading(true)
    const timer = setTimeout(() => setKeyword(next), 360)
    return () => clearTimeout(timer)
  }, [trimmedInput])

  useEffect(() => {
    if (status !== 'authenticated' || keyword.length < 2 || keyword !== trimmedInput) return
    const serial = ++requestSerial.current
    setErrorMessage(null)
    void phase4Api.search(keyword, 1).then((response) => {
      if (serial !== requestSerial.current) return
      const foundPosts = (response.posts || []).map((post) => normalizeSearchPost(post) as SearchPost).filter((post) => post.id)
      setData(response)
      setPosts(foundPosts)
      setPage(response.pagination?.page || 1)
      setHasMore(Boolean(response.pagination?.hasMore))
    }).catch((error: unknown) => {
      if (serial !== requestSerial.current) return
      setErrorMessage(getUserFacingErrorMessage(error, '搜索暂时无法完成'))
    }).finally(() => {
      if (serial === requestSerial.current) setLoading(false)
    })
    return () => { requestSerial.current += 1 }
  }, [keyword, status, trimmedInput])

  useEffect(() => subscribePostMutations((event) => {
    setPosts((current) => event.type === 'deleted'
      ? current.filter((item) => item.id !== event.postId)
      : current.map((item) => item.id === event.postId ? { ...item, ...event.patch } : item))
  }), [])

  const storeQuery = useCallback(async (query: string) => {
    const next = normalizeSearchHistory([query, ...history])
    setHistory(next)
    await saveSearchHistory(next).catch(() => undefined)
  }, [history])
  const submitSearch = useCallback((value = input) => {
    const query = value.trim()
    if (query.length < 2) return
    setInput(query)
    setKeyword(query)
    setTab('posts')
    void storeQuery(query)
  }, [input, storeQuery])
  const clearHistory = useCallback(() => {
    setHistory([])
    void clearSearchHistory().catch(() => undefined)
  }, [])

  const localTopics = useMemo<SearchTopic[]>(() => {
    const source = data?.topics?.length ? data.topics : discoveryTopics
    const seen = new Set<string>()
    return source.filter((topic) => {
      const key = topicKey(topic.name)
      if (!key || seen.has(key)) return false
      seen.add(key)
      return !trimmedInput || key.includes(topicKey(trimmedInput))
    }).map((topic) => ({ id: topic.id, name: topic.name, description: topic.description, postCount: topic.postCount }))
  }, [data?.topics, discoveryTopics, trimmedInput])
  const localSuggestions = useMemo(() => {
    const query = topicKey(trimmedInput)
    if (!query) return []
    const historyMatches = history.filter((item) => topicKey(item).includes(query))
    const topicMatches = discoveryTopics.filter((topic) => topicKey(topic.name).includes(query)).slice(0, 6).map((topic) => topic.name)
    return normalizeSearchHistory([...historyMatches, ...topicMatches], 6)
  }, [discoveryTopics, history, trimmedInput])
  const header = <View>
    {trimmedInput.length >= 2 ? <View style={styles.resultTabs}>
      {([['posts', '帖子'], ['users', '用户'], ['topics', '话题']] as const).map(([value, label]) => {
        const active = tab === value
        return <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => setTab(value)} style={styles.resultTab}>
          <Text style={[styles.resultTabText, { color: active ? theme.colors.text : theme.colors.textMuted, fontWeight: active ? '600' : '400' }]}>{label}</Text>
          <View style={[styles.resultIndicator, { backgroundColor: active ? theme.colors.accent : 'transparent' }]} />
        </Pressable>
      })}
    </View> : null}
    {trimmedInput.length === 0 ? <View>
      {history.length ? <View style={styles.section}>
        <View style={styles.sectionHeading}><Text style={[styles.sectionTitle, { color: theme.colors.text }]}>搜索历史</Text><Pressable accessibilityRole="button" accessibilityLabel="清空搜索历史" onPress={clearHistory} hitSlop={8}><SymbolView name={{ ios: 'trash', android: 'delete_outline', web: 'delete_outline' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.textMuted} size={17} /></Pressable></View>
        <View style={styles.chips}>{history.map((query) => <Pressable key={query} onPress={() => submitSearch(query)} style={[styles.chip, { backgroundColor: theme.colors.surfaceMuted }]}><Text numberOfLines={1} style={[styles.chipText, { color: theme.colors.text }]}>{query}</Text></Pressable>)}</View>
      </View> : null}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>猜你想搜</Text>
        {discoveryTopics.slice().sort((a, b) => (b.postCount || 0) - (a.postCount || 0)).slice(0, 8).map((topic, index) => <Pressable key={topic.id} onPress={() => router.push({ pathname: '/topic/[topicId]', params: { topicId: topic.id } })} style={[styles.discoveryRow, index > 0 && { borderTopColor: theme.colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
          <Text style={[styles.discoveryRank, { color: theme.colors.textMuted }]}>{index + 1}</Text><Text numberOfLines={1} style={[styles.discoveryName, { color: theme.colors.text }]}>{topic.name}</Text><Text style={[styles.discoveryCount, { color: theme.colors.textMuted }]}>{topic.postCount || 0}</Text>
        </Pressable>)}
        {!discoveryTopics.length ? <Text style={[styles.helper, { color: theme.colors.textMuted }]}>暂时没有可推荐的话题</Text> : null}
      </View>
    </View> : null}
    {trimmedInput.length > 0 && !queryReady ? <View style={styles.suggestions}>
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>搜索建议</Text>
      {localSuggestions.map((suggestion) => <Pressable key={suggestion} onPress={() => submitSearch(suggestion)} style={[styles.suggestionRow, { borderBottomColor: theme.colors.border }]}>
        <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.textMuted} size={15} /><Text style={[styles.suggestionText, { color: theme.colors.text }]}>{suggestion}</Text>
      </Pressable>)}
      {trimmedInput.length === 1 ? <Text style={[styles.helper, { color: theme.colors.textMuted }]}>输入至少 2 个字符搜索</Text> : <ActivityIndicator color={theme.colors.accent} style={styles.inlineSpinner} />}
    </View> : null}
  </View>

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能搜索。" /></Screen>

  const clearAction = () => setInput('')
  const postsList = <FlatList
    data={posts}
    keyExtractor={(item) => item.id}
    ListHeaderComponent={header}
    ListEmptyComponent={queryReady ? loading ? <ActivityIndicator color={theme.colors.accent} style={styles.empty} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => submitSearch(keyword)} /> : <EmptyView message="没有找到帖子" /> : null}
    ListFooterComponent={loading && posts.length ? <ActivityIndicator color={theme.colors.accent} style={styles.empty} /> : null}
    onEndReached={() => {
      if (!hasMore || loading || !keyword) return
      const nextPage = page + 1
      setLoading(true)
      void phase4Api.search(keyword, nextPage).then((response) => {
        const nextPosts = (response.posts || []).map((post) => normalizeSearchPost(post) as SearchPost).filter((post) => post.id)
        setPosts((current) => [...current, ...nextPosts.filter((post) => !current.some((item) => item.id === post.id))])
        setData(response); setPage(response.pagination?.page || nextPage); setHasMore(Boolean(response.pagination?.hasMore))
      }).catch((error: unknown) => setErrorMessage(getUserFacingErrorMessage(error, '搜索暂时无法完成'))).finally(() => setLoading(false))
    }}
    onEndReachedThreshold={0.45}
    renderItem={({ item }) => <SearchPostRow post={item} onPress={() => router.push(postDetailRoute(item.id, item.author.uid))} />}
    showsVerticalScrollIndicator={false}
  />
  const users = data?.users || []
  const usersList = <FlatList
    data={users}
    keyExtractor={userIdentityKey}
    ListHeaderComponent={header}
    ListEmptyComponent={queryReady ? loading ? <ActivityIndicator color={theme.colors.accent} style={styles.empty} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => submitSearch(keyword)} /> : <EmptyView message="没有找到用户" /> : null}
    renderItem={({ item }) => <Pressable onPress={() => { const route = profileRouteForUid(item.uid); if (route) router.push(route) }} style={({ pressed }) => [styles.userRow, { borderBottomColor: theme.colors.border, backgroundColor: theme.colors.surface, opacity: pressed ? 0.8 : 1 }]}>
      <Avatar uid={item.uid} uri={item.avatarUrl || item.profile?.avatarUrl} label={item.nickname} size={42} /><View style={styles.userCopy}><Text numberOfLines={1} style={[styles.userName, { color: theme.colors.text }]}>{item.nickname}</Text><Text numberOfLines={2} style={[styles.userBio, { color: theme.colors.textMuted }]}>{item.profile?.bio || '这位院友还没有简介'}</Text></View>
    </Pressable>}
    showsVerticalScrollIndicator={false}
  />
  const topicsList = <FlatList
    data={localTopics}
    keyExtractor={(item) => item.id}
    ListHeaderComponent={header}
    ListEmptyComponent={queryReady ? <EmptyView message="没有找到话题" /> : null}
    renderItem={({ item }) => <Pressable onPress={() => router.push({ pathname: '/topic/[topicId]', params: { topicId: item.id } })} style={({ pressed }) => [styles.topicRow, { borderBottomColor: theme.colors.border, opacity: pressed ? 0.8 : 1 }]}>
      <Text style={[styles.topicHash, { color: theme.colors.accent }]}>#</Text><View style={styles.topicCopy}><Text numberOfLines={1} style={[styles.topicName, { color: theme.colors.text }]}>{item.name}</Text><Text numberOfLines={1} style={[styles.topicDescription, { color: theme.colors.textMuted }]}>{item.description || `${item.postCount || 0} 条帖子`}</Text></View>
    </Pressable>}
    showsVerticalScrollIndicator={false}
  />

  return <Screen edges={['top']}>
    <View style={[styles.topBar, { borderBottomColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={() => router.back()} style={styles.backButton}><SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.text} size={19} /></Pressable>
      <View style={[styles.searchField, { backgroundColor: theme.colors.surfaceMuted }]}>
        <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.textMuted} size={16} />
        <TextInput autoCapitalize="none" autoCorrect={false} accessibilityLabel="搜索帖子、用户、话题" onChangeText={setInput} onSubmitEditing={() => submitSearch()} placeholder="搜索帖子、用户、话题" placeholderTextColor={theme.colors.textMuted} returnKeyType="search" style={[styles.searchInput, { color: theme.colors.text }]} value={input} />
        {input ? <Pressable accessibilityRole="button" accessibilityLabel="清除搜索词" onPress={clearAction} hitSlop={8}><SymbolView name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' } as { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }} tintColor={theme.colors.textMuted} size={17} /></Pressable> : null}
      </View>
      <Pressable accessibilityRole="button" onPress={() => submitSearch()} style={styles.searchAction}><Text style={[styles.searchActionText, { color: theme.colors.accent }]}>搜索</Text></Pressable>
    </View>
    {queryReady ? tab === 'posts' ? postsList : tab === 'users' ? usersList : topicsList : <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{header}</ScrollView>}
  </Screen>
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, paddingHorizontal: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  backButton: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  searchField: { minHeight: 38, flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderRadius: 10 },
  searchInput: { flex: 1, minWidth: 0, height: 38, paddingVertical: 0, fontSize: 14, lineHeight: 19 },
  searchAction: { minWidth: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  searchActionText: { fontSize: 14, fontWeight: '500' },
  resultTabs: { height: 43, flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 16, gap: 26 },
  resultTab: { minWidth: 36, alignItems: 'center', justifyContent: 'space-between', paddingTop: 11 },
  resultTabText: { fontSize: 14, lineHeight: 18 },
  resultIndicator: { width: 18, height: 2, borderRadius: 1 },
  section: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { maxWidth: '100%', minHeight: 32, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 8 },
  chipText: { fontSize: 12, lineHeight: 17 },
  discoveryRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 12 },
  discoveryRank: { width: 18, fontSize: 12, textAlign: 'center' },
  discoveryName: { flex: 1, fontSize: 14 },
  discoveryCount: { fontSize: 11 },
  helper: { paddingVertical: 12, fontSize: 12 },
  suggestions: { paddingHorizontal: 16, paddingTop: 16 },
  suggestionRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  suggestionText: { fontSize: 14 },
  inlineSpinner: { paddingVertical: 16 },
  empty: { paddingVertical: 28 },
  postRow: { minHeight: 92, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  postImage: { width: 70, height: 70, borderRadius: 7 },
  postCopy: { flex: 1, minWidth: 0, gap: 3 },
  postTitle: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  statusRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  status: { fontSize: 10, fontWeight: '700' },
  postExcerpt: { fontSize: 12, lineHeight: 16 },
  postAuthor: { fontSize: 11, lineHeight: 15 },
  userRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  userCopy: { flex: 1, minWidth: 0, gap: 3 },
  userName: { fontSize: 14, fontWeight: '600' },
  userBio: { fontSize: 12, lineHeight: 16 },
  topicRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  topicHash: { fontSize: 22, fontWeight: '500' },
  topicCopy: { flex: 1, minWidth: 0, gap: 3 },
  topicName: { fontSize: 14, fontWeight: '600' },
  topicDescription: { fontSize: 11 },
})
