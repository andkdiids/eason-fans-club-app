export type DirectConversation = Readonly<{
  id: string
  lastMessageAt: string | null
  otherUser: Readonly<{
    id: string
    uid: number
    name: string
    avatarUrl: string | null
  }>
  latestMessage: Readonly<{
    id: string
    preview: string
    createdAt: string
    senderId: string
    type: string
    recalled: boolean
  }> | null
  unreadCount: number
}>

export type DirectPostShare = Readonly<{ available: false }> | Readonly<{
  available: true
  postId: string
  title: string
  summary: string
  authorName: string
  boardName: string
  imageUrl: string | null
}>

export type DirectMessage = Readonly<{
  id: string
  type: string
  content: string
  senderId: string
  createdAt: string
  recalled: boolean
  /**
   * Echo of the client-generated idempotency key. The server returns it for
   * every message, which is how a realtime echo and the HTTP send response are
   * collapsed into a single bubble.
   */
  clientMessageId?: string | null
  postShare?: DirectPostShare
}>

export type DirectMessagePage = Readonly<{
  messages: readonly DirectMessage[]
  /** Opaque server cursor for the newest message in this page. */
  cursor: string | null
  beforeCursor: string | null
  hasOlder: boolean
  /** True when more messages exist after `cursor` (incremental catch-up). */
  hasMore?: boolean
  peerLastReadAt: string | null
}>
