export type PostTopic = {
  id: string
  name: string
}

export type PostBoard = {
  name: string
  slug: string
}

export type PostAuthorProfile = {
  avatarUrl?: string | null
  displayName?: string | null
}

export type PostAuthor = {
  id: string
  uid?: number
  nickname: string
  displayName?: string | null
  avatarUrl?: string | null
  profile?: PostAuthorProfile | null
  Profile?: PostAuthorProfile | null
}

export type PostMedia = {
  id: string
  url: string
  type?: string
  videoUrl?: string | null
  thumbnail?: string | null
  width?: number | null
  height?: number | null
  sortOrder?: number
}

export type RichTextMark = {
  type: string
  attrs?: Record<string, unknown>
}

export type RichTextNode = {
  type: string
  text?: string
  attrs?: Record<string, unknown>
  marks?: RichTextMark[]
  content?: RichTextNode[]
}

export type RichTextContent = {
  type: 'doc'
  content: RichTextNode[]
}

export type PostSummary = {
  id: string
  title: string
  content: string
  contentPreview?: string
  createdAt: string
  likeCount: number
  replyCount: number
  viewCount: number
  favoriteCount?: number
  favoritedByMe?: boolean
  likedByMe?: boolean
  isPinned?: boolean
  profilePinnedAt?: string | null
  activityPinned?: boolean
  isFeatured?: boolean
  activity?: {
    id: string
    type: string
    title: string
    startsAt?: string | null
    endsAt?: string | null
    rewardPoints?: number | null
    rewardBadgeIds?: string[]
    rewardBadgeCount?: number
  } | null
  topics: PostTopic[]
  board: PostBoard
  author: PostAuthor
  stickerUrl?: string | null
}

export type PostReply = {
  voice?: import('@/src/api/voice-comments').VoiceMetadata | null
  id: string
  content: string
  createdAt: string
  updatedAt?: string
  parentId?: string | null
  isPinned?: boolean
  canDelete?: boolean
  likeCount: number
  liked?: boolean
  stickerUrl?: string | null
  topicActivitySubmission?: {
    id: string
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'
    rejectReason?: string | null
    alreadyCounted: boolean
  }
  author: PostAuthor
  replies?: PostReply[]
}

export type PostDetail = PostSummary & {
  browsePermit?: string
  richContent?: RichTextContent | null
  boardId?: string
  canManagePosts?: boolean
  canDelete?: boolean
  canProfilePin?: boolean
  canManageReplies?: boolean
  canEdit?: boolean
  media: PostMedia[]
  replies: PostReply[]
  moderationStatus?: string
  publishedAt?: string | null
  visibility?: string
  publicationStatus?: string
}

export type EditablePostResponse = {
  canEdit: boolean
  post: {
    id: string
    title: string
    content: string
    richContent: RichTextContent | null
    boardId: string
    moderationStatus: string
    status: string
    media: (PostMedia & { broken?: boolean })[]
  }
}

export type PostListResponse = {
  posts: PostSummary[]
  page: number
  hasMore: boolean
}

export type PostDetailResponse = {
  post: PostDetail
}

export type PostReplyPageResponse = {
  replies: PostReply[]
  pinned: PostReply | null
  focus?: { status: 'found'; id: string; rootId: string } | { status: 'unavailable' }
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasMore: boolean
  sort: 'floor' | 'latest' | 'hot'
  direction: 'asc' | 'desc'
  topicActivity: null | {
    id: string
    title: string
    startsAt: string | null
    endsAt: string | null
    participationRule: string | null
    rewardGrantMode: 'IMMEDIATE' | 'SCHEDULED'
    rewardGrantAt: string | null
    rewardPoints: number | null
    rewardBadgeIds: unknown
    canReview: boolean
  }
}
