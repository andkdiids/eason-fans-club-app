import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { postsApi } from '@/src/api/posts'
import { repliesApi, type ReplySort } from '@/src/api/replies'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { ErrorView } from '@/src/components/ErrorView'
import { LoadingView } from '@/src/components/LoadingView'
import { RichTextRenderer } from '@/src/components/RichTextRenderer'
import { Screen } from '@/src/components/Screen'
import { formatServerDate } from '@/src/lib/date'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { clearReplyDraft, getReplyDraft, setReplyDraft } from '@/src/lib/reply-drafts'
import { profileRouteForUid } from '@/src/lib/user-identity'
import type { PostDetail, PostReply } from '@/src/types/post'
import { useAppTheme } from '@/src/theme'

function authorAvatar(post: PostDetail) {
  return post.author.avatarUrl || post.author.profile?.avatarUrl || post.author.Profile?.avatarUrl || null
}

function updateReplyTree(replies: PostReply[], id: string, updater: (reply: PostReply) => PostReply): PostReply[] {
  return replies.map((reply) => reply.id === id
    ? updater(reply)
    : { ...reply, replies: reply.replies ? updateReplyTree(reply.replies, id, updater) : reply.replies })
}

function CommentRow({ reply, onReply, onLike }: { reply: PostReply; onReply: (reply: PostReply) => void; onLike: (reply: PostReply) => void }) {
  const theme = useAppTheme()
  const router = useRouter()
  return (
    <View style={[styles.comment, { borderColor: theme.colors.border }]}>
      <View style={styles.commentHead}>
        <Pressable disabled={!reply.author.uid} onPress={() => { const route = profileRouteForUid(reply.author.uid); if (route) router.push(route) }} style={styles.commentIdentity}><Avatar label={reply.author.nickname} size={32} uri={reply.author.avatarUrl} /><View style={styles.commentAuthor}><Text style={[styles.commentName, { color: theme.colors.text }]}>{reply.author.nickname}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{formatServerDate(reply.createdAt)}</Text></View></Pressable>
        {reply.isPinned ? <Text style={[styles.pinned, { color: theme.colors.accent }]}>置顶</Text> : null}
      </View>
      <Text style={[styles.commentContent, { color: theme.colors.text }]}>{reply.content}</Text>
      <View style={styles.commentActions}>
        <Pressable onPress={() => onLike(reply)}><Text style={[styles.actionText, { color: reply.liked ? theme.colors.accent : theme.colors.textMuted }]}>♥ {reply.likeCount || 0}</Text></Pressable>
        <Pressable onPress={() => onReply(reply)}><Text style={[styles.actionText, { color: theme.colors.textMuted }]}>回复</Text></Pressable>
      </View>
      {reply.replies?.length ? <View style={[styles.children, { borderLeftColor: theme.colors.border }]}>{reply.replies.map((child) => <CommentRow key={child.id} reply={child} onReply={onReply} onLike={onLike} />)}</View> : null}
    </View>
  )
}

export default function PostDetailScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { postId } = useLocalSearchParams<{ postId: string }>()
  const { status, signOut } = useAuth()
  const [post, setPost] = useState<PostDetail | null>(null)
  const [replies, setReplies] = useState<PostReply[]>([])
  const [pinned, setPinned] = useState<PostReply | null>(null)
  const [replyPage, setReplyPage] = useState(1)
  const [replyHasMore, setReplyHasMore] = useState(false)
  const [replySort, setReplySort] = useState<ReplySort>('floor')
  const [loading, setLoading] = useState(true)
  const [loadingReplies, setLoadingReplies] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [sending, setSending] = useState(false)
  const [liking, setLiking] = useState(false)
  const [content, setContent] = useState(() => postId ? getReplyDraft(postId) : '')
  const [replyingTo, setReplyingTo] = useState<PostReply | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  const handleAuthError = useCallback(async (error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      await signOut()
      return true
    }
    return false
  }, [signOut])

  const loadReplies = useCallback(async (nextPage: number, replace: boolean, sort = replySort) => {
    if (!postId) return
    setLoadingReplies(true)
    try {
      const response = await repliesApi.list(postId, { page: nextPage, sort, direction: sort === 'latest' ? 'desc' : 'asc', pageSize: 20 })
      setPinned(response.pinned)
      setReplies((current) => replace ? response.replies : [...current, ...response.replies.filter((item) => !current.some((existing) => existing.id === item.id))])
      setReplyPage(response.page)
      setReplyHasMore(response.hasMore)
    } catch (error) {
      if (!(await handleAuthError(error))) setErrorMessage(error instanceof ApiError ? error.message : '评论暂时无法加载')
    } finally {
      setLoadingReplies(false)
    }
  }, [handleAuthError, postId, replySort])

  const load = useCallback(async (refresh = false) => {
    if (!postId) return
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    setNotFound(false)
    try {
      const [postResponse] = await Promise.all([postsApi.get(postId), loadReplies(1, true)])
      setPost(postResponse.post)
    } catch (error) {
      if (await handleAuthError(error)) return
      if (error instanceof ApiError && error.status === 404) setNotFound(true)
      else setErrorMessage(error instanceof ApiError ? error.message : '帖子暂时无法加载')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [handleAuthError, loadReplies, postId])

  useEffect(() => {
    if (status === 'authenticated') void load()
  }, [load, status])

  const commentRows = useMemo(() => pinned ? [pinned, ...replies] : replies, [pinned, replies])

  const togglePostLike = async () => {
    if (!post || liking) return
    setLiking(true)
    const nextLiked = !post.likedByMe
    setPost({ ...post, likedByMe: nextLiked, likeCount: Math.max(0, post.likeCount + (nextLiked ? 1 : -1)) })
    try {
      const response = nextLiked ? await repliesApi.likePost(post.id) : await repliesApi.unlikePost(post.id)
      setPost((current) => current ? { ...current, likedByMe: response.isLiked, likeCount: response.likeCount } : current)
    } catch (error) {
      setPost((current) => current ? { ...current, likedByMe: !nextLiked, likeCount: Math.max(0, current.likeCount + (nextLiked ? -1 : 1)) } : current)
      if (await handleAuthError(error)) return
      setErrorMessage(error instanceof ApiError ? error.message : '点赞失败，请稍后重试')
    } finally {
      setLiking(false)
    }
  }

  const toggleReplyLike = async (reply: PostReply) => {
    const nextLiked = !reply.liked
    setReplies((current) => updateReplyTree(current, reply.id, (item) => ({ ...item, liked: nextLiked, likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)) })))
    if (pinned?.id === reply.id) setPinned((current) => current ? { ...current, liked: nextLiked, likeCount: Math.max(0, current.likeCount + (nextLiked ? 1 : -1)) } : current)
    try {
      const response = nextLiked ? await repliesApi.like(reply.id) : await repliesApi.unlike(reply.id)
      setReplies((current) => updateReplyTree(current, reply.id, (item) => ({ ...item, liked: response.isLiked, likeCount: response.likeCount })))
      if (pinned?.id === reply.id) setPinned((current) => current ? { ...current, liked: response.isLiked, likeCount: response.likeCount } : current)
    } catch (error) {
      setReplies((current) => updateReplyTree(current, reply.id, (item) => ({ ...item, liked: !nextLiked, likeCount: Math.max(0, item.likeCount + (nextLiked ? -1 : 1)) })))
      if (await handleAuthError(error)) return
      setErrorMessage(error instanceof ApiError ? error.message : '点赞失败，请稍后重试')
    }
  }

  const submitReply = async () => {
    const text = content.trim()
    if (text.length < 2 || sending || !post) return
    setSending(true)
    try {
      const parentId = replyingTo ? replyingTo.parentId || replyingTo.id : undefined
      await repliesApi.create(post.id, text, parentId)
      setContent('')
      clearReplyDraft(post.id)
      setReplyingTo(null)
      setPost((current) => current ? { ...current, replyCount: current.replyCount + 1 } : current)
      await loadReplies(1, true)
    } catch (error) {
      if (!(await handleAuthError(error))) setErrorMessage(error instanceof ApiError ? error.message : '回复失败，请稍后重试')
    } finally {
      setSending(false)
    }
  }

  const changeReplySort = (sort: ReplySort) => {
    if (sort === replySort) return
    setReplySort(sort)
  }

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后即可查看帖子详情。" /></Screen>
  if (loading) return <LoadingView label="正在加载帖子…" />
  if (notFound) return <Screen><ErrorView title="内容不存在或已不可见" message="这条帖子可能已被删除、过期或不再公开。" /></Screen>
  if (errorMessage && !post) return <Screen><ErrorView message={errorMessage} onRetry={() => void load()} /></Screen>
  if (!post) return <Screen><ErrorView message="帖子暂时无法加载" onRetry={() => void load()} /></Screen>

  const header = (
    <View style={styles.content}>
      <Pressable disabled={!post.author.uid} onPress={() => { const route = profileRouteForUid(post.author.uid); if (route) router.push(route) }} style={styles.authorRow}>
        <Avatar label={post.author.nickname} size={46} uri={authorAvatar(post)} />
        <View style={styles.authorText}><Text style={[styles.author, { color: theme.colors.text }]}>{post.author.nickname}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{formatServerDate(post.createdAt)} · {post.board.name}</Text></View>
      </Pressable>
      <Text style={[styles.title, { color: theme.colors.text }]}>{post.title}</Text>
      <View style={styles.topics}>{post.topics.map((topic) => <Text key={topic.id} style={[styles.topic, { color: theme.colors.accent, backgroundColor: theme.colors.accentSoft }]}>#{topic.name}</Text>)}</View>
      <RichTextRenderer content={post.richContent} fallbackText={post.content} />
      {post.media.length ? <View style={styles.media}>{post.media.map((media) => { const uri = resolveMediaUrl(media.url); if (!uri) return null; const aspectRatio = media.width && media.height ? media.width / media.height : 1.5; return <Image key={media.id} accessibilityLabel="帖子图片" resizeMode="contain" source={{ uri }} style={[styles.mediaImage, { aspectRatio }]} /> })}</View> : null}
      <View style={[styles.stats, { borderColor: theme.colors.border }]}><Text style={[styles.meta, { color: theme.colors.textMuted }]}>回复 {post.replyCount}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>浏览 {post.viewCount}</Text><Pressable onPress={() => void togglePostLike()}><Text style={[styles.likeButton, { color: post.likedByMe ? theme.colors.accent : theme.colors.textMuted }]}>♥ {post.likeCount}</Text></Pressable></View>
      <View style={styles.replyHeader}><Text style={[styles.replyHeading, { color: theme.colors.text }]}>评论</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>{post.replyCount} 条</Text></View>
      <View style={styles.sortRow}>
        {([['floor', '楼层'], ['latest', '最新'], ['hot', '热门']] as const).map(([sort, label]) => (
          <Pressable key={sort} onPress={() => changeReplySort(sort)} style={[styles.sortChip, { borderColor: replySort === sort ? theme.colors.accent : theme.colors.border, backgroundColor: replySort === sort ? theme.colors.accentSoft : theme.colors.surface }]}>
            <Text style={{ color: replySort === sort ? theme.colors.accent : theme.colors.textMuted, fontSize: 12 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {errorMessage ? <Text style={[styles.inlineError, { color: theme.colors.danger }]}>{errorMessage}</Text> : null}
    </View>
  )

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.topBar}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.topTitle, { color: theme.colors.text }]}>帖子详情</Text><View style={styles.topSpacer} /></View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <FlatList
          contentContainerStyle={commentRows.length ? styles.list : styles.emptyList}
          data={commentRows}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          ListEmptyComponent={loadingReplies ? <ActivityIndicator color={theme.colors.accent} style={styles.emptySpinner} /> : <Text style={[styles.noComments, { color: theme.colors.textMuted }]}>还没有评论，来聊聊吧。</Text>}
          ListFooterComponent={loadingReplies && commentRows.length ? <ActivityIndicator color={theme.colors.accent} style={styles.footer} /> : null}
          onEndReached={() => { if (replyHasMore && !loadingReplies) void loadReplies(replyPage + 1, false) }}
          onEndReachedThreshold={0.4}
          onRefresh={() => void load(true)}
          refreshing={refreshing}
          renderItem={({ item }) => <CommentRow reply={item} onReply={setReplyingTo} onLike={(reply) => { void toggleReplyLike(reply) }} />}
        />
        <View style={[styles.composer, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border }]}>
          {replyingTo ? <View style={styles.replyingRow}><Text style={[styles.meta, { color: theme.colors.textMuted }]}>回复 {replyingTo.author.nickname}</Text><Pressable onPress={() => setReplyingTo(null)}><Text style={{ color: theme.colors.accent }}>取消</Text></Pressable></View> : null}
          <View style={styles.inputRow}><TextInput accessibilityLabel="评论内容" editable={!sending} multiline maxLength={5000} onChangeText={(value) => { setContent(value); if (postId) setReplyDraft(postId, value) }} placeholder="写下你的回复…" placeholderTextColor={theme.colors.textMuted} style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]} value={content} /><Pressable disabled={sending || content.trim().length < 2} onPress={() => void submitReply()} style={[styles.sendButton, { backgroundColor: sending || content.trim().length < 2 ? theme.colors.surfaceMuted : theme.colors.accent }]}><Text style={{ color: sending || content.trim().length < 2 ? theme.colors.textMuted : '#FFFFFF', fontWeight: '700' }}>{sending ? '…' : '发送'}</Text></Pressable></View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, paddingHorizontal: 16 },
  back: { fontSize: 15, fontWeight: '600' },
  topTitle: { fontSize: 16, fontWeight: '700' },
  topSpacer: { width: 48 },
  content: { paddingHorizontal: 16, paddingBottom: 8 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  authorText: { flex: 1 },
  author: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 12 },
  title: { marginTop: 20, fontSize: 24, lineHeight: 32, fontWeight: '800' },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 12 },
  topic: { paddingHorizontal: 7, paddingVertical: 4, fontSize: 12 },
  media: { gap: 10, marginTop: 10 },
  mediaImage: { width: '100%', maxHeight: 420, backgroundColor: '#00000008' },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 20, paddingTop: 14, borderTopWidth: 1 },
  likeButton: { fontSize: 13, fontWeight: '700' },
  replyHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 26, marginBottom: 4 },
  replyHeading: { fontSize: 18, fontWeight: '700' },
  sortRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  sortChip: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 2 },
  inlineError: { marginTop: 8, fontSize: 13 },
  list: { paddingBottom: 18 },
  emptyList: { flexGrow: 1, paddingBottom: 18 },
  emptySpinner: { paddingVertical: 24 },
  noComments: { paddingHorizontal: 16, paddingVertical: 18 },
  footer: { paddingVertical: 18 },
  comment: { marginHorizontal: 16, paddingVertical: 13, borderTopWidth: 1 },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  commentIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  commentAuthor: { flex: 1 },
  commentName: { fontSize: 13, fontWeight: '700' },
  pinned: { fontSize: 12, fontWeight: '700' },
  commentContent: { marginTop: 8, fontSize: 14, lineHeight: 22 },
  commentActions: { flexDirection: 'row', gap: 18, marginTop: 8 },
  actionText: { fontSize: 12 },
  children: { marginTop: 10, marginLeft: 16, paddingLeft: 10, borderLeftWidth: 1 },
  composer: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, borderTopWidth: 1 },
  replyingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, paddingBottom: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 42, maxHeight: 110, paddingHorizontal: 11, paddingTop: 10, paddingBottom: 9, borderWidth: 1, borderRadius: 2, fontSize: 14 },
  sendButton: { justifyContent: 'center', alignItems: 'center', minWidth: 58, minHeight: 42, paddingHorizontal: 10, borderRadius: 2 },
})
