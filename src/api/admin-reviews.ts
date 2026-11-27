import { ApiError, apiClient } from '@/src/api/client'
import { normalizeAdminReviewPage, type AdminReviewItem, type AdminReviewPage, type ReviewDecision, type ReviewSourceType, type ReviewStatus } from '@/src/lib/admin-review'

export const adminReviewsApi = {
  list: (status: ReviewStatus | 'ALL', page = 1, type: ReviewSourceType | 'ALL' = 'ALL', targetId?: string, keyword = ''): Promise<AdminReviewPage> => {
    const query = new URLSearchParams({ type, status, page: String(Math.max(1, page)) })
    if (targetId) query.set('targetId', targetId)
    if (keyword.trim()) query.set('keyword', keyword.trim())
    return apiClient.get<unknown>(`/api/admin/review?${query.toString()}`, { authenticated: true }).then(normalizeAdminReviewPage)
  },
  detail: async (sourceId: string, sourceType: ReviewSourceType): Promise<AdminReviewItem> => {
    const page = await adminReviewsApi.list('ALL', 1, sourceType, sourceId)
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
}
