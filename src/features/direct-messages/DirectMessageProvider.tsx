import * as Crypto from 'expo-crypto'
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { directMessagesApi } from '@/src/api/direct-messages'
import { useAuth } from '@/src/auth/AuthProvider'
import type { DirectConversation, DirectMessage } from '@/src/types/directMessages'
import { DirectMessageRealtimeClient, type RealtimeConnectionState } from '@/src/features/direct-messages/realtime-client'
import { setActiveConversationId } from '@/src/features/direct-messages/active-conversation'
import {
  directMessageReducer,
  emptyThread,
  initialDirectMessageState,
  latestServerMessageId,
  type ChatMessage,
  type ConversationThread,
} from '@/src/features/direct-messages/store'

/**
 * One app-level owner for private message state.
 *
 * Conversation list, every thread, unread totals and the realtime socket live
 * here, so the list, the chat screen and a push-triggered deep link all read
 * the same server-backed messages. Screens never open their own subscription.
 */

const CONVERSATION_REFRESH_DEBOUNCE_MS = 350
const FALLBACK_POLL_INTERVAL_MS = 45_000
const CATCH_UP_MAX_PAGES = 5

export type DirectMessageContextValue = {
  accountId: string | null
  conversations: DirectConversation[]
  conversationsLoading: boolean
  conversationsRefreshing: boolean
  conversationsError: string | null
  unreadTotal: number
  connectionState: RealtimeConnectionState
  refreshConversations: (options?: { silent?: boolean }) => Promise<void>
  threadFor: (conversationId: string) => ConversationThread
  openConversation: (conversationId: string) => void
  closeConversation: (conversationId: string) => void
  ensureThread: (conversationId: string) => Promise<void>
  refreshThread: (conversationId: string) => Promise<void>
  loadOlder: (conversationId: string) => Promise<void>
  sendMessage: (conversationId: string, content: string) => Promise<void>
  retryMessage: (conversationId: string, localId: string) => Promise<void>
  markConversationRead: (conversationId: string, messageId?: string) => Promise<void>
}

const DirectMessageContext = createContext<DirectMessageContextValue | null>(null)

function errorCopy(error: unknown) {
  if (error instanceof ApiError && error.status === 401) return '登录状态已失效，请重新登录。'
  if (error instanceof ApiError && error.status === 403) return '互相关注后才能发送私信。'
  if (error instanceof ApiError && error.status === 404) return '会话不存在或已不可用。'
  return getUserFacingErrorMessage(error, '私信暂时无法加载')
}

function createLocalId() {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function DirectMessageProvider({ children }: { children: React.ReactNode }) {
  const { status, user, sessionGeneration } = useAuth()
  const [state, dispatch] = useReducer(directMessageReducer, initialDirectMessageState)
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>('idle')
  const stateRef = useRef(state)
  const appStateRef = useRef<AppStateStatus>(AppState.currentState)
  const refreshInFlight = useRef<Promise<void> | null>(null)
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clientRef = useRef<DirectMessageRealtimeClient | null>(null)
  const accountRef = useRef<string | null>(null)
  // A new full read or an access denial invalidates earlier page responses.
  const threadEpochs = useRef(new Map<string, number>())

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const applyConversations = useCallback((conversations: readonly DirectConversation[]) => {
    dispatch({ type: 'conversations/loaded', conversations })
  }, [])

  const refreshConversations = useCallback(async (options?: { silent?: boolean }) => {
    const owner = accountRef.current
    if (!owner) return
    if (refreshInFlight.current) return refreshInFlight.current
    const task = (async () => {
      dispatch({ type: 'conversations/loading', refreshing: !options?.silent })
      try {
        const conversations = await directMessagesApi.list()
        // A response that lands after an account switch belongs to the previous
        // account and must never be painted into the new account's list.
        if (accountRef.current !== owner) return
        applyConversations(conversations)
      } catch (error) {
        if (accountRef.current !== owner) return
        dispatch({ type: 'conversations/error', message: errorCopy(error) })
      }
    })()
    refreshInFlight.current = task
    try {
      await task
    } finally {
      if (refreshInFlight.current === task) refreshInFlight.current = null
    }
  }, [applyConversations])

  const scheduleConversationRefresh = useCallback(() => {
    if (refreshTimer.current) return
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null
      void refreshConversations({ silent: true })
    }, CONVERSATION_REFRESH_DEBOUNCE_MS)
  }, [refreshConversations])

  const loadThread = useCallback(async (conversationId: string) => {
    if (!conversationId) return
    const owner = accountRef.current
    if (!owner) return
    const epoch = (threadEpochs.current.get(conversationId) || 0) + 1
    threadEpochs.current.set(conversationId, epoch)
    const current = () => accountRef.current === owner && threadEpochs.current.get(conversationId) === epoch
    dispatch({ type: 'thread/loading', conversationId })
    try {
      const page = await directMessagesApi.messages(conversationId)
      if (!current()) return
      dispatch({ type: 'thread/loaded', conversationId, page })
      if (stateRef.current.activeConversationId === conversationId) {
        const latest = page.messages[page.messages.length - 1]
        if (latest) void directMessagesApi.markRead(conversationId, latest.id).catch(() => undefined)
      }
    } catch (error) {
      if (!current()) return
      const inaccessible = error instanceof ApiError && [401, 403, 404].includes(error.status)
      if (inaccessible) threadEpochs.current.set(conversationId, epoch + 1)
      dispatch({ type: 'thread/error', conversationId, message: errorCopy(error), inaccessible })
    }
  }, [])

  const ensureThread = useCallback(async (conversationId: string) => {
    if (!conversationId) return
    const existing = stateRef.current.threads[conversationId]
    if (existing?.loaded || existing?.loading) return
    await loadThread(conversationId)
  }, [loadThread])

  const markConversationRead = useCallback(async (conversationId: string, messageId?: string) => {
    if (!accountRef.current) return
    dispatch({ type: 'conversation/read', conversationId })
    const thread = stateRef.current.threads[conversationId]
    const lastId = messageId || (thread ? latestServerMessageId(thread) : null)
    if (!lastId) return
    try {
      await directMessagesApi.markRead(conversationId, lastId)
    } catch {
      // A read receipt is best effort: the next sync re-sends the newest id.
    }
  }, [])

  const catchUpThread = useCallback(async (conversationId: string) => {
    const thread = stateRef.current.threads[conversationId]
    if (!thread?.loaded || thread.loading) return
    const owner = accountRef.current
    if (!owner) return
    const epoch = threadEpochs.current.get(conversationId) || 0
    const current = () => accountRef.current === owner && (threadEpochs.current.get(conversationId) || 0) === epoch
    let cursor = thread.cursor
    if (!cursor) {
      await loadThread(conversationId)
      return
    }
    for (let page = 0; page < CATCH_UP_MAX_PAGES; page += 1) {
      let result
      try {
        result = await directMessagesApi.messagesAfter(conversationId, cursor)
      } catch (error) {
        if (!current()) return
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
          threadEpochs.current.set(conversationId, epoch + 1)
          dispatch({ type: 'thread/error', conversationId, message: errorCopy(error), inaccessible: true })
        }
        throw error
      }
      if (!current()) return
      dispatch({ type: 'thread/catch-up', conversationId, page: result })
      if (stateRef.current.activeConversationId === conversationId && result.messages.length) {
        const newest = result.messages[result.messages.length - 1]
        void markConversationRead(conversationId, newest.id)
      }
      if (!result.hasMore || !result.cursor || result.cursor === cursor) return
      cursor = result.cursor
    }
  }, [loadThread, markConversationRead])

  const handleRealtimeEvent = useCallback((event: { changed: string[]; conversationIds: string[]; directMessages: number }) => {
    if (event.directMessages >= 0) dispatch({ type: 'unread/summary', unreadTotal: event.directMessages })
    if (!event.changed.includes('message')) return
    scheduleConversationRefresh()
    const loaded = stateRef.current.threads
    const targets = event.conversationIds.length
      ? event.conversationIds
      : stateRef.current.activeConversationId
        ? [stateRef.current.activeConversationId]
        : []
    for (const conversationId of targets) {
      if (!loaded[conversationId]?.loaded) continue
      void catchUpThread(conversationId).catch(() => undefined)
    }
  }, [catchUpThread, scheduleConversationRefresh])

  // Account lifecycle: one socket per signed-in account, torn down on logout or
  // switch so the previous account can never receive the next account's events.
  useEffect(() => {
    if (status !== 'authenticated' || !user?.id) return
    accountRef.current = user.id
    dispatch({ type: 'reset', accountId: user.id })
    void refreshConversations()
    const client = new DirectMessageRealtimeClient({
      getToken: () => apiClient.getAccessToken(),
      onEvent: handleRealtimeEvent,
      onStateChange: setConnectionState,
      onReauthRequired: async () => {
        // A 4001 close means the access token aged out; the HTTP layer owns the
        // refresh, so a single authenticated read is enough to get a new one.
        await directMessagesApi.list().catch(() => undefined)
      },
    })
    clientRef.current = client
    client.start()
    return () => {
      client.stop()
      clientRef.current = null
      accountRef.current = null
      threadEpochs.current.clear()
      if (refreshTimer.current) {
        clearTimeout(refreshTimer.current)
        refreshTimer.current = null
      }
      dispatch({ type: 'reset', accountId: null })
      setActiveConversationId(null)
      setConnectionState('idle')
    }
  }, [handleRealtimeEvent, refreshConversations, sessionGeneration, status, user?.id])

  // Foreground/background: a backgrounded app must not pretend its socket is
  // alive, and must re-sync everything the moment it comes back.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      const previous = appStateRef.current
      appStateRef.current = next
      if (next === previous) return
      const client = clientRef.current
      if (!client) return
      if (next === 'active') {
        client.resume()
        void refreshConversations({ silent: true })
        const active = stateRef.current.activeConversationId
        if (active) void catchUpThread(active).catch(() => undefined)
      } else if (next === 'background' || next === 'inactive') {
        client.pause()
      }
    })
    return () => subscription.remove()
  }, [catchUpThread, refreshConversations])

  // Low-frequency fallback: only while foreground and only while the socket is
  // not open. This is a safety net, never the primary transport.
  useEffect(() => {
    if (status !== 'authenticated') return
    if (connectionState === 'open') return
    const timer = setInterval(() => {
      if (appStateRef.current !== 'active') return
      void refreshConversations({ silent: true })
      const active = stateRef.current.activeConversationId
      if (active) void catchUpThread(active).catch(() => undefined)
    }, FALLBACK_POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [catchUpThread, connectionState, refreshConversations, status])

  const openConversation = useCallback((conversationId: string) => {
    dispatch({ type: 'active/set', conversationId })
    setActiveConversationId(conversationId)
    void ensureThread(conversationId)
    void markConversationRead(conversationId)
  }, [ensureThread, markConversationRead])

  const closeConversation = useCallback((conversationId: string) => {
    if (stateRef.current.activeConversationId !== conversationId) return
    dispatch({ type: 'active/set', conversationId: null })
    setActiveConversationId(null)
  }, [])

  const loadOlder = useCallback(async (conversationId: string) => {
    const thread = stateRef.current.threads[conversationId]
    if (!thread?.loaded || thread.loading || thread.loadingOlder) return
    const owner = accountRef.current
    const cursor = thread.olderCursor
    if (!owner || !cursor || !thread.hasOlder) return
    const epoch = threadEpochs.current.get(conversationId) || 0
    const current = () => accountRef.current === owner && (threadEpochs.current.get(conversationId) || 0) === epoch
    dispatch({ type: 'thread/older-loading', conversationId, value: true })
    try {
      const page = await directMessagesApi.messages(conversationId, cursor)
      if (!current()) return
      dispatch({ type: 'thread/older-loaded', conversationId, page })
    } catch (error) {
      if (!current()) return
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        threadEpochs.current.set(conversationId, epoch + 1)
        dispatch({ type: 'thread/error', conversationId, message: errorCopy(error), inaccessible: true })
      } else dispatch({ type: 'thread/older-error', conversationId, message: errorCopy(error) })
    }
  }, [])

  const deliver = useCallback(async (conversationId: string, text: string, clientMessageId: string) => {
    const senderId = user?.id || ''
    const owner = accountRef.current
    if (!owner || senderId !== owner) return
    const localId = createLocalId()
    const optimistic: ChatMessage = {
      id: localId,
      localId,
      clientMessageId,
      type: 'TEXT',
      content: text,
      senderId,
      createdAt: new Date().toISOString(),
      recalled: false,
      outgoing: 'sending',
    }
    dispatch({ type: 'message/outgoing', conversationId, message: optimistic })
    try {
      const message = await directMessagesApi.sendText(conversationId, text, clientMessageId)
      if (accountRef.current !== owner) return
      dispatch({ type: 'message/acknowledged', conversationId, localId, message })
      scheduleConversationRefresh()
      return
    } catch (error) {
      if (accountRef.current !== owner) return
      dispatch({ type: 'message/failed', conversationId, localId })
      throw error
    }
  }, [scheduleConversationRefresh, user?.id])

  const sendMessage = useCallback(async (conversationId: string, content: string) => {
    const text = content.trim()
    if (!text) return
    await deliver(conversationId, text, Crypto.randomUUID())
  }, [deliver])

  const retryMessage = useCallback(async (conversationId: string, localId: string) => {
    const owner = accountRef.current
    if (!owner) return
    const thread = stateRef.current.threads[conversationId]
    const message = thread?.items.find((item) => item.localId === localId)
    if (!message || message.outgoing !== 'failed') return
    dispatch({ type: 'message/retrying', conversationId, localId })
    const clientMessageId = message.clientMessageId || Crypto.randomUUID()
    try {
      // Same idempotency key: a retry that already reached the server returns
      // the original message instead of creating a second one.
      const sent = await directMessagesApi.sendText(conversationId, message.content, clientMessageId)
      if (accountRef.current !== owner) return
      dispatch({ type: 'message/acknowledged', conversationId, localId, message: sent })
      scheduleConversationRefresh()
    } catch (error) {
      if (accountRef.current !== owner) return
      dispatch({ type: 'message/failed', conversationId, localId })
      throw error
    }
  }, [scheduleConversationRefresh])

  const threadFor = useCallback((conversationId: string) => state.threads[conversationId] || emptyThread(), [state.threads])

  const value = useMemo<DirectMessageContextValue>(() => ({
    accountId: state.accountId,
    conversations: state.conversations,
    conversationsLoading: state.conversationsLoading,
    conversationsRefreshing: state.conversationsRefreshing,
    conversationsError: state.conversationsError,
    unreadTotal: state.unreadTotal,
    connectionState,
    refreshConversations,
    threadFor,
    openConversation,
    closeConversation,
    ensureThread,
    refreshThread: loadThread,
    loadOlder,
    sendMessage,
    retryMessage,
    markConversationRead,
  }), [
    closeConversation,
    connectionState,
    ensureThread,
    loadOlder,
    loadThread,
    markConversationRead,
    openConversation,
    refreshConversations,
    retryMessage,
    sendMessage,
    state.accountId,
    state.conversations,
    state.conversationsError,
    state.conversationsLoading,
    state.conversationsRefreshing,
    state.unreadTotal,
    threadFor,
  ])

  return <DirectMessageContext.Provider value={value}>{children}</DirectMessageContext.Provider>
}

export function useDirectMessages() {
  const value = useContext(DirectMessageContext)
  if (!value) throw new Error('useDirectMessages must be used inside DirectMessageProvider')
  return value
}

export function useConversationThread(conversationId: string) {
  const { threadFor } = useDirectMessages()
  return threadFor(conversationId)
}

export type { ChatMessage, ConversationThread, DirectMessage }
