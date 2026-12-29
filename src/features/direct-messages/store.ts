import type { DirectConversation, DirectMessage, DirectMessagePage } from '@/src/types/directMessages'

/**
 * App-level private message state.
 *
 * The conversation list, every open thread and the global unread count live in
 * one reducer so a realtime event, an HTTP page load and a cold-start catch-up
 * all converge on the same message set. Messages are keyed by the server id;
 * optimistic bubbles carry a `localId` and are retired as soon as the server
 * echo (matched by `clientMessageId`) arrives.
 */

export type OutgoingState = 'sending' | 'failed'

export type ChatMessage = DirectMessage & {
  localId?: string
  outgoing?: OutgoingState
}

export type ConversationThread = {
  items: ChatMessage[]
  /** Newest server cursor this thread has observed. */
  cursor: string | null
  /** Oldest cursor for pagination, only used when loading older pages. */
  olderCursor: string | null
  hasOlder: boolean
  peerLastReadAt: string | null
  loaded: boolean
  loading: boolean
  loadingOlder: boolean
  error: string | null
}

export type DirectMessageState = {
  accountId: string | null
  conversations: DirectConversation[]
  threads: Record<string, ConversationThread>
  activeConversationId: string | null
  conversationsLoaded: boolean
  conversationsLoading: boolean
  conversationsRefreshing: boolean
  conversationsError: string | null
  /** Server-reported DM unread total; the number the tab badge should trust. */
  unreadTotal: number
}

export const initialDirectMessageState: DirectMessageState = {
  accountId: null,
  conversations: [],
  threads: {},
  activeConversationId: null,
  conversationsLoaded: false,
  conversationsLoading: false,
  conversationsRefreshing: false,
  conversationsError: null,
  unreadTotal: 0,
}

/**
 * A shared empty thread keeps `threadFor()` referentially stable for threads
 * that have not been loaded yet, so memoized screens do not re-render on every
 * provider tick.
 */
const EMPTY_THREAD: ConversationThread = {
  items: [],
  cursor: null,
  olderCursor: null,
  hasOlder: false,
  peerLastReadAt: null,
  loaded: false,
  loading: false,
  loadingOlder: false,
  error: null,
}

export function emptyThread(): ConversationThread {
  return EMPTY_THREAD
}

export function compareMessages(left: ChatMessage, right: ChatMessage) {
  const leftPending = Boolean(left.localId)
  const rightPending = Boolean(right.localId)
  if (leftPending !== rightPending) return leftPending ? 1 : -1
  const leftTime = Date.parse(left.createdAt)
  const rightTime = Date.parse(right.createdAt)
  if (Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime !== rightTime) return leftTime - rightTime
  if (left.createdAt !== right.createdAt) return left.createdAt < right.createdAt ? -1 : 1
  // The id tie-break keeps ordering stable when two messages share a timestamp.
  if (left.id === right.id) return 0
  return left.id < right.id ? -1 : 1
}

/**
 * Merge server messages into a thread:
 * - a server message replaces the optimistic bubble that shares its
 *   `clientMessageId`, so a realtime echo can beat the HTTP response;
 * - duplicate ids collapse;
 * - unacknowledged optimistic messages survive until acknowledged or failed.
 */
export function mergeMessages(current: readonly ChatMessage[], incoming: readonly DirectMessage[]): ChatMessage[] {
  if (!incoming.length) return current as ChatMessage[]
  const incomingIds = new Set(incoming.map((message) => message.id))
  const incomingClientIds = new Set(
    incoming.map((message) => message.clientMessageId).filter((value): value is string => Boolean(value)),
  )
  const merged = new Map<string, ChatMessage>()
  for (const message of current) {
    if (incomingIds.has(message.id)) continue
    if (message.clientMessageId && incomingClientIds.has(message.clientMessageId)) continue
    merged.set(message.id, message)
  }
  for (const message of incoming) merged.set(message.id, message)
  return Array.from(merged.values()).sort(compareMessages)
}

export function countUnread(conversations: readonly DirectConversation[]) {
  return conversations.reduce((total, conversation) => total + Math.max(0, conversation.unreadCount), 0)
}

/** Replace the thread's newest page (initial load) without losing optimistic rows. */
export function applyThreadPage(thread: ConversationThread, page: DirectMessagePage): ConversationThread {
  const pending = thread.items.filter((message) => Boolean(message.localId))
  const serverMessages = page.messages as readonly DirectMessage[]
  return {
    ...thread,
    items: mergeMessages(pending, serverMessages),
    cursor: page.cursor || thread.cursor,
    olderCursor: page.beforeCursor || thread.olderCursor,
    hasOlder: page.hasOlder,
    peerLastReadAt: page.peerLastReadAt || thread.peerLastReadAt,
    loaded: true,
    loading: false,
    loadingOlder: false,
    error: null,
  }
}

/** Merge an incremental page; pagination flags are owned by the initial load. */
export function applyThreadCatchUp(thread: ConversationThread, page: DirectMessagePage): ConversationThread {
  const next: ConversationThread = {
    ...thread,
    items: mergeMessages(thread.items, page.messages as readonly DirectMessage[]),
    cursor: page.cursor || thread.cursor,
    peerLastReadAt: page.peerLastReadAt || thread.peerLastReadAt,
    loading: false,
  }
  return next
}

/** Prepend an older page and keep the older pagination cursor moving backwards. */
export function applyOlderPage(thread: ConversationThread, page: DirectMessagePage): ConversationThread {
  return {
    ...thread,
    items: mergeMessages(thread.items, page.messages as readonly DirectMessage[]),
    olderCursor: page.beforeCursor || thread.olderCursor,
    hasOlder: page.hasOlder,
    loadingOlder: false,
  }
}

export function latestServerMessageId(thread: ConversationThread): string | null {
  for (let index = thread.items.length - 1; index >= 0; index -= 1) {
    const message = thread.items[index]
    if (!message.localId) return message.id
  }
  return null
}

export type DirectMessageAction =
  | { type: 'reset'; accountId: string | null }
  | { type: 'conversations/loading'; refreshing: boolean }
  | { type: 'conversations/loaded'; conversations: readonly DirectConversation[]; unreadTotal?: number }
  | { type: 'conversations/error'; message: string }
  | { type: 'unread/summary'; unreadTotal: number }
  | { type: 'thread/loading'; conversationId: string }
  | { type: 'thread/loaded'; conversationId: string; page: DirectMessagePage }
  | { type: 'thread/catch-up'; conversationId: string; page: DirectMessagePage }
  | { type: 'thread/error'; conversationId: string; message: string; inaccessible?: boolean }
  | { type: 'thread/older-loading'; conversationId: string; value: boolean }
  | { type: 'thread/older-loaded'; conversationId: string; page: DirectMessagePage }
  | { type: 'thread/older-error'; conversationId: string; message: string }
  | { type: 'message/outgoing'; conversationId: string; message: ChatMessage }
  | { type: 'message/acknowledged'; conversationId: string; localId: string; message: DirectMessage }
  | { type: 'message/failed'; conversationId: string; localId: string }
  | { type: 'message/retrying'; conversationId: string; localId: string }
  | { type: 'active/set'; conversationId: string | null }
  | { type: 'conversation/read'; conversationId: string }

function withThread(
  state: DirectMessageState,
  conversationId: string,
  update: (thread: ConversationThread) => ConversationThread,
): DirectMessageState {
  const thread = state.threads[conversationId] || emptyThread()
  return { ...state, threads: { ...state.threads, [conversationId]: update(thread) } }
}

export function directMessageReducer(state: DirectMessageState, action: DirectMessageAction): DirectMessageState {
  switch (action.type) {
    case 'reset':
      return { ...initialDirectMessageState, accountId: action.accountId }
    case 'conversations/loading':
      return {
        ...state,
        conversationsLoading: !action.refreshing && !state.conversationsLoaded,
        conversationsRefreshing: action.refreshing,
        conversationsError: null,
      }
    case 'conversations/loaded': {
      const unreadTotal = action.unreadTotal === undefined ? countUnread(action.conversations) : Math.max(0, action.unreadTotal)
      return {
        ...state,
        conversations: [...action.conversations],
        conversationsLoaded: true,
        conversationsLoading: false,
        conversationsRefreshing: false,
        conversationsError: null,
        unreadTotal,
        // Threads are intentionally not pruned here: a push deep link can open
        // a conversation that is outside the newest page of the list.
      }
    }
    case 'conversations/error':
      return {
        ...state,
        conversationsLoading: false,
        conversationsRefreshing: false,
        conversationsError: action.message,
      }
    case 'unread/summary':
      return { ...state, unreadTotal: Math.max(0, action.unreadTotal) }
    case 'thread/loading':
      return withThread(state, action.conversationId, (thread) => ({ ...thread, loading: true, error: null }))
    case 'thread/loaded':
      return withThread(state, action.conversationId, (thread) => applyThreadPage(thread, action.page))
    case 'thread/catch-up':
      return withThread(state, action.conversationId, (thread) => applyThreadCatchUp(thread, action.page))
    case 'thread/error':
      return withThread(state, action.conversationId, (thread) => ({
        ...(action.inaccessible ? emptyThread() : thread),
        loading: false,
        loadingOlder: false,
        error: action.message,
      }))
    case 'thread/older-loading':
      return withThread(state, action.conversationId, (thread) => ({ ...thread, loadingOlder: action.value }))
    case 'thread/older-loaded':
      return withThread(state, action.conversationId, (thread) => applyOlderPage(thread, action.page))
    case 'thread/older-error':
      return withThread(state, action.conversationId, (thread) => ({
        ...thread,
        loadingOlder: false,
        error: action.message,
      }))
    case 'message/outgoing':
      return withThread(state, action.conversationId, (thread) => ({
        ...thread,
        items: [...thread.items, action.message].sort(compareMessages),
      }))
    case 'message/acknowledged':
      return withThread(state, action.conversationId, (thread) => ({
        ...thread,
        items: mergeMessages(
          thread.items.filter((message) => message.localId !== action.localId),
          [action.message],
        ),
      }))
    case 'message/failed':
      return withThread(state, action.conversationId, (thread) => ({
        ...thread,
        items: thread.items.map((message) => message.localId === action.localId ? { ...message, outgoing: 'failed' as const } : message),
      }))
    case 'message/retrying':
      return withThread(state, action.conversationId, (thread) => ({
        ...thread,
        items: thread.items.map((message) => message.localId === action.localId ? { ...message, outgoing: 'sending' as const } : message),
      }))
    case 'active/set':
      return { ...state, activeConversationId: action.conversationId }
    case 'conversation/read': {
      const conversations = state.conversations.map((conversation) => (
        conversation.id === action.conversationId && conversation.unreadCount > 0
          ? { ...conversation, unreadCount: 0 }
          : conversation
      ))
      return { ...state, conversations, unreadTotal: countUnread(conversations) }
    }
    default:
      return state
  }
}
