import { ApiError, apiClient } from '@/src/api/client'
import { includeRequiredMobileEcenterFeatures, type MobileEcenterFeature } from '@/src/lib/phase6a'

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
    ...(value.featureKey === 'PASSWORD_PACKET' && typeof value.packetStatus === 'string' ? { packetStatus: value.packetStatus } : {}),
    href: typeof value.href === 'string' ? value.href : '',
    icon: typeof value.icon === 'string' ? value.icon : undefined,
    title: typeof value.title === 'string' ? value.title : undefined,
    sortOrder: typeof value.sortOrder === 'number' ? value.sortOrder : undefined,
    defaultSortOrder: typeof value.defaultSortOrder === 'number' ? value.defaultSortOrder : undefined,
    editable: value.editable === true,
    hideable: value.hideable === true,
    isEnabled: value.isEnabled !== false,
    showInCenter: value.showInCenter !== false,
    hidden: value.hidden === true,
    requiresAdmin: value.requiresAdmin === true,
    showsUnread: value.showsUnread === true,
  }
}

function normalizeFeatures(rows: unknown[]): MobileEcenterFeature[] {
  const features = rows.flatMap((row) => {
    const feature = normalizeFeature(row)
    return feature ? [feature] : []
  })
  return includeRequiredMobileEcenterFeatures(features)
}

export const ecenterApi = {
  list: async (): Promise<MobileEcenterFeature[]> => {
    const payload = unwrap(await apiClient.get<unknown>('/api/users/me/e-center-preferences', { authenticated: true }))
    const root = isRecord(payload) ? payload : {}
    const rows = Array.isArray(root.features) ? root.features : Array.isArray(payload) ? payload : []
    return normalizeFeatures(rows)
  },
  update: async (preferences: { itemKey: string; sortOrder: number; hidden: boolean }[]): Promise<MobileEcenterFeature[]> => {
    const payload = unwrap(await apiClient.patch<unknown>('/api/users/me/e-center-preferences', { preferences }, { authenticated: true }))
    const root = isRecord(payload) ? payload : {}
    const rows = Array.isArray(root.features) ? root.features : []
    return normalizeFeatures(rows)
  },
  reset: async (): Promise<MobileEcenterFeature[]> => {
    const payload = unwrap(await apiClient.patch<unknown>('/api/users/me/e-center-preferences', { reset: true }, { authenticated: true }))
    const root = isRecord(payload) ? payload : {}
    const rows = Array.isArray(root.features) ? root.features : []
    return normalizeFeatures(rows)
  },
}
