import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  applyOlderPage,
  applyThreadCatchUp,
  applyThreadPage,
  countUnread,
  directMessageReducer,
  emptyThread,
  initialDirectMessageState,
  latestServerMessageId,
  mergeMessages,
  type ChatMessage,
  type DirectMessageState,
} from '@/src/features/direct-messages/store'
import {
  REALTIME_RECONNECT_DELAYS_MS,
  parseRealtimeEvent,
  realtimeSocketUrl,
  reconnectDelayMs,
} from '@/src/features/direct-messages/realtime-client'
import {
  conversationIdFromLink,
  setActiveConversationId,
  shouldSuppressForegroundBanner,
} from '@/src/features/direct-messages/active-conversation'
import type { DirectConversation, DirectMessage, DirectMessagePage } from '@/src/types/directMessages'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

function message(id: string, createdAt: string, extra: Partial<DirectMessage> = {}): DirectMessage {
  return {
    id,
    type: 'TEXT',
    content: `content-${id}`,
    senderId: 'user-a',
    createdAt,
    recalled: false,
    clientMessageId: null,
    ...extra,
  }
}

function conversation(id: string, unreadCount: number, latestAt = '2026-11-26T10:00:00.000Z'): DirectConversation {
  return {
    id,
    lastMessageAt: latestAt,
    otherUser: { id: `peer-${id}`, uid: 1, name: `peer-${id}`, avatarUrl: null },
    latestMessage: { id: `m-${id}`, preview: 'hi', createdAt: latestAt, senderId: `peer-${id}`, type: 'TEXT', recalled: false },
    unreadCount,
  }
}

function page(messages: DirectMessage[], overrides: Partial<DirectMessagePage> = {}): DirectMessagePage {
  return {
    messages,
    cursor: messages.length ? `${messages[messages.length - 1].createdAt}|${messages[messages.length - 1].id}` : null,
    beforeCursor: messages.length ? `${messages[0].createdAt}|${messages[0].id}` : null,
    hasOlder: false,
    hasMore: false,
    peerLastReadAt: null,
    ...overrides,
  }
}

test('messages are deduplicated by server id and ordered stably', () => {
  const first = message('b', '2026-11-26T10:00:00.000Z')
  const second = message('a', '2026-11-26T10:00:00.000Z')
  const later = message('c', '2026-11-26T10:00:01.000Z')
  const merged = mergeMessages([first], [second, later, first])
  assert.deepEqual(merged.map((item) => item.id), ['a', 'b', 'c'])
  // Re-merging the same payload never duplicates.
  assert.deepEqual(mergeMessages(merged, [second, later]).map((item) => item.id), ['a', 'b', 'c'])
})

test('a realtime echo retires the optimistic bubble through clientMessageId', () => {
  const optimistic: ChatMessage = {
    ...message('local-1', '2026-11-26T10:00:02.000Z'),
    localId: 'local-1',
    clientMessageId: 'client-1',
    outgoing: 'sending',
  }
  const echo = message('server-1', '2026-11-26T10:00:02.500Z', { clientMessageId: 'client-1' })
  const merged = mergeMessages([optimistic], [echo])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].id, 'server-1')
  assert.equal(merged[0].localId, undefined)
})

test('unacknowledged optimistic messages survive a catch-up and stay last', () => {
  const optimistic: ChatMessage = {
    ...message('local-2', '2026-11-26T10:00:05.000Z'),
    localId: 'local-2',
    clientMessageId: 'client-2',
    outgoing: 'failed',
  }
  const merged = mergeMessages([optimistic], [message('server-2', '2026-11-26T10:00:03.000Z')])
  assert.deepEqual(merged.map((item) => item.id), ['server-2', 'local-2'])
})

test('the initial page keeps optimistic rows and records the server cursor', () => {
  const optimistic: ChatMessage = {
    ...message('local-3', '2026-11-26T10:00:09.000Z'),
    localId: 'local-3',
    clientMessageId: 'client-3',
    outgoing: 'sending',
  }
  const thread = { ...emptyThread(), items: [optimistic], loading: true }
  const next = applyThreadPage(thread, page([message('s1', '2026-11-26T10:00:01.000Z'), message('s2', '2026-11-26T10:00:02.000Z')], { hasOlder: true }))
  assert.deepEqual(next.items.map((item) => item.id), ['s1', 's2', 'local-3'])
  assert.equal(next.cursor, '2026-11-26T10:00:02.000Z|s2')
  assert.equal(next.olderCursor, '2026-11-26T10:00:01.000Z|s1')
  assert.equal(next.hasOlder, true)
  assert.equal(next.loaded, true)
  assert.equal(next.loading, false)
})

test('incremental catch-up never rewrites pagination flags', () => {
  const thread = { ...emptyThread(), loaded: true, hasOlder: true, olderCursor: 'old', cursor: '2026-11-26T10:00:02.000Z|s2' }
  const next = applyThreadCatchUp(thread, page([message('s3', '2026-11-26T10:00:03.000Z')], { hasOlder: false, hasMore: true }))
  assert.equal(next.hasOlder, true)
  assert.equal(next.olderCursor, 'old')
  assert.equal(next.cursor, '2026-11-26T10:00:03.000Z|s3')
  assert.deepEqual(next.items.map((item) => item.id), ['s3'])
})

test('older pages prepend without disturbing the newest cursor', () => {
  const thread = { ...emptyThread(), loaded: true, cursor: 'newest', items: [message('s5', '2026-11-26T10:00:05.000Z')] }
  const next = applyOlderPage(thread, page([message('s3', '2026-11-26T10:00:03.000Z')], { hasOlder: true }))
  assert.deepEqual(next.items.map((item) => item.id), ['s3', 's5'])
  assert.equal(next.cursor, 'newest')
  assert.equal(next.hasOlder, true)
})

test('unread totals and the newest server message id ignore optimistic rows', () => {
  assert.equal(countUnread([conversation('a', 2), conversation('b', 3), conversation('c', -1)]), 5)
  const thread = {
    ...emptyThread(),
    items: [
      message('s1', '2026-11-26T10:00:01.000Z'),
      { ...message('local-4', '2026-11-26T10:00:09.000Z'), localId: 'local-4', outgoing: 'sending' as const },
    ],
  }
  assert.equal(latestServerMessageId(thread), 's1')
})

test('account reset clears every cached thread so accounts cannot bleed', () => {
  const loaded: DirectMessageState = {
    ...initialDirectMessageState,
    accountId: 'user-a',
    conversations: [conversation('a', 4)],
    threads: { a: { ...emptyThread(), loaded: true, items: [message('s1', '2026-11-26T10:00:01.000Z')] } },
    unreadTotal: 4,
  }
  const switched = directMessageReducer(loaded, { type: 'reset', accountId: 'user-b' })
  assert.equal(switched.accountId, 'user-b')
  assert.deepEqual(switched.conversations, [])
  assert.deepEqual(switched.threads, {})
  assert.equal(switched.unreadTotal, 0)
})

test('reading one conversation only clears that conversation', () => {
  const state: DirectMessageState = {
    ...initialDirectMessageState,
    accountId: 'user-a',
    conversations: [conversation('a', 2), conversation('b', 1)],
    unreadTotal: 3,
  }
  const next = directMessageReducer(state, { type: 'conversation/read', conversationId: 'a' })
  assert.equal(next.conversations.find((item) => item.id === 'a')?.unreadCount, 0)
  assert.equal(next.conversations.find((item) => item.id === 'b')?.unreadCount, 1)
  assert.equal(next.unreadTotal, 1)
})

test('a failed send can be retried and keeps its idempotency key', () => {
  const optimistic: ChatMessage = {
    ...message('local-5', '2026-11-26T10:00:09.000Z'),
    localId: 'local-5',
    clientMessageId: 'client-5',
    outgoing: 'sending',
  }
  let state: DirectMessageState = { ...initialDirectMessageState, accountId: 'user-a' }
  state = directMessageReducer(state, { type: 'message/outgoing', conversationId: 'a', message: optimistic })
  state = directMessageReducer(state, { type: 'message/failed', conversationId: 'a', localId: 'local-5' })
  assert.equal(state.threads.a.items[0].outgoing, 'failed')
  assert.equal(state.threads.a.items[0].clientMessageId, 'client-5')
  state = directMessageReducer(state, { type: 'message/retrying', conversationId: 'a', localId: 'local-5' })
  assert.equal(state.threads.a.items[0].outgoing, 'sending')
  state = directMessageReducer(state, {
    type: 'message/acknowledged',
    conversationId: 'a',
    localId: 'local-5',
    message: message('server-5', '2026-11-26T10:00:10.000Z', { clientMessageId: 'client-5' }),
  })
  assert.deepEqual(state.threads.a.items.map((item) => item.id), ['server-5'])
})

test('realtime frames are parsed defensively', () => {
  const summary = parseRealtimeEvent(JSON.stringify({
    type: 'unread-summary',
    summary: { directMessages: 3, total: 9 },
    changed: ['message'],
    conversationIds: ['c1'],
    updatedAt: '2026-11-26T10:00:00.000Z',
    initial: true,
  }))
  assert.deepEqual(summary, { changed: ['message'], conversationIds: ['c1'], directMessages: 3, initial: true })

  assert.equal(parseRealtimeEvent('pong'), null)
  assert.equal(parseRealtimeEvent('not-json'), null)
  assert.equal(parseRealtimeEvent(JSON.stringify({ type: 'unread-summary' })), null)
  assert.deepEqual(
    parseRealtimeEvent(JSON.stringify({ type: 'notification-changed', changed: ['notification'] })),
    { changed: ['notification'], conversationIds: [], directMessages: -1, initial: false },
  )
  const hostile = parseRealtimeEvent(JSON.stringify({ type: 'unread-summary', summary: { directMessages: 'x' }, changed: 'message', conversationIds: [1, 'c2'] }))
  assert.equal(hostile, null)
})

test('reconnect backoff grows, is capped and stays jittered', () => {
  assert.equal(reconnectDelayMs(0, () => 0.5), REALTIME_RECONNECT_DELAYS_MS[0])
  assert.equal(reconnectDelayMs(99, () => 0.5), REALTIME_RECONNECT_DELAYS_MS[REALTIME_RECONNECT_DELAYS_MS.length - 1])
  assert.ok(reconnectDelayMs(1, () => 0) >= 250)
  assert.ok(reconnectDelayMs(3, () => 0) < REALTIME_RECONNECT_DELAYS_MS[3])
  assert.ok(reconnectDelayMs(3, () => 1) > REALTIME_RECONNECT_DELAYS_MS[3])
})

test('the socket URL is derived from the configured API base', () => {
  assert.equal(realtimeSocketUrl('https://ecfc.fans'), 'wss://ecfc.fans/ws')
  assert.equal(realtimeSocketUrl('http://127.0.0.1:3000'), 'ws://127.0.0.1:3000/ws')
  assert.equal(realtimeSocketUrl(null), null)
  assert.equal(realtimeSocketUrl('not a url'), null)
})

test('a foreground banner is suppressed only for the conversation on screen', () => {
  setActiveConversationId(null)
  assert.equal(shouldSuppressForegroundBanner({ type: 'MESSAGE', link: '/messages/c1' }), false)
  setActiveConversationId('c1')
  assert.equal(shouldSuppressForegroundBanner({ type: 'MESSAGE', link: '/messages/c1' }), true)
  assert.equal(shouldSuppressForegroundBanner({ type: 'MESSAGE', link: '/messages/c2' }), false)
  // Other notification types keep their banner even inside a chat.
  assert.equal(shouldSuppressForegroundBanner({ type: 'FRIEND_REQUEST', link: '/friend-requests' }), false)
  assert.equal(shouldSuppressForegroundBanner({ type: 'MESSAGE', link: 'https://evil.example/messages/c1' }), false)
  assert.equal(shouldSuppressForegroundBanner(undefined), false)
  assert.equal(conversationIdFromLink('/messages/c1'), 'c1')
  assert.equal(conversationIdFromLink('/messages/c1?x=1'), null)
  setActiveConversationId(null)
})

test('the app owns one private-message subscription instead of per-screen fetches', () => {
  const layout = source('app/_layout.tsx')
  const detail = source('app/messages/[conversationId].tsx')
  const panel = source('src/components/active/ActiveMessagesPanel.tsx')
  const provider = source('src/features/direct-messages/DirectMessageProvider.tsx')
  const client = source('src/features/direct-messages/realtime-client.ts')

  assert.match(layout, /<DirectMessageProvider key=\{`messages-\$\{sessionGeneration\}`\}>/)
  assert.match(provider, /new DirectMessageRealtimeClient\(/)
  assert.match(provider, /messagesAfter\(conversationId, cursor\)/)
  assert.match(provider, /AppState\.addEventListener\('change'/)
  assert.match(provider, /dispatch\(\{ type: 'reset', accountId: null \}\)/)
  assert.match(provider, /FALLBACK_POLL_INTERVAL_MS = 45_000/)
  assert.match(client, /Authorization: `Bearer \$\{token\}`/)
  assert.match(client, /socket\.send\('ping'\)/)

  // Screens read the shared store; they never own a subscription or an API call
  // for the conversation list / thread anymore.
  assert.match(detail, /threadFor\(conversationId\)/)
  assert.match(detail, /openConversation\(conversationId\)/)
  assert.match(detail, /sendMessage\(conversationId, content\)/)
  assert.match(detail, /retryMessage\(conversationId, message\.localId\)/)
  assert.doesNotMatch(detail, /directMessagesApi/)
  assert.doesNotMatch(detail, /new WebSocket/)

  assert.match(panel, /useDirectMessages\(\)/)
  assert.match(panel, /refreshConversations/)
  assert.doesNotMatch(panel, /directMessagesApi/)
})
