import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, Share, Text, TextInput, View } from 'react-native'
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { Avatar } from '@/src/components/Avatar'
import { useAppTheme } from '@/src/theme'
import { env } from '@/src/config/env'
import { useAnywhereDoorStore } from './DoorProvider'
import { doorCommentLengthIsExact, doorCommentLength, doorLink, doorMediaUrl, type DoorComment, type DoorPost, type DoorReply } from '@/src/lib/anywhere-door'
import { DoorMedia } from './DoorMedia'

function useDoor() {
  const auth = useAuth()
  const store = useAnywhereDoorStore()
  const state = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot)
  return { auth, store, state }
}
function Action({ title, onPress, disabled = false }: { title: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useAppTheme()
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 12, minHeight: 44, opacity: disabled ? 0.4 : 1 }}><Text style={{ color: colors.accent }}>{title}</Text></Pressable>
}
function Error({ message, retry }: { message?: string; retry: () => void }) {
  const { colors } = useAppTheme()
  return message ? <View accessibilityRole="alert" style={{ padding: 12 }}><Text style={{ color: colors.danger }}>{message}</Text><Action title="重试" onPress={retry} /></View> : null
}
function Header({ post }: { post: DoorPost }) {
  const { colors } = useAppTheme()
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}><Avatar key={post.authorAvatarUrl} uri={doorMediaUrl(post.authorAvatarUrl, env.apiBaseUrl)} label={post.authorUsername} size={38} /><View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: '700' }}>{post.authorUsername}</Text><Text style={{ color: colors.textMuted, fontSize: 12 }}>{new Date(post.publishedAt).toLocaleString('zh-CN')}</Text></View></View>
}
function AuthPrompt() {
  const router = useRouter()
  const { colors } = useAppTheme()
  return <View style={{ padding: 24 }}><Text style={{ color: colors.text }}>登录后进入随意门，浏览并参与院友互动。</Text><Action title="登录" onPress={() => router.push('/login')} /></View>
}
function useDoorBack() {
  const router = useRouter()
  return () => router.canGoBack() ? router.back() : router.replace('/anywhere-door')
}

export function DoorFeedScreen() {
  const { auth, store, state } = useDoor()
  const { colors } = useAppTheme()
  const router = useRouter()
  useFocusEffect(useCallback(() => { if (auth.status === 'authenticated' && !store.snapshot().loaded) void store.feed(true) }, [auth.status, store]))
  return <Screen edges={['bottom']}><Stack.Screen options={{ title: '随意门', headerShown: true, headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text }} />
    {auth.status !== 'authenticated' ? <AuthPrompt /> : <FlatList data={state.items} keyExtractor={item => item.id} contentContainerStyle={{ paddingBottom: 24 }}
      refreshControl={<RefreshControl refreshing={Boolean(state.busy.refresh)} onRefresh={() => void store.feed(true)} />}
      onEndReached={() => { if (state.nextCursor) void store.feed() }} onEndReachedThreshold={0.5} initialNumToRender={4} windowSize={5}
      ListHeaderComponent={<Error message={state.errors.refresh || state.errors.feed} retry={() => void store.feed(true)} />}
      ListEmptyComponent={state.busy.refresh || state.busy.feed ? <ActivityIndicator color={colors.accent} style={{ padding: 30 }} /> : <View style={{ padding: 24 }}><Text style={{ color: colors.textMuted }}>随意门正在等待第一批动态</Text><Action title="刷新" onPress={() => void store.feed(true)} /></View>}
      ListFooterComponent={state.busy.feed ? <ActivityIndicator color={colors.accent} /> : state.nextCursor ? <Action title="加载更多" onPress={() => void store.feed()} /> : null}
      renderItem={({ item }) => <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border, marginBottom: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`查看 ${item.authorUsername} 的动态`} onPress={() => router.push({ pathname: '/anywhere-door/[postId]', params: { postId: item.id } })}><Header post={item} /><DoorMedia media={item.media.slice(0, 1)} preview /><Text numberOfLines={4} style={{ padding: 12, color: colors.text, lineHeight: 23 }}>{item.caption || '暂无文字说明'}</Text></Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}><Action title={`${item.viewerLiked ? '♥ 取消赞' : '♡ 点赞'} ${item.likeCount}`} disabled={state.busy['write:' + item.id]} onPress={() => void store.like(item.id)} /><Action title={`评论 ${item.commentCount}${item.media.length > 1 ? ` · ${item.media.length} 项媒体` : ''}`} onPress={() => router.push({ pathname: '/anywhere-door/[postId]', params: { postId: item.id, view: 'comments' } })} /></View>
        <Error message={state.errors['like:' + item.id]} retry={() => void store.like(item.id)} />
      </View>} />}
  </Screen>
}

export function DoorDetailScreen() {
  const { postId: rawId, comment: rawFocus, view } = useLocalSearchParams<{ postId: string; comment?: string; view?: string }>()
  const postId = Array.isArray(rawId) ? rawId[0] : rawId
  const focus = Array.isArray(rawFocus) ? rawFocus[0] : rawFocus
  const { auth, store, state } = useDoor()
  const { colors } = useAppTheme()
  const back = useDoorBack()
  const [content, setContent] = useState('')
  const [replyTo, setReplyTo] = useState<DoorComment | null>(null)
  const [tab, setTab] = useState<'media' | 'comments'>(focus || view === 'comments' ? 'comments' : 'media')
  const list = useRef<FlatList<DoorComment>>(null)
  const focusRetry = useRef<ReturnType<typeof setTimeout> | null>(null)
  const focusAttempts = useRef(0)
  const post = state.details[postId]
  const count = doorCommentLength(content)
  useFocusEffect(useCallback(() => { if (auth.status === 'authenticated' && postId) void store.detail(postId, focus) }, [store, postId, focus, auth.status]))
  useEffect(() => { setContent(''); setReplyTo(null) }, [store, postId])
  useEffect(() => { if (focus || view === 'comments') setTab('comments') }, [focus, view])
  const focusedIndex = post?.comments.findIndex(c => c.id === focus || c.replies.some(r => r.id === focus)) ?? -1
  useEffect(() => {
    focusAttempts.current = 0
    if (tab === 'comments' && focusedIndex >= 0) list.current?.scrollToIndex({ index: focusedIndex, animated: true, viewPosition: 0 })
    return () => { if (focusRetry.current) clearTimeout(focusRetry.current) }
  }, [tab, focusedIndex, focus])
  const reply = (comment: DoorReply, root?: DoorComment) => <View key={comment.id} style={{ padding: 12, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: comment.id === focus ? colors.background : colors.surface }}>
    <Text style={{ color: colors.text, fontWeight: '700' }}>{comment.author.nickname}</Text><Text style={{ color: colors.textMuted, fontSize: 12 }}>{new Date(comment.createdAt).toLocaleString('zh-CN')}</Text><Text selectable style={{ color: colors.text, lineHeight: 22, marginTop: 6 }}>{comment.content}</Text>
    <View style={{ flexDirection: 'row' }}>{!root ? <Action title="回复" onPress={() => setReplyTo(comment as DoorComment)} /> : null}{comment.canDelete ? <Action title="删除" disabled={state.busy['write:' + postId]} onPress={() => Alert.alert('删除评论', '确认删除这条评论？', [{ text: '取消' }, { text: '删除', style: 'destructive', onPress: () => void store.remove(postId, comment.id) }])} /> : null}</View>
    <Error message={state.errors['delete:' + comment.id]} retry={() => void store.remove(postId, comment.id)} />
  </View>
  return <Screen edges={['bottom']}><Stack.Screen options={{ title: '随意门', headerShown: true, headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text, headerLeft: () => <Action title="返回" onPress={back} /> }} />
    {auth.status !== 'authenticated' ? <AuthPrompt /> : <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Error message={state.errors['detail:' + postId]} retry={() => void store.detail(postId)} />
      {!post ? state.busy['detail:' + postId] ? <ActivityIndicator color={colors.accent} /> : <Text style={{ color: colors.textMuted, padding: 24 }}>动态不可用，可能已删除或当前未开放。</Text> : <>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: colors.border }}><Action title="动态内容" onPress={() => setTab('media')} /><Action title={`院友评论 ${post.commentCount}`} onPress={() => setTab('comments')} /><Action title="分享" onPress={() => void Share.share({ title: '随意门 · ' + post.authorUsername, message: `${post.caption?.slice(0, 120) || '私家E院随意门'}\n${doorLink(postId)}` }).catch(() => Alert.alert('分享暂不可用'))} /></View>
        {tab === 'media' ? <FlatList data={[post]} keyExtractor={item => item.id} refreshControl={<RefreshControl refreshing={Boolean(state.busy['detail:' + postId])} onRefresh={() => void store.detail(postId)} />} renderItem={() => <><Header post={post} /><DoorMedia key={postId} media={post.media} /><Text selectable style={{ color: colors.text, padding: 16, lineHeight: 24 }}>{post.caption || '暂无文字说明'}</Text><Action title={`${post.viewerLiked ? '♥ 取消赞' : '♡ 点赞'} ${post.likeCount}`} disabled={state.busy['write:' + postId]} onPress={() => void store.like(postId)} /><Error message={state.errors['like:' + postId]} retry={() => void store.like(postId)} /></>} /> : <>
          <FlatList ref={list} data={post.comments} keyExtractor={item => item.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}
            onScrollToIndexFailed={event => {
              list.current?.scrollToOffset({ offset: event.averageItemLength * event.index, animated: false })
              if (focusRetry.current) clearTimeout(focusRetry.current)
              if (focusAttempts.current++ < 3) focusRetry.current = setTimeout(() => list.current?.scrollToIndex({ index: event.index, animated: true, viewPosition: 0 }), 250)
            }}
            refreshControl={<RefreshControl refreshing={Boolean(state.busy['detail:' + postId])} onRefresh={() => void store.detail(postId)} />}
            ListHeaderComponent={focus && focusedIndex < 0 ? <Text style={{ color: colors.textMuted, padding: 12 }}>通知中的评论可能尚未加载或已删除；可继续加载评论和回复。</Text> : null}
            ListEmptyComponent={<Text style={{ color: colors.textMuted, padding: 24 }}>还没有评论，留下第一句吧。</Text>}
            renderItem={({ item }) => <View>{reply(item)}<View style={{ marginLeft: 18 }}>{item.replies.map(r => reply(r, item))}{item.replyCount > item.replies.length || item.repliesNextCursor ? <Action title={`查看更多回复（${item.replyCount}）`} disabled={state.busy['comments:' + item.id]} onPress={() => void store.comments(postId, item.id)} /> : null}<Error message={state.errors['comments:' + item.id]} retry={() => void store.comments(postId, item.id)} /></View></View>}
            ListFooterComponent={<><Error message={state.errors['comments:' + postId]} retry={() => void store.comments(postId)} />{post.commentsNextCursor ? <Action title="加载更多评论" disabled={state.busy['comments:' + postId]} onPress={() => void store.comments(postId)} /> : null}</>} />
          <View style={{ borderTopWidth: 1, borderColor: colors.border, padding: 10, backgroundColor: colors.surface }}>
            {replyTo ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ color: colors.text }}>回复 {replyTo.author.nickname}</Text><Action title="取消回复" onPress={() => setReplyTo(null)} /></View> : null}
            <TextInput accessibilityLabel="评论正文" placeholder="写下你的评论…" placeholderTextColor={colors.textMuted} multiline value={content} onChangeText={setContent} style={{ color: colors.text, borderColor: colors.border, borderWidth: 1, padding: 10, minHeight: 48, maxHeight: 110 }} />
            <Error message={state.errors['submit:' + postId]} retry={() => { if (content.trim() && (!doorCommentLengthIsExact() || count <= 300)) void store.submit(postId, content.trim(), replyTo?.id, () => { setContent(''); setReplyTo(null) }) }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ color: doorCommentLengthIsExact() && count > 300 ? colors.danger : colors.textMuted }}>{doorCommentLengthIsExact() ? count : `约 ${count}`} / 300</Text><Action title={state.busy['submit:' + postId] ? '发送中…' : '发表评论'} disabled={!content.trim() || (doorCommentLengthIsExact() && count > 300) || state.busy['write:' + postId]} onPress={() => void store.submit(postId, content.trim(), replyTo?.id, () => { setContent(''); setReplyTo(null) })} /></View>
          </View>
        </>}
      </>}
    </KeyboardAvoidingView>}
  </Screen>
}
