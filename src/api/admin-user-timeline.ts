import { apiClient } from '@/src/api/client'

export type AdminUserEvent = {
  id: string
  occurredAt: string
  action: string
  source: string
  summary: string
  operator: { type: string; uid: number | null; nickname: string | null } | null
  target: { type: string; id: string; title: string | null } | null
  detail: { status?: string | number | boolean; result?: string | number | boolean; changedFields?: string }
}

export function readAdminUserTimeline(userId: string, page: number, days: number) {
  const query = new URLSearchParams({ view: 'timeline', projection: 'mobile', userId, page: String(page), days: String(days) })
  return apiClient.get<{ events: AdminUserEvent[]; pagination: { page: number; hasMore: boolean } }>(
    '/api/admin/user-operations?' + query, { authenticated: true },
  )
}
