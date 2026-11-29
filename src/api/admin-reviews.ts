import { ApiError, apiClient } from '@/src/api/client'
import { normalizeAdminReviewPage, type AdminReviewItem, type AdminReviewPage, type PostManagementStatus, type ReviewDecision, type ReviewSourceType, type ReviewStatus } from '@/src/lib/admin-review'

type ManagedPost = {
  id: string; title: string; content: string; summary: string | null; moderationStatus: string; contentType: string
  createdAt: string; publishedAt: string | null; rejectionReason: string | null
  User: { uid: number; nickname: string | null; Profile: { displayName: string; avatarUrl: string | null } | null }
  richContent?: unknown
  Board: { name: string }; PostMedia: { id: string; url: string | null; videoUrl?: string | null; thumbnail?: string | null }[]
  PostModerationHistory: unknown[]; reports?: unknown[]
}

export const adminReviewsApi = {
  posts: async (status: PostManagementStatus, page: number, keyword = '', contentType = '', postId?: string): Promise<AdminReviewPage> => {
    const query = new URLSearchParams({ status, page: String(page), keyword, contentType })
    if (postId) query.set('postId', postId)
    const result = await apiClient.get<{ posts: ManagedPost[]; page: number; hasMore: boolean; total: number }>(
      '/api/admin/posts/review?' + query, { authenticated: true },
    )
    const items = result.posts.map(post => ({
      sourceId: post.id, sourceType: 'POST', status: post.moderationStatus, title: post.title, body: post.content,
      richContent: post.richContent, summary: post.summary || post.content, category: post.Board.name, createdAt: post.createdAt,
      publishedAt: post.publishedAt, contentType: post.contentType, rejectReason: post.rejectionReason,
      author: { name: post.User.Profile?.displayName || post.User.nickname, uid: post.User.uid, avatarUrl: post.User.Profile?.avatarUrl },
      media: post.PostMedia.map(media => ({ id: media.id, src: media.url || media.thumbnail, livePhoto: Boolean(media.videoUrl), videoUrl: media.videoUrl })),
      history: post.PostModerationHistory, reports: post.reports,
    }))
    return normalizeAdminReviewPage({ ...result, items, targetItem: postId ? items.find(item => item.sourceId === postId) : null, types: ['POST'] })
  },
  list: (status: ReviewStatus | 'ALL', page = 1, type: ReviewSourceType | 'ALL' = 'ALL', targetId?: string, keyword = '', salonCategory = ''): Promise<AdminReviewPage> => {
    const query = new URLSearchParams({ type, status, page: String(Math.max(1, page)) })
    query.set('excludeConcert', '1')
    if (targetId) query.set('targetId', targetId)
    if (keyword.trim()) query.set('keyword', keyword.trim())
    if (type === 'SALON' && salonCategory) query.set('salonCategory', salonCategory)
    return apiClient.get<unknown>(`/api/admin/review?${query.toString()}`, { authenticated: true }).then(normalizeAdminReviewPage)
  },
  detail: async (sourceId: string, sourceType: ReviewSourceType, managedPost = false): Promise<AdminReviewItem> => {
    const page = managedPost && sourceType === 'POST' ? await adminReviewsApi.posts('ALL', 1, '', '', sourceId) : await adminReviewsApi.list('ALL', 1, sourceType, sourceId)
    if (!page.targetItem || page.targetItem.id !== sourceId) throw new ApiError(404, 'REVIEW_NOT_FOUND', '审核内容不存在或已删除')
    return page.targetItem
  },
  decide: async (sourceId: string, sourceType: ReviewSourceType, decision: ReviewDecision, rejectReason = ''): Promise<void> => {
    const payload = await apiClient.patch<unknown>('/api/admin/review', {
      sourceType, sourceId, decision,
      ...(decision === 'REJECT' ? { rejectReason: rejectReason.trim() } : {}),
    }, { authenticated: true })
    if (payload && typeof payload === 'object' && 'ok' in payload && payload.ok === false) {
      throw new ApiError(422, 'REVIEW_FAILED', '审核操作失败，请刷新后重试')
    }
  },
  remove: async (sourceId: string, sourceType: ReviewSourceType): Promise<void> => {
    if (sourceType === 'POST') {
      const result = await apiClient.post<{ deletedIds: string[]; errors: { code: string; message: string }[] }>(
        '/api/admin/posts/bulk-delete', { postIds: [sourceId] }, { authenticated: true },
      )
      if (result.deletedIds?.includes(sourceId)) return
      const error = result.errors?.[0]
      const conflict = error?.code === 'POST_ALREADY_DELETED' || error?.code === 'POST_NOT_FOUND'
      throw new ApiError(conflict ? 409 : 500, error?.code || 'POST_DELETE_FAILED', error?.message || '删除失败，请刷新后重试')
    }
    const query = new URLSearchParams({ sourceType, sourceId })
    await apiClient.delete(`/api/admin/review?${query.toString()}`, { authenticated: true })
  },
  revokeApprovedPost: (postId: string, rejectionReason: string) => apiClient.patch(
    '/api/admin/posts/review', { postId, status: 'REJECTED', expectedStatus: 'APPROVED', rejectionReason }, { authenticated: true },
  ),
  editApprovedSalon: (postId: string, expectedApprovedVersion: string, title: string, content: string, category?: string) => apiClient.patch(
    '/api/admin/salon', { postId, action: 'update', expectedApprovedVersion, title, content, ...(category ? { category } : {}) }, { authenticated: true },
  ),
}
