import type { PostSummary } from '@/src/types/post'

export type TopicSummary = {
  id: string
  name: string
  normalizedName?: string
  description?: string | null
  coverImage?: string | null
  isOfficial?: boolean
  postCount?: number
  participantCount?: number
}

export type TopicListResponse = { topics: TopicSummary[] }

export type TopicPostsResponse = {
  topic: TopicSummary
  posts: (PostSummary | Record<string, unknown>)[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  sort: 'latest' | 'hot'
}
