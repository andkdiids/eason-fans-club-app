import { apiClient } from '@/src/api/client'
import type { EditablePostResponse, PostDetailResponse, PostListResponse, RichTextContent } from '@/src/types/post'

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
  editable: (postId: string) => apiClient.get<EditablePostResponse>(`/api/posts/${encodeURIComponent(postId)}/edit`, { authenticated: true }),
  update: (postId: string, body: { title: string; content: string; richContent: RichTextContent; boardId: string; keepMediaIds: string[]; addImageUrls: string[] }) => apiClient.patch<{ post: { id: string; title: string; content: string; richContent: RichTextContent | null; updatedAt: string; moderationStatus: string } }>(`/api/posts/${encodeURIComponent(postId)}`, body, { authenticated: true }),
  delete: (postId: string) => apiClient.delete<{ ok: boolean }>(`/api/posts/${encodeURIComponent(postId)}`, { authenticated: true }),
  setProfilePin: (postId: string, pinned: boolean) => apiClient.request<{ ok: boolean; postId: string; isProfilePinned: boolean; profilePinnedAt: string | null; message: string }>(
    `/api/posts/${encodeURIComponent(postId)}/profile-pin`, { method: pinned ? 'POST' : 'DELETE', authenticated: true },
  ),
  setManagementState: (postId: string, body: { isPinned?: boolean; isFeatured?: boolean }) => apiClient.patch<{ post: { id: string; isPinned: boolean; isFeatured: boolean } }>(`/api/posts/${encodeURIComponent(postId)}`, body, { authenticated: true }),
  setFavorite: (postId: string, isFavorited: boolean) => apiClient.post<{ isFavorited: boolean; favoriteCount: number }>(
    `/api/posts/${encodeURIComponent(postId)}/favorite`, { isFavorited }, { authenticated: true },
  ),
}
