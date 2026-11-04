import * as Crypto from 'expo-crypto'
import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { getUserFacingErrorMessage,  ApiError  } from '@/src/api/client'
import { directMessagesApi } from '@/src/api/direct-messages'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { profileRouteForUid } from '@/src/lib/user-identity'
import type { DirectMessage } from '@/src/types/directMessages'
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

function messageText(message: DirectMessage) {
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
  const conversationId = searchString(params.conversationId)
  const peerName = searchString(params.peerName) || '私信'
  const peerAvatar = searchString(params.peerAvatar) || null
  const peerUid = Number(searchString(params.peerUid))
  const { status, user } = useAuth()
  const [messages, setMessages] = useState<DirectMessage[]>([])
  const [hasOlder, setHasOlder] = useState(false)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const busySend = useRef(false)
  const listRef = useRef<FlatList<DirectMessage>>(null)
  const scrollToEndAfterLayout = useRef(false)
  const beforeCursorRef = useRef<string | null>(null)
  const hasOlderRef = useRef(false)
  const loadingOlderRef = useRef(false)
  const hasLoadedMessagesRef = useRef(false)

  const load = useCallback(async (refresh = false) => {
    if (!conversationId) {
      setError('会话不存在或已不可用。')
      setLoading(false)
      return
    }
    if (refresh) setRefreshing(true)
    else if (!hasLoadedMessagesRef.current) setLoading(true)
    setError(null)
    try {
      const page = await directMessagesApi.messages(conversationId)
      hasLoadedMessagesRef.current = true
      setMessages([...page.messages])
      beforeCursorRef.current = page.beforeCursor
      setHasOlder(page.hasOlder)
      hasOlderRef.current = page.hasOlder
      scrollToEndAfterLayout.current = true
      const latest = page.messages[page.messages.length - 1]
      if (latest) void directMessagesApi.markRead(conversationId, latest.id).catch(() => undefined)
    } catch (cause) {
      setError(errorCopy(cause))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [conversationId])

  useFocusEffect(useCallback(() => {
    if (status === 'authenticated') void load()
  }, [load, status]))

  const loadOlder = useCallback(async () => {
    const cursor = beforeCursorRef.current
    if (!conversationId || !cursor || !hasOlderRef.current || loadingOlderRef.current) return
    loadingOlderRef.current = true
    setLoadingOlder(true)
    setSendError(null)
    try {
      const page = await directMessagesApi.messages(conversationId, cursor)
      setMessages((current) => {
        const known = new Set(current.map((item) => item.id))
        return [...page.messages.filter((item) => !known.has(item.id)), ...current]
      })
      beforeCursorRef.current = page.beforeCursor
      hasOlderRef.current = page.hasOlder
      setHasOlder(page.hasOlder)
    } catch (cause) {
      setSendError(errorCopy(cause))
    } finally {
      loadingOlderRef.current = false
      setLoadingOlder(false)
    }
  }, [conversationId])

  const send = useCallback(async () => {
    const content = draft.trim()
    if (!content || !conversationId || busySend.current) return
    busySend.current = true
    setSending(true)
    setSendError(null)
    try {
      const message = await directMessagesApi.sendText(conversationId, content, Crypto.randomUUID())
      setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message])
      setDraft('')
      scrollToEndAfterLayout.current = true
    } catch (cause) {
      const copy = cause instanceof ApiError && cause.status === 403
        ? '互相关注后才能发送私信。'
        : errorCopy(cause)
      setSendError(copy)
    } finally {
      busySend.current = false
      setSending(false)
    }
  }, [conversationId, draft])

  const goBack = () => router.canGoBack() ? router.back() : router.replace('/messages')
  const profileRoute = Number.isInteger(peerUid) && peerUid > 0 ? profileRouteForUid(peerUid) : undefined

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能查看私信。" /></Screen>

  return <Screen edges={['top', 'bottom']}>
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: theme.colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回会话列表" onPress={goBack} style={styles.headerBack}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        {profileRoute ? <Pressable accessibilityRole="button" onPress={() => router.push(profileRoute)} style={styles.peerHeader}>
          <Avatar label={peerName} uri={peerAvatar} size={30} />
          <Text numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>{peerName}</Text>
        </Pressable> : <Text numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>{peerName}</Text>}
        <View style={styles.headerBack} />
      </View>
      {error && !messages.length && !loading ? <View style={styles.center}><ErrorView message={error} onRetry={() => void load(true)} /></View> : null}
      {loading && !messages.length ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      {error && messages.length ? <View style={styles.inlineError}><Text style={[styles.inlineErrorText, { color: theme.colors.textMuted }]}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load(true)}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable></View> : null}
      {(!error || messages.length > 0) && !(loading && !messages.length) ? <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={messages.length ? styles.messageList : styles.emptyMessageList}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={hasOlder ? <Pressable accessibilityRole="button" disabled={loadingOlder} onPress={() => void loadOlder()} style={styles.olderButton}>
          {loadingOlder ? <ActivityIndicator size="small" color={theme.colors.accent} /> : <Text style={{ color: theme.colors.accent }}>加载更早消息</Text>}
        </Pressable> : null}
        ListEmptyComponent={<Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>还没有消息，互相关注后可以开始聊天。</Text>}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
        onContentSizeChange={() => {
          if (!scrollToEndAfterLayout.current) return
          scrollToEndAfterLayout.current = false
          requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: false }))
        }}
        renderItem={({ item }) => {
          const own = item.senderId === user?.id
          return <View style={[styles.messageLine, own ? styles.messageLineOwn : styles.messageLinePeer]}>
            {!own ? <Avatar label={peerName} uri={peerAvatar} size={28} /> : null}
            <View style={[styles.bubble, { backgroundColor: own ? theme.colors.accentSoft : theme.colors.surface, borderColor: theme.colors.border }]}>
              <Text style={[styles.messageText, { color: theme.colors.text }]}>{messageText(item)}</Text>
            </View>
            {own ? <Avatar label={user?.nickname || '我'} uri={user?.avatarUrl} size={28} /> : null}
          </View>
        }}
      /> : null}
      <View style={[styles.composer, { borderTopColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <TextInput
          accessibilityLabel="输入私信内容"
          editable={!sending}
          maxLength={1000}
          multiline
          onChangeText={setDraft}
          onSubmitEditing={() => void send()}
          placeholder="发送消息…"
          placeholderTextColor={theme.colors.textMuted}
          returnKeyType="send"
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
          value={draft}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="发送私信" disabled={!draft.trim() || sending} onPress={() => void send()} style={[styles.sendButton, { backgroundColor: theme.colors.accent, opacity: !draft.trim() || sending ? 0.5 : 1 }]}>
          <Text style={[styles.sendLabel, { color: theme.colors.mediaOverlayText }]}>{sending ? '发送中' : '发送'}</Text>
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
  composer: { paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth, gap: 9 },
  input: { flex: 1, minHeight: 42, maxHeight: 112, paddingHorizontal: 11, paddingTop: 10, paddingBottom: 9, borderWidth: 1, borderRadius: 3, fontSize: 15, lineHeight: 20 },
  sendButton: { minWidth: 54, minHeight: 42, paddingHorizontal: 12, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  sendLabel: { fontSize: 13, fontWeight: '700' },
  sendError: { paddingHorizontal: 14, paddingBottom: 5, fontSize: 12 },
})
