import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { getUserFacingErrorMessage, ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { ScopedPostCoverImage } from '@/src/components/ScopedPostCoverImage'
import { staticPostCover } from '@/src/lib/post-cover'
import { postDetailRoute } from '@/src/lib/post-detail-navigation'
import { directThreadPresentation } from '@/src/features/direct-messages/post-share'
import type { DirectPostShare } from '@/src/types/directMessages'
import { useDirectMessages } from '@/src/features/direct-messages/DirectMessageProvider'
import type { ChatMessage } from '@/src/features/direct-messages/store'
import { profileRouteForUid } from '@/src/lib/user-identity'
import { useAppTheme } from '@/src/theme'

function searchString(value: string | string[] | undefined) {
  return typeof value === 'string' ? value : ''
}

function errorCopy(error: unknown) {
  if (error instanceof ApiError && error.status === 401) return '登录状态已失效，请重新登录。'
  if (error instanceof ApiError && error.status === 403) return '暂时无法访问这个会话。'
  if (error instanceof ApiError && error.status === 404) return '会话不存在或已不可用。'
  return getUserFacingErrorMessage(error, '消息暂时无法加载')
}

function messageText(message: ChatMessage) {
  if (message.recalled) return '消息已撤回'
  if (message.type === 'IMAGE') return '[图片]'
  if (message.type === 'STICKER') return '[表情]'
  if (message.type === 'POST_SHARE') return '该帖子已不存在或暂不可查看'
  if (message.type === 'MATERIAL_SHARE') return '[物料分享]'
  return message.content || '[消息]'
}

function SharedPostCopy({ share }: { share?: DirectPostShare }) {
  const theme = useAppTheme()
  const cover = share?.available ? staticPostCover(share.imageUrl) : null
  const [failedCover, setFailedCover] = useState<string | null>(null)
  if (!share?.available) return <View style={styles.cardCopy}>
    <Text style={[styles.cardKind, { color: theme.colors.textMuted }]}>帖子分享</Text>
    <Text style={[styles.cardUnavailable, { color: theme.colors.textMuted }]}>该帖子已不存在或暂不可查看</Text>
  </View>
  const meta = [share.authorName, share.boardName].filter(Boolean).join(' · ')
  return <View style={styles.cardRow}>
    {cover && failedCover !== cover ? <ScopedPostCoverImage
      uri={cover}
      style={[styles.cardCover, { backgroundColor: theme.colors.surfaceMuted }]}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
      accessible={false}
      onError={() => setFailedCover(cover)}
    /> : null}
    <View style={styles.cardCopy}>
      <Text style={[styles.cardKind, { color: theme.colors.accent }]}>帖子分享</Text>
      <Text numberOfLines={2} style={[styles.cardTitle, { color: theme.colors.text }]}>{share.title}</Text>
      {meta ? <Text numberOfLines={1} style={[styles.cardMeta, { color: theme.colors.textMuted }]}>{meta}</Text> : null}
      {share.summary ? <Text numberOfLines={2} style={[styles.cardSummary, { color: theme.colors.textMuted }]}>{share.summary}</Text> : null}
    </View>
  </View>
}

export default function DirectMessageScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const params = useLocalSearchParams<{ conversationId: string; peerName?: string; peerAvatar?: string; peerUid?: string }>()
  const conversationId = useMemo(() => searchString(params.conversationId), [params])
  const { status, user } = useAuth()
  const {
    accountId,
    conversations,
    threadFor,
    openConversation,
    closeConversation,
    ensureThread,
    refreshThread,
    loadOlder,
    sendMessage,
    retryMessage,
    refreshConversations,
  } = useDirectMessages()
  // A push deep link only carries the conversation id; the live list supplies
  // the peer identity so the header is never just "私信".
  const knownPeer = conversations.find((conversation) => conversation.id === conversationId)?.otherUser
  const peerName = searchString(params.peerName) || knownPeer?.name || '私信'
  const peerAvatar = searchString(params.peerAvatar) || knownPeer?.avatarUrl || null
  const peerUid = Number(searchString(params.peerUid)) || knownPeer?.uid || 0
  const accountReady = Boolean(user?.id && user.id === accountId)
  const thread = threadFor(conversationId)
  // A cached conversation needs a fresh viewer projection on a new entry.
  // Hold it behind the stable shell before the first frame, not after paint.
  const [entryPending, setEntryPending] = useState(() => thread.loaded)
  const presentation = directThreadPresentation(thread, accountReady && !entryPending)
  const displayedMessages = useMemo(() => accountReady && !entryPending ? [...thread.items].reverse() : [], [accountReady, entryPending, thread.items])
  const [draft, setDraft] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const listRef = useRef<FlatList<ChatMessage>>(null)
  const nearBottom = useRef(true)
  const previousNewest = useRef<string | null>(null)
  const openedThread = useRef<string | null>(null)
  const threadRef = useRef(thread)
  useEffect(() => { threadRef.current = thread }, [thread])

  useFocusEffect(useCallback(() => {
    if (status !== 'authenticated' || !conversationId || !accountReady) return
    const ownerConversation = accountId + ':' + conversationId
    if (openedThread.current !== ownerConversation) {
      openedThread.current = ownerConversation
      // Recheck viewer-specific projections on a new entry, but never reload
      // history on return from a shared post detail route.
      if (threadRef.current.loaded) {
        setEntryPending(true)
        void refreshThread(conversationId).finally(() => {
          if (openedThread.current === ownerConversation) setEntryPending(false)
        })
      } else setEntryPending(false)
    }
    openConversation(conversationId)
    return () => closeConversation(conversationId)
  }, [accountId, accountReady, closeConversation, conversationId, openConversation, refreshThread, status]))

  const scrollToEnd = useCallback((animated: boolean) => {
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated }))
  }, [])

  useEffect(() => {
    previousNewest.current = null
    nearBottom.current = true
    setDraft('')
    setSendError(null)
  }, [accountId, conversationId])

  // Inverted content starts at the newest message on its first actual frame.
  // No initial scroll from oldest to newest; prepending history also won't jump.
  useEffect(() => {
    const newest = displayedMessages[0]
    const prior = previousNewest.current
    previousNewest.current = newest?.id || null
    if (!newest || !prior || newest.id === prior) return
    if (nearBottom.current || newest.senderId === user?.id) scrollToEnd(true)
  }, [displayedMessages, scrollToEnd, user?.id])

  const send = () => {
    const content = draft.trim()
    if (!content || !conversationId || !accountReady || entryPending || !thread.loaded) return
    setDraft('')
    setSendError(null)
    nearBottom.current = true
    void sendMessage(conversationId, content).catch((error) => {
      setSendError(errorCopy(error))
    })
  }

  const retry = (message: ChatMessage) => {
    if (!accountReady || !message.localId || message.outgoing !== 'failed') return
    setSendError(null)
    void retryMessage(conversationId, message.localId).catch((error) => setSendError(errorCopy(error)))
  }

  const refresh = () => {
    if (!accountReady) return
    setRefreshing(true)
    void Promise.all([
      refreshThread(conversationId),
      refreshConversations({ silent: true }),
    ]).finally(() => setRefreshing(false))
  }

  const goBack = () => router.canGoBack() ? router.back() : router.replace('/messages')
  const profileRoute = Number.isInteger(peerUid) && peerUid > 0 ? profileRouteForUid(peerUid) : undefined

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能查看私信。" /></Screen>


  return <Screen edges={['top', 'bottom']}>
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: theme.colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回会话列表" onPress={goBack} style={styles.headerBack}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        {profileRoute ? <Pressable accessibilityRole="button" onPress={() => router.push(profileRoute)} style={styles.peerHeader}>
          <Avatar uid={peerUid} label={peerName} uri={peerAvatar} size={30} />
          <Text numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>{peerName}</Text>
        </Pressable> : <Text numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>{peerName}</Text>}
        <View style={styles.headerBack} />
      </View>
      {accountReady && !entryPending && thread.error && thread.items.length ? <View style={styles.inlineError}><Text style={[styles.inlineErrorText, { color: theme.colors.textMuted }]}>{thread.error}</Text><Pressable accessibilityRole="button" onPress={() => void refreshThread(conversationId)}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable></View> : null}
      <FlatList<ChatMessage>
        key={conversationId}
        ref={listRef}
        inverted
        data={displayedMessages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={displayedMessages.length ? styles.messageList : styles.emptyMessageList}
        maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 64 }}
        keyboardShouldPersistTaps="handled"
        onScroll={(event) => {
          nearBottom.current = event.nativeEvent.contentOffset.y < 90
        }}
        scrollEventThrottle={64}
        ListFooterComponent={accountReady && thread.hasOlder ? <Pressable accessibilityRole="button" disabled={thread.loadingOlder} onPress={() => void loadOlder(conversationId)} style={styles.olderButton}>
          {thread.loadingOlder ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent }}>加载更早消息</Text>}
        </Pressable> : null}
        ListEmptyComponent={presentation === 'loading' ? <ActivityIndicator accessibilityLabel="正在加载私信" color={theme.colors.accent} /> : presentation === 'error' ? <ErrorView message={thread.error || ''} onRetry={() => void ensureThread(conversationId)} /> : presentation === 'empty' ? <Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>还没有消息，互相关注后可以开始聊天。</Text> : null}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
        renderItem={({ item }) => {
          const own = item.senderId === user?.id
          const pending = item.outgoing === 'sending'
          const failed = item.outgoing === 'failed'
          const shared = !item.recalled && item.type === 'POST_SHARE'
          const share = shared && !thread.error ? item.postShare : undefined
          const destination = share?.available ? postDetailRoute(share.postId) : null
          return <View style={[styles.messageLine, own ? styles.messageLineOwn : styles.messageLinePeer]}>
            {!own ? <Avatar uid={peerUid} label={peerName} uri={peerAvatar} size={28} /> : null}
            <Pressable
              accessibilityRole={failed || destination ? 'button' : undefined}
              accessibilityLabel={failed ? '发送失败，点击重试' : share?.available ? `查看帖子 ${share.title}` : undefined}
              disabled={!accountReady || (!failed && !destination)}
              onPress={() => destination ? router.push(destination) : retry(item)}
              style={[styles.bubble, shared && styles.postBubble, {
                backgroundColor: own ? theme.colors.accentSoft : theme.colors.surface,
                borderColor: failed ? theme.colors.danger : theme.colors.border,
                opacity: pending ? 0.55 : 1,
              }]}
            >
              {shared ? <SharedPostCopy share={share} /> : <Text style={[styles.messageText, { color: theme.colors.text }]}>{messageText(item)}</Text>}
              {failed ? <Text style={[styles.failedHint, { color: theme.colors.danger }]}>发送失败，点击重试</Text> : null}
            </Pressable>
            {own ? <Avatar uid={user?.uid} label={user?.nickname || '我'} uri={user?.avatarUrl} size={28} /> : null}
          </View>
        }}
      />
      <View style={[styles.composer, { borderTopColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <TextInput
          accessibilityLabel="输入私信内容"
          maxLength={1000}
          multiline
          onChangeText={setDraft}
          onSubmitEditing={send}
          placeholder="发送消息…"
          placeholderTextColor={theme.colors.textMuted}
          returnKeyType="send"
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
          value={draft}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="发送私信" disabled={!accountReady || entryPending || !thread.loaded || !draft.trim()} onPress={send} style={[styles.sendButton, { backgroundColor: theme.colors.accent, opacity: !accountReady || entryPending || !thread.loaded || !draft.trim() ? 0.5 : 1 }]}>
          <Text style={[styles.sendLabel, { color: theme.colors.mediaOverlayText }]}>发送</Text>
        </Pressable>
      </View>
      {sendError ? <Text accessibilityRole="alert" style={[styles.sendError, { color: theme.colors.danger }]}>{sendError}</Text> : null}
    </KeyboardAvoidingView>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 54, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  headerBack: { width: 74, minHeight: 44, justifyContent: 'center' },
  back: { fontSize: 14, fontWeight: '600' },
  peerHeader: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  headerTitle: { maxWidth: 190, fontSize: 16, fontWeight: '700' },
  inlineError: { paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inlineErrorText: { flex: 1, fontSize: 12 },
  messageList: { paddingHorizontal: 13, paddingVertical: 15, gap: 12 },
  emptyMessageList: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  olderButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  emptyText: { textAlign: 'center', fontSize: 13, lineHeight: 20 },
  messageLine: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  messageLineOwn: { justifyContent: 'flex-end' },
  messageLinePeer: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '78%', minHeight: 38, paddingHorizontal: 12, paddingVertical: 9, borderWidth: StyleSheet.hairlineWidth, borderRadius: 3 },
  messageText: { fontSize: 15, lineHeight: 21 },
  postBubble: { width: '74%', maxWidth: 280, paddingHorizontal: 10, paddingVertical: 10 },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  cardCopy: { flex: 1, minWidth: 0, gap: 4 },
  cardKind: { fontSize: 11, fontWeight: '600' },
  cardTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  cardMeta: { fontSize: 11, lineHeight: 14 },
  cardSummary: { fontSize: 12, lineHeight: 16 },
  cardUnavailable: { fontSize: 12, lineHeight: 17 },
  cardCover: { width: 54, height: 54, borderRadius: 4 },
  failedHint: { marginTop: 5, fontSize: 11 },
  composer: { paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth, gap: 9 },
  input: { flex: 1, minHeight: 42, maxHeight: 112, paddingHorizontal: 11, paddingTop: 10, paddingBottom: 9, borderWidth: 1, borderRadius: 3, fontSize: 15, lineHeight: 20 },
  sendButton: { minWidth: 54, minHeight: 42, paddingHorizontal: 12, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  sendLabel: { fontSize: 13, fontWeight: '700' },
  sendError: { paddingHorizontal: 14, paddingBottom: 5, fontSize: 12 },
})
