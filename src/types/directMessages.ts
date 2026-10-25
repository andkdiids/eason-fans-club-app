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

export type DirectMessage = Readonly<{
  id: string
  type: string
  content: string
  senderId: string
  createdAt: string
  recalled: boolean
}>

export type DirectMessagePage = Readonly<{
  messages: readonly DirectMessage[]
  beforeCursor: string | null
  hasOlder: boolean
  peerLastReadAt: string | null
}>
