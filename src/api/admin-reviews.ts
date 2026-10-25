import { ApiError, apiClient } from '@/src/api/client'
import { normalizeAdminReviewPage, type AdminReviewItem, type AdminReviewPage, type ReviewDecision, type ReviewStatus } from '@/src/lib/admin-review'

export const adminReviewsApi = {
  list: (status: ReviewStatus, page = 1, targetId?: string): Promise<AdminReviewPage> => {
    const query = new URLSearchParams({ type: 'post', status, page: String(Math.max(1, page)) })
    if (targetId) query.set('targetId', targetId)
    return apiClient.get<unknown>(`/api/admin/review?${query.toString()}`, { authenticated: true }).then(normalizeAdminReviewPage)
  },
  detail: async (sourceId: string): Promise<AdminReviewItem> => {
    const page = await adminReviewsApi.list('PENDING', 1, sourceId)
    if (!page.targetItem || page.targetItem.id !== sourceId) throw new ApiError(404, 'REVIEW_NOT_FOUND', '审核内容不存在或已删除')
    return page.targetItem
  },
  decide: async (sourceId: string, decision: ReviewDecision, rejectReason = ''): Promise<void> => {
    const payload = await apiClient.patch<unknown>('/api/admin/review', {
      sourceType: 'POST', sourceId, decision,
      ...(decision === 'REJECT' ? { rejectReason: rejectReason.trim() } : {}),
    }, { authenticated: true })
    if (payload && typeof payload === 'object' && 'ok' in payload && payload.ok === false) {
      throw new ApiError(422, 'REVIEW_FAILED', '审核操作失败，请刷新后重试')
    }
  },
}
