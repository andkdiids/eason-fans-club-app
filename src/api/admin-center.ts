import { ApiError, apiClient } from '@/src/api/client'

export const nativeAdminScope = { activities: false, topics: false } as const

export type AdminMobileModuleId =
  | 'clinic'
  | 'clinic-rankings'
  | 'daily-admin'
  | 'replies'
  | 'posts'
  | 'content-safety'
  | 'users'
  | 'dashboard'
  | 'content'
  | 'materials'
  | 'entertainment'
  | 'activities'
  | 'badges'
  | 'admins'
  | 'easmusic-dog'
  | 'updates-feedback'

export type AdminMobileModule = Readonly<{
  id: AdminMobileModuleId
  label: string
  available: boolean
  scopes: string[]
}>

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export const adminCenterApi = {
  capabilities: async (): Promise<AdminMobileModule[]> => {
    const payload = await apiClient.get<unknown>('/api/admin/mobile-capabilities', { authenticated: true })
    if (!isRecord(payload) || !Array.isArray(payload.modules)) throw new ApiError(502, 'API_CONTRACT_ERROR', '后台模块信息暂时不可用')
    return payload.modules.flatMap((value) => {
      if (!isRecord(value) || typeof value.id !== 'string' || typeof value.label !== 'string' || typeof value.available !== 'boolean') return []
      const scopes = Array.isArray(value.scopes) ? value.scopes.filter((scope): scope is string => typeof scope === 'string') : []
      return [{ id: value.id as AdminMobileModuleId, label: value.label, available: value.available, scopes }]
    })
  },
}

/** Returns null for an empty query so directory screens cannot accidentally list every record. */
export function adminDirectorySearchPath(kind: 'users' | 'admins', query: string, page = 1, newestFirst = false) {
  const normalized = query.trim()
  if (!normalized) return null
  const params = new URLSearchParams({ q: normalized, page: String(Math.max(1, Math.floor(page))) })
  if (kind === 'users') { params.set('limit', '20'); params.set('client', 'mobile') }
  else params.set('pageSize', '20')
  if (kind === 'users' && newestFirst) params.set('sort', 'uid_desc')
  return `/api/admin/${kind}?${params.toString()}`
}
