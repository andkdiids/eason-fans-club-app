import type { PostSummary, PostTopic } from '@/src/types/post'

export type ForumBoard = {
  id: string
  name: string
  slug: string
  description?: string | null
  postCount?: number
  isAnnouncement?: boolean
}

export type DiscoveryMode = 'recommend' | 'latest' | 'hot'

export type TrendingTopic = PostTopic & {
  participantCount?: number
  postCount?: number
  score?: number
}

export type ForumDiscoveryResponse = {
  posts: PostSummary[]
  boards: ForumBoard[]
  selectedBoard: ForumBoard | null
  nextCursor: string | null
  feedSeed: string | null
  hasMore: boolean
  mode: DiscoveryMode
  trendingTopics: TrendingTopic[]
  permissions?: { canCreatePost: boolean; canCreateAnnouncement: boolean }
}

export type ForumDiscoveryInput = {
  mode: DiscoveryMode
  board?: string
  limit?: number
  includeTopics?: boolean
  cursor?: string | null
  feedSeed?: string | null
  seenPostIds?: string[]
  seenAuthorIds?: string[]
  recentRecommendedPostIds?: string[]
}
