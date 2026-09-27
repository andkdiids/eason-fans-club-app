import { apiClient } from '@/src/api/client'
import type { PostDetailResponse, PostListResponse } from '@/src/types/post'

export type PostListOptions = {
  page?: number
  take?: number
  board?: string
  accessToken?: string | null
}

export const postsApi = {
  list: (options: PostListOptions = {}) => {
    const params = new URLSearchParams({
      page: String(options.page ?? 1),
      take: String(options.take ?? 20),
    })
    if (options.board) params.set('board', options.board)
    return apiClient.get<PostListResponse>(`/api/posts?${params.toString()}`, { accessToken: options.accessToken, authenticated: true })
  },
  get: (postId: string, accessToken?: string | null) => apiClient.get<PostDetailResponse>(`/api/posts/${encodeURIComponent(postId)}`, { accessToken, authenticated: true }),
  setFavorite: (postId: string, isFavorited: boolean) => apiClient.post<{ isFavorited: boolean; favoriteCount: number }>(
    `/api/posts/${encodeURIComponent(postId)}/favorite`, { isFavorited }, { authenticated: true },
  ),
}
