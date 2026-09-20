import { apiClient } from '@/src/api/client'
import type { NotificationsResponse } from '@/src/types/notification'

export const notificationsApi = {
  list: (page = 1, pageSize = 20) => apiClient.get<NotificationsResponse>(`/api/notifications?page=${page}&pageSize=${pageSize}`, { authenticated: true }),
  unreadCount: () => apiClient.get<{ count: number }>('/api/notifications/unread-count', { authenticated: true }),
  markRead: (id: string, source: 'personal' | 'system') => apiClient.post(`/api/notifications/${encodeURIComponent(id)}/read`, { source }, { authenticated: true }),
  markAllRead: () => apiClient.post('/api/notifications/read-all', undefined, { authenticated: true }),
}
