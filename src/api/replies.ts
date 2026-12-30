import { apiClient } from '@/src/api/client'
import type { PostReplyPageResponse } from '@/src/types/post'

export type LikeResponse = { isLiked: boolean; likeCount: number }
export type ReplySort = 'floor' | 'latest' | 'hot'
export type TopicReviewFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'

export type ReplyCreateResponse = {
  success: boolean
  reply: {
    id: string
    content: string
    createdAt: string
    parentId?: string | null
    likeCount: number
    author?: { id: string; nickname: string; avatarUrl?: string | null }
  }
  rewardPoints?: number
}

export const repliesApi = {
  list: (postId: string, options: { page?: number; pageSize?: number; sort?: ReplySort; direction?: 'asc' | 'desc'; topicStatus?: TopicReviewFilter; focus?: string } = {}) => {
    const params = new URLSearchParams({
      page: String(options.page ?? 1),
      pageSize: String(options.pageSize ?? 20),
      sort: options.sort ?? 'floor',
      direction: options.direction ?? 'asc',
    })
    if (options.topicStatus && options.topicStatus !== 'ALL') params.set('topicStatus', options.topicStatus)
    if (options.focus && /^[A-Za-z0-9_-]{1,191}$/.test(options.focus)) params.set('focus', options.focus)
    return apiClient.get<PostReplyPageResponse>(`/api/posts/${encodeURIComponent(postId)}/replies?${params.toString()}`, { authenticated: true })
  },
  create: (postId: string, content: string, parentId?: string | null, voiceResourceId?: string, stickerId?: string, imageUrls?: string[]) => apiClient.post<ReplyCreateResponse>(
    `/api/posts/${encodeURIComponent(postId)}/replies`,
    { content, ...(parentId ? { parentId } : {}), ...(voiceResourceId ? {voiceResourceId} : {}), ...(stickerId ? { stickerId } : {}), ...(imageUrls?.length ? { imageUrls } : {}) },
    { authenticated: true },
  ),
  like: (replyId: string) => apiClient.post<LikeResponse>(`/api/replies/${encodeURIComponent(replyId)}/like`, undefined, { authenticated: true }),
  unlike: (replyId: string) => apiClient.request<LikeResponse>(`/api/replies/${encodeURIComponent(replyId)}/like`, { method: 'DELETE', authenticated: true }),
  remove: (replyId: string) => apiClient.delete<{ ok: boolean; replyCount: number; message: string }>(`/api/replies/${encodeURIComponent(replyId)}`, { authenticated: true }),
  likePost: (postId: string) => apiClient.post<LikeResponse>(`/api/posts/${encodeURIComponent(postId)}/like`, undefined, { authenticated: true }),
  unlikePost: (postId: string) => apiClient.request<LikeResponse>(`/api/posts/${encodeURIComponent(postId)}/like`, { method: 'DELETE', authenticated: true }),
}
