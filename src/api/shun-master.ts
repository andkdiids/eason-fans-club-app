import { apiClient } from '@/src/api/client'

export type Person = { uid: number; nickname: string; avatarUrl: string | null }
export type Round = { id: string; amount: number; recovered: number; result: 'SUCCESS' | 'FAILED' | null
  createdAt: string; goldenUntil: string; person: Person | null; canCapture: boolean }
export type Status = { enabled: boolean; balance: number; remaining: number; received: number; attempts: number; victimCap: number; goldenMinutes: number; serverNow: string }
export type Records = { records: Round[]; focused: Round | null; nextCursor: string | null; windowAt: string }
export type Capture = { mode: number; candidates: Person[]; serverNow: string; goldenUntil: string }
export type Side = 'in' | 'out'

export type ShunRange = 'all' | 'today' | 'yesterday' | 'week' | 'date'

const base = '/api/shun-master'
const authenticated = { authenticated: true } as const

export const shunMasterApi = {
  status: () => apiClient.get<Status>(base + '/status', authenticated),
  records: ({ side, range, dateKey, cursor, windowAt, record }: {
    side: 'in' | 'out'
    range: ShunRange
    dateKey?: string
    cursor?: string
    windowAt?: string
    record?: string
  }) => {
    const query = new URLSearchParams({ side, range })
    if (range === 'date' && dateKey) query.set('dateKey', dateKey)
    if (cursor && windowAt) {
      query.set('cursor', cursor)
      query.set('windowAt', windowAt)
    }
    if (record) query.set('record', record)
    return apiClient.get<Records>(base + '/records?' + query.toString(), authenticated)
  },
  attempt: (requestId: string) =>
    apiClient.post<Round>(base + '/attempt', { requestId }, authenticated),
  startCapture: (id: string) =>
    apiClient.post<Capture | { record: Round }>(base + '/capture/' + encodeURIComponent(id) + '/start', {}, authenticated),
  guess: (id: string, uid: number, mode: number) =>
    apiClient.post<{ record: Round }>(base + '/capture/' + encodeURIComponent(id) + '/guess', { uid, mode }, authenticated),
}
