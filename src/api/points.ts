import { apiClient } from '@/src/api/client'
import { normalizePointsHistory, normalizePointsToday } from '@/src/lib/phase5-contracts'
import type { PointsHistory, PointsHistoryRange, PointsToday } from '@/src/types/phase5'

function query(values: Record<string, string | number | undefined>) {
  const entries = Object.entries(values).filter(([, value]) => value !== undefined && value !== '')
  return entries.length ? `?${entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&')}` : ''
}

export const pointsApi = {
  today: (): Promise<PointsToday> => apiClient.get<unknown>('/api/points/today', { authenticated: true }).then(normalizePointsToday),
  history: (range: PointsHistoryRange = 'all', page = 1, pageSize = 20, date?: string): Promise<PointsHistory> => apiClient.get<unknown>(`/api/points/history${query({ range, page, pageSize, date })}`, { authenticated: true }).then(normalizePointsHistory),
}
