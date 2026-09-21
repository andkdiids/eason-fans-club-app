import { apiClient } from '@/src/api/client'
import { normalizeCheckinDetail, normalizeCheckinHistory, normalizeCheckinMutation, normalizeCheckinStatus } from '@/src/lib/phase5-contracts'
import type { CheckinDetail, CheckinHistory } from '@/src/types/phase5'

function query(values: Record<string, string | number | undefined>) {
  const entries = Object.entries(values).filter(([, value]) => value !== undefined && value !== '')
  return entries.length ? `?${entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&')}` : ''
}

export const checkinApi = {
  status: () => apiClient.get<unknown>('/api/checkin', { authenticated: true }).then(normalizeCheckinStatus),
  create: () => apiClient.post<unknown>('/api/checkin', undefined, { authenticated: true }).then(normalizeCheckinMutation),
  history: (year?: number, month?: number): Promise<CheckinHistory> => apiClient.get<unknown>(`/api/checkin/history${query({ year, month })}`, { authenticated: true }).then(normalizeCheckinHistory),
  detail: (dateKey: string): Promise<CheckinDetail> => apiClient.get<unknown>(`/api/checkin/history/${encodeURIComponent(dateKey)}`, { authenticated: true }).then(normalizeCheckinDetail),
}
