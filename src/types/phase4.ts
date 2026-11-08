import type { ForumBoard } from '@/src/types/forum'
import type { PostSummary } from '@/src/types/post'

export type Phase4Board = ForumBoard & { isActive?: boolean; categoryId?: string | null; parentId?: string | null }

export type CloudDraft = {
  id: string
  version: number
  updatedAt: string
  boardId: string | null
  title: string
  content: string
  richContent?: unknown
  imageUrls: string[]
  pendingSticker?: unknown
  topicNames: string[]
  expiryType?: string | null
}

export type DraftResponse = { ok: boolean; draftCount: number; draft: CloudDraft | null }
export type DraftWriteResponse = { ok: boolean; draft: CloudDraft }

export type ScheduledPostItem = {
  id: string
  title: string
  content: string
  summary: string
  scheduledPublishAt: string
  publicationStatus: 'SCHEDULED'
  moderationStatus: string
  boardName: string | null
  coverUrl: string | null
  createdAt: string
}
export type ScheduledPostsResponse = { posts: ScheduledPostItem[]; page: number; pageSize: number; total: number; hasMore: boolean }

type PublicBadgeSummary = {
  id?: string
  name?: string
  iconUrl?: string | null
  imageUrl?: string | null
}

type PublicProfilePreview = {
  displayName?: string | null
  avatarUrl?: string | null
  backgroundUrl?: string | null
  bio?: string | null
}

export type GlobalSearchUser = {
  uid: number
  nickname: string
  avatarUrl?: string | null
  profile?: PublicProfilePreview | null
  equippedBadges?: PublicBadgeSummary[]
  equippedBadge?: PublicBadgeSummary | null
  posts?: { id: string; title: string; createdAt: string }[]
  _count?: { posts?: number }
}

export type SearchUser = {
  id: string
  uid: number
  nickname: string
  displayName?: string | null
  avatarUrl?: string | null
  bio?: string | null
  profile?: PublicProfilePreview | null
  equippedBadges?: PublicBadgeSummary[]
  equippedBadge?: PublicBadgeSummary | null
  relationshipStatus?: 'SELF' | 'BLOCKED' | 'FRIEND' | 'OUTGOING_PENDING' | 'INCOMING_PENDING' | 'NONE'
  requestId?: string | null
  level?: number
  levelName?: string
}

export type SearchResponse = {
  users: GlobalSearchUser[]
  topics: { id: string; name: string; description?: string | null; postCount?: number }[]
  posts: PostSummary[]
  boards?: unknown[]
  tags?: unknown[]
  albums?: unknown[]
  songs?: unknown[]
  hotKeywords?: string[]
  pagination?: { page: number; pageSize: number; total: number; totalPages: number; hasMore: boolean }
}

export type PublicModuleResponse = {
  items: Record<string, unknown>[]
  pagination?: { page: number; pageSize: number; total: number; totalPages: number; hasMore: boolean }
  groups?: { id: string; name: string; sortOrder?: number; itemCount?: number; previewPostIds?: string[] }[]
  visibility?: { visible: boolean }
}

export type MobileProfile = {
  id: string
  uid: number
  nickname: string
  avatarUrl: string | null
  backgroundUrl?: string | null
  bio?: string | null
  ipRegion?: string | null
  displayName?: string | null
  gender?: string | null
  customGender?: string | null
  location?: string | null
  level?: number | null
  experience?: number | null
  equippedBadges?: { id?: string; name?: string; iconUrl?: string | null; imageUrl?: string | null }[]
  relationshipStatus?: SearchUser['relationshipStatus']
  requestId?: string | null
}

export type Friend = SearchUser & {
  groupId?: string | null
  conversationId?: string | null
  unreadCount?: number
  lastMessageAt?: string | null
}

export type FriendListResponse = {
  friends: Friend[]
  groups: { id: string; name: string; count?: number; sortOrder?: number }[]
  ungroupedCount: number
  page: number
  total: number
  friendTotal: number
  hasMore: boolean
}

export type FriendRequest = {
  id: string
  senderId: string
  receiverId: string
  reason?: string | null
  message?: string | null
  status: string
  createdAt: string
  sender?: SearchUser
  receiver?: SearchUser
}

export type FriendRequestsResponse = { requests: FriendRequest[] }
