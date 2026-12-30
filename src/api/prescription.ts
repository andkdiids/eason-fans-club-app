import { apiClient } from '@/src/api/client'
import { normalizePrescriptionDistribution } from '@/src/lib/native-daily-read'
import { normalizePrescriptionHistory, normalizePrescriptionMutation, normalizePrescriptionStatus } from '@/src/lib/phase5-contracts'
import type { PrescriptionHistory } from '@/src/types/phase5'

function query(values: Record<string, string | number | undefined>) {
  const entries = Object.entries(values).filter(([, value]) => value !== undefined && value !== '')
  return entries.length ? `?${entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&')}` : ''
}

export const prescriptionApi = {
  distribution: () => apiClient.get<unknown>('/api/entertainment/daily-draw/distribution', { authenticated: true }).then(normalizePrescriptionDistribution),
  status: () => apiClient.get<unknown>('/api/entertainment/daily-draw', { authenticated: true }).then(normalizePrescriptionStatus),
  draw: () => apiClient.post<unknown>('/api/entertainment/daily-draw', undefined, { authenticated: true }).then(normalizePrescriptionMutation),
  history: (page = 1, options: { limit?: number; q?: string; date?: string } = {}): Promise<PrescriptionHistory> => apiClient.get<unknown>(`/api/entertainment/daily-draw/history${query({ page, limit: options.limit, q: options.q, date: options.date })}`, { authenticated: true }).then(normalizePrescriptionHistory),
}
