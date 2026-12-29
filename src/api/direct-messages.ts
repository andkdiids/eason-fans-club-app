import { ApiError, apiClient } from '@/src/api/client'
import type { DirectConversation, DirectMessage, DirectMessagePage } from '@/src/types/directMessages'
import { parseDirectPostShare } from '@/src/features/direct-messages/post-share'

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function asRecord(value: unknown, field: string): JsonRecord {
  if (!isRecord(value)) throw new ApiError(502, 'INVALID_DIRECT_MESSAGE_RESPONSE', `私信${field}数据格式无效`)
  return value
}

function requiredString(record: JsonRecord, key: string): string {
  const value = record[key]
  if (typeof value !== 'string' || !value.trim()) throw new ApiError(502, 'INVALID_DIRECT_MESSAGE_RESPONSE', '私信数据缺少必要字段')
  return value
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

function parseConversation(value: unknown): DirectConversation {
  const record = asRecord(value, '会话')
  const other = asRecord(record.otherUser, '用户')
  const uid = typeof other.uid === 'number' && Number.isInteger(other.uid) ? other.uid : 0
  const profile = isRecord(other.profile) ? other.profile : isRecord(other.Profile) ? other.Profile : {}
  const name = typeof other.displayName === 'string' && other.displayName.trim()
    ? other.displayName
    : typeof other.nickname === 'string' && other.nickname.trim()
      ? other.nickname
      : `UID ${uid || '—'}`
  const latest = record.latestMessage === null || record.latestMessage === undefined ? null : asRecord(record.latestMessage, '最新消息')
  return {
    id: requiredString(record, 'id'),
    lastMessageAt: nullableString(record.lastMessageAt),
    otherUser: {
      id: requiredString(other, 'id'),
      uid,
      name,
      avatarUrl: nullableString(other.avatarUrl) || nullableString(profile.avatarUrl),
    },
    latestMessage: latest ? {
      id: requiredString(latest, 'id'),
      preview: typeof latest.preview === 'string' ? latest.preview : typeof latest.content === 'string' ? latest.content : '消息',
      createdAt: requiredString(latest, 'createdAt'),
      senderId: requiredString(latest, 'senderId'),
      type: typeof latest.type === 'string' ? latest.type : 'TEXT',
      recalled: latest.recalled === true,
    } : null,
    unreadCount: typeof record.unreadCount === 'number' && Number.isFinite(record.unreadCount) ? Math.max(0, record.unreadCount) : 0,
  }
}

function parseMessage(value: unknown): DirectMessage {
  const record = asRecord(value, '消息')
  return {
    id: requiredString(record, 'id'),
    type: typeof record.type === 'string' ? record.type : 'TEXT',
    content: record.recalled === true || record.type === 'POST_SHARE' ? '' : typeof record.content === 'string' ? record.content : '',
    senderId: requiredString(record, 'senderId'),
    createdAt: requiredString(record, 'createdAt'),
    recalled: record.recalled === true,
    clientMessageId: nullableString(record.clientMessageId),
    ...(record.type === 'POST_SHARE' && record.recalled !== true ? { postShare: parseDirectPostShare(record.postShare) } : {}),
  }
}

function parseConversationList(value: unknown): DirectConversation[] {
  const record = asRecord(value, '会话列表')
  if (!Array.isArray(record.conversations)) throw new ApiError(502, 'INVALID_DIRECT_MESSAGE_RESPONSE', '私信会话列表格式无效')
  return record.conversations.map(parseConversation)
}

function parseMessagePage(value: unknown): DirectMessagePage {
  const record = asRecord(value, '消息列表')
  if (!Array.isArray(record.messages)) throw new ApiError(502, 'INVALID_DIRECT_MESSAGE_RESPONSE', '私信消息列表格式无效')
  return {
    messages: record.messages.map(parseMessage),
    cursor: nullableString(record.cursor),
    beforeCursor: nullableString(record.beforeCursor),
    hasOlder: record.hasOlder === true,
    hasMore: record.hasMore === true,
    peerLastReadAt: nullableString(record.peerLastReadAt),
  }
}

export const directMessagesApi = {
  list: async (): Promise<DirectConversation[]> => parseConversationList(await apiClient.get<unknown>('/api/direct-conversations', { authenticated: true })),

  openForUid: async (targetUid: number): Promise<string> => {
    const payload = asRecord(await apiClient.post<unknown>('/api/direct-conversations', { targetUid }, { authenticated: true }), '会话')
    const conversation = asRecord(payload.conversation, '会话')
    return requiredString(conversation, 'id')
  },

  messages: async (conversationId: string, before?: string | null): Promise<DirectMessagePage> => {
    const params = new URLSearchParams()
    if (before) params.set('before', before)
    const suffix = params.toString()
    const path = `/api/direct-conversations/${encodeURIComponent(conversationId)}/messages${suffix ? `?${suffix}` : ''}`
    return parseMessagePage(await apiClient.get<unknown>(path, { authenticated: true }))
  },

  /**
   * Server-issued cursor catch-up. Never build `after` locally: the cursor is
   * the server's `(createdAt, id)` pair, so client clock skew cannot skip
   * messages.
   */
  messagesAfter: async (conversationId: string, after: string): Promise<DirectMessagePage> => {
    const params = new URLSearchParams({ after })
    const path = `/api/direct-conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`
    return parseMessagePage(await apiClient.get<unknown>(path, { authenticated: true }))
  },

  sendText: async (conversationId: string, content: string, clientMessageId: string): Promise<DirectMessage> => {
    const payload = asRecord(await apiClient.post<unknown>(`/api/direct-conversations/${encodeURIComponent(conversationId)}/messages`, { content, clientMessageId }, { authenticated: true }), '发送结果')
    return parseMessage(payload.message)
  },

  markRead: async (conversationId: string, messageId: string): Promise<void> => {
    await apiClient.post<unknown>(`/api/direct-conversations/${encodeURIComponent(conversationId)}/read`, { messageId }, { authenticated: true })
  },
}
