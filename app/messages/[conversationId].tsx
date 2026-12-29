import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { getUserFacingErrorMessage, ApiError } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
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
  if (message.type === 'POST_SHARE') return '[帖子分享]'
  if (message.type === 'MATERIAL_SHARE') return '[物料分享]'
  return message.content || '[消息]'
}

export default function DirectMessageScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const params = useLocalSearchParams<{ conversationId: string; peerName?: string; peerAvatar?: string; peerUid?: string }>()
  const conversationId = useMemo(() => searchString(params.conversationId), [params])
  const { status, user } = useAuth()
  const {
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
  const thread = threadFor(conversationId)
  const [draft, setDraft] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const listRef = useRef<FlatList<ChatMessage>>(null)
  const nearBottom = useRef(true)
  const previousCount = useRef(0)
  const initialScrollPending = useRef(true)

  useFocusEffect(useCallback(() => {
    if (status !== 'authenticated' || !conversationId) return
    openConversation(conversationId)
    return () => closeConversation(conversationId)
  }, [closeConversation, conversationId, openConversation, status]))

  const scrollToEnd = useCallback((animated: boolean) => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated }))
  }, [])

  // New messages land without a reload; only follow them when the reader is
  // already at the bottom, so paging through history is never hijacked.
  useEffect(() => {
    const count = thread.items.length
    const grew = count > previousCount.current
    previousCount.current = count
    if (!grew) return
    const last = thread.items[count - 1]
    const ownMessage = Boolean(last && !last.localId && last.senderId === user?.id)
    if (initialScrollPending.current) {
      initialScrollPending.current = false
      scrollToEnd(false)
      return
    }
    if (nearBottom.current || ownMessage) scrollToEnd(true)
  }, [scrollToEnd, thread.items, user?.id])

  const send = () => {
    const content = draft.trim()
    if (!content || !conversationId) return
    setDraft('')
    setSendError(null)
    nearBottom.current = true
    void sendMessage(conversationId, content).catch((error) => {
      setSendError(errorCopy(error))
    })
  }

  const retry = (message: ChatMessage) => {
    if (!message.localId || message.outgoing !== 'failed') return
    setSendError(null)
    void retryMessage(conversationId, message.localId).catch((error) => setSendError(errorCopy(error)))
  }

  const refresh = () => {
    setRefreshing(true)
    initialScrollPending.current = true
    void Promise.all([
      refreshThread(conversationId),
      refreshConversations({ silent: true }),
    ]).finally(() => setRefreshing(false))
  }

  const goBack = () => router.canGoBack() ? router.back() : router.replace('/messages')
  const profileRoute = Number.isInteger(peerUid) && peerUid > 0 ? profileRouteForUid(peerUid) : undefined

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能查看私信。" /></Screen>

  const empty = !thread.loaded && thread.loading
  const fatalError = thread.error && !thread.items.length && !thread.loading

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
      {fatalError ? <View style={styles.center}><ErrorView message={thread.error || ''} onRetry={() => void ensureThread(conversationId)} /></View> : null}
      {empty ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      {thread.error && thread.items.length ? <View style={styles.inlineError}><Text style={[styles.inlineErrorText, { color: theme.colors.textMuted }]}>{thread.error}</Text><Pressable accessibilityRole="button" onPress={() => void ensureThread(conversationId)}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable></View> : null}
      {!fatalError && !empty ? <FlatList<ChatMessage>
        ref={listRef}
        data={thread.items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={thread.items.length ? styles.messageList : styles.emptyMessageList}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        keyboardShouldPersistTaps="handled"
        onScroll={(event) => {
          const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent
          const distance = contentSize.height - (contentOffset.y + layoutMeasurement.height)
          nearBottom.current = distance < 90
        }}
        scrollEventThrottle={64}
        ListHeaderComponent={thread.hasOlder ? <Pressable accessibilityRole="button" disabled={thread.loadingOlder} onPress={() => void loadOlder(conversationId)} style={styles.olderButton}>
          {thread.loadingOlder ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent }}>加载更早消息</Text>}
        </Pressable> : null}
        ListEmptyComponent={<Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>还没有消息，互相关注后可以开始聊天。</Text>}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
        renderItem={({ item }) => {
          const own = item.senderId === user?.id
          const pending = item.outgoing === 'sending'
          const failed = item.outgoing === 'failed'
          return <View style={[styles.messageLine, own ? styles.messageLineOwn : styles.messageLinePeer]}>
            {!own ? <Avatar uid={peerUid} label={peerName} uri={peerAvatar} size={28} /> : null}
            <Pressable
              accessibilityRole={failed ? 'button' : undefined}
              accessibilityLabel={failed ? '发送失败，点击重试' : undefined}
              disabled={!failed}
              onPress={() => retry(item)}
              style={[styles.bubble, {
                backgroundColor: own ? theme.colors.accentSoft : theme.colors.surface,
                borderColor: failed ? theme.colors.danger : theme.colors.border,
                opacity: pending ? 0.55 : 1,
              }]}
            >
              <Text style={[styles.messageText, { color: theme.colors.text }]}>{messageText(item)}</Text>
              {failed ? <Text style={[styles.failedHint, { color: theme.colors.danger }]}>发送失败，点击重试</Text> : null}
            </Pressable>
            {own ? <Avatar uid={user?.uid} label={user?.nickname || '我'} uri={user?.avatarUrl} size={28} /> : null}
          </View>
        }}
      /> : null}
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
        <Pressable accessibilityRole="button" accessibilityLabel="发送私信" disabled={!draft.trim()} onPress={send} style={[styles.sendButton, { backgroundColor: theme.colors.accent, opacity: !draft.trim() ? 0.5 : 1 }]}>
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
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
  failedHint: { marginTop: 5, fontSize: 11 },
  composer: { paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth, gap: 9 },
  input: { flex: 1, minHeight: 42, maxHeight: 112, paddingHorizontal: 11, paddingTop: 10, paddingBottom: 9, borderWidth: 1, borderRadius: 3, fontSize: 15, lineHeight: 20 },
  sendButton: { minWidth: 54, minHeight: 42, paddingHorizontal: 12, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  sendLabel: { fontSize: 13, fontWeight: '700' },
  sendError: { paddingHorizontal: 14, paddingBottom: 5, fontSize: 12 },
})
