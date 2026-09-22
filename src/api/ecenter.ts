import { ApiError, apiClient } from '@/src/api/client'
import type { MobileEcenterFeature } from '@/src/lib/phase6a'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function unwrap(payload: unknown): unknown {
  if (!isRecord(payload)) return payload
  if (payload.ok === false) throw new ApiError(422, String(payload.code || 'ECENTER_ERROR'), String(payload.error || payload.message || 'E院中心暂时无法读取'))
  return Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload
}

function normalizeFeature(value: unknown): MobileEcenterFeature | null {
  if (!isRecord(value) || typeof value.featureKey !== 'string' || typeof value.label !== 'string') return null
  return {
    featureKey: value.featureKey,
    label: value.label,
    href: typeof value.href === 'string' ? value.href : '',
    icon: typeof value.icon === 'string' ? value.icon : undefined,
    isEnabled: value.isEnabled !== false,
    showInCenter: value.showInCenter !== false,
    hidden: value.hidden === true,
    requiresAdmin: value.requiresAdmin === true,
    showsUnread: value.showsUnread === true,
  }
}

export const ecenterApi = {
  list: async (): Promise<MobileEcenterFeature[]> => {
    const payload = unwrap(await apiClient.get<unknown>('/api/users/me/e-center-preferences', { authenticated: true }))
    const root = isRecord(payload) ? payload : {}
    const rows = Array.isArray(root.features) ? root.features : Array.isArray(payload) ? payload : []
    return rows.flatMap((row) => {
      const feature = normalizeFeature(row)
      return feature ? [feature] : []
    })
  },
}
