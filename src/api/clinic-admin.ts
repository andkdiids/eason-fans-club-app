import { ApiError, apiClient } from '@/src/api/client'

export type ClinicTab = 'records' | 'consultations' | 'reports'
export type ClinicContentStatus = 'ACTIVE' | 'HIDDEN' | 'DELETED' | 'REMOVED'
export type ClinicReportStatus = 'PENDING' | 'RESOLVED' | 'REJECTED'
type Person = { uid: number; nickname: string | null }
type Content = {
  id: string; content: string; status: ClinicContentStatus; author?: Person
  identityMode?: string; publicDisplayName?: string; createdAt?: string
  categoryLabel?: string; needLabel?: string; recordId?: string
  aspirinCount?: number; consultationCount?: number; mouthpieceCount?: number; reportCount?: number
}
type Report = {
  id: string; reason: string; detail: string | null; status: ClinicReportStatus
  record: Content | null; consultation: Content | null; reporter: Person
  createdAt: string; handledBy: Person | null; handledAt: string | null
}
type ClinicPage = { tab: ClinicTab; page: number; totalPages: number; items: (Content | Report)[] }
export type ClinicItem = ClinicPage['items'][number]
export type ClinicChange =
  | { action: 'report'; reportId: string; status: ClinicReportStatus }
  | { action: 'remove-reported-consultation'; reportId: string }
  | { target: 'record' | 'consultation'; id: string; status: ClinicContentStatus }

const endpoint = '/api/admin/clinic'
const authenticated = { authenticated: true } as const

export function clinicAdminPagePath(tab: ClinicTab, page: number, query = '') {
  const params = new URLSearchParams({ tab, page: String(page) })
  if (query.trim()) params.set('q', query.trim())
  return endpoint + '?' + params
}

export const clinicAdminApi = {
  async list(tab: ClinicTab, page: number, query = '') {
    const result = await apiClient.get<{ ok: boolean; data?: ClinicPage }>(clinicAdminPagePath(tab, page, query), authenticated)
    if (!result.ok || result.data?.tab !== tab || !Array.isArray(result.data?.items) || !Number.isSafeInteger(result.data.totalPages)) {
      throw new ApiError(502, 'CLINIC_ADMIN_CONTRACT', '暂时无法读取门诊管理记录')
    }
    return result.data
  },
  async update(change: ClinicChange) {
    const result = await apiClient.patch<{ ok: boolean }>(endpoint, change, authenticated)
    if (!result.ok) throw new ApiError(502, 'CLINIC_ADMIN_CONTRACT', '门诊管理操作未获确认')
  },
}
