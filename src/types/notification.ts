export type NotificationQuickRelation = 'NONE'|'FOLLOWING'|'FOLLOW_BACK'|'MUTUAL'
export type AppNotification = {
  id: string
  source: 'personal' | 'system'
  type: string
  typeLabel: string
  category: string
  title: string
  content: string | null
  imageUrl: string | null
  key?: string | null
  link: string | null
  targetUrl: string | null
  actorName: string | null
  actorRole?: string | null
  actorUid: number | null
  actorAvatarUrl: string | null
  actorProfile?: { id: string; uid: number; quickRelation?: NotificationQuickRelation | null } | null
  actorUnavailable?: boolean
  isRead: boolean
  readAt: string | null
  createdAt: string
  replyPreview?: string | null
  replySourceKind?: 'post' | 'daily-message' | 'profile-wall' | 'feedback' | null
  replyTarget?: { kind: string; resourceId: string; parentId: string } | null
  replyDisabledReason?: string | null
}

export type NotificationsResponse = {
  nativeScope?: string
  notifications: AppNotification[]
  items: AppNotification[]
  unreadCount: number
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasMore: boolean
}
