import { apiClient } from '@/src/api/client'
import { buildCheckinMessagePath, normalizeCheckinMessagePage, type CheckinMessageQuery } from '@/src/lib/native-daily-read'
import { normalizeCheckinDetail, normalizeCheckinHistory, normalizeCheckinMutation, normalizeCheckinStatus } from '@/src/lib/phase5-contracts'
import type { CheckinDetail, CheckinHistory } from '@/src/types/phase5'

export type CheckinMoodInput = {
  moodKey: string | null
  moodType: 'PRESET' | 'CUSTOM' | null
  moodEmoji?: string | null
  moodText?: string | null
  message?: string | null
}

function query(values: Record<string, string | number | undefined>) {
  const entries = Object.entries(values).filter(([, value]) => value !== undefined && value !== '')
  return entries.length ? `?${entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&')}` : ''
}

export const checkinApi = {
  messages: (query: CheckinMessageQuery) => apiClient.get<unknown>(buildCheckinMessagePath(query), { authenticated: true }).then(payload => normalizeCheckinMessagePage(payload, query)),
  status: () => apiClient.get<unknown>('/api/checkin', { authenticated: true }).then(normalizeCheckinStatus),
  create: (input: CheckinMoodInput) => apiClient.post<unknown>('/api/checkin', {
    mood: input.moodKey,
    moodKey: input.moodKey,
    moodType: input.moodType,
    moodEmoji: input.moodEmoji ?? null,
    moodText: input.moodText ?? null,
    message: input.message ?? '',
  }, { authenticated: true }).then(normalizeCheckinMutation),
  history: (year?: number, month?: number): Promise<CheckinHistory> => apiClient.get<unknown>(`/api/checkin/history${query({ year, month })}`, { authenticated: true }).then(normalizeCheckinHistory),
  detail: (dateKey: string): Promise<CheckinDetail> => apiClient.get<unknown>(`/api/checkin/history/${encodeURIComponent(dateKey)}`, { authenticated: true }).then(normalizeCheckinDetail),
}
