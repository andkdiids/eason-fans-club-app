import { ApiError, apiClient } from '@/src/api/client'

export type ActivityRedemptionEntitlement = Readonly<{
  type: 'ACTIVITY_REGISTRATION' | 'MATERIAL' | 'LOTTERY_PRIZE'
  id: string
  title: string
  subtitle: string | null
  quantity: number
  status: 'PENDING' | 'REDEEMED' | 'UNAVAILABLE'
  redeemable: boolean
  selectable: boolean
  defaultSelected: boolean
}>

export type ActivityRedemptionLookup = Readonly<{
  token: string
  activity: Readonly<{ id: string; title: string }>
  registration: Readonly<{ id: string; status: 'ACTIVE' | 'CANCELLED'; checkedInAt: string | null; verifiedAt: string | null }>
  user: Readonly<{ uid: number; nickname: string }>
  entitlements: readonly ActivityRedemptionEntitlement[]
}>

export type ActivityRedemptionSelection = Readonly<{ type: ActivityRedemptionEntitlement['type']; id: string }>

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function parseLookup(payload: unknown): ActivityRedemptionLookup {
  const root = record(payload)
  const activity = record(root?.activity)
  const registration = record(root?.registration)
  const user = record(root?.user)
  if (root?.ok !== true || root.scanOnly !== true || typeof root.token !== 'string'
    || typeof activity?.id !== 'string' || typeof activity.title !== 'string'
    || typeof registration?.id !== 'string' || (registration.status !== 'ACTIVE' && registration.status !== 'CANCELLED')
    || typeof user?.uid !== 'number' || typeof user.nickname !== 'string' || !Array.isArray(root.entitlements)) {
    throw new ApiError(502, 'API_CONTRACT_ERROR', '核销信息暂时无法读取')
  }
  const entitlements = root.entitlements.flatMap((value) => {
    const item = record(value)
    if (!item || typeof item.id !== 'string' || typeof item.title !== 'string'
      || !['ACTIVITY_REGISTRATION', 'MATERIAL', 'LOTTERY_PRIZE'].includes(String(item.type))) return []
    const status: ActivityRedemptionEntitlement['status'] = item.status === 'REDEEMED' || item.status === 'UNAVAILABLE'
      ? item.status
      : 'PENDING'
    return [{
      type: item.type as ActivityRedemptionEntitlement['type'],
      id: item.id,
      title: item.title,
      subtitle: typeof item.subtitle === 'string' ? item.subtitle : null,
      quantity: typeof item.quantity === 'number' ? item.quantity : 1,
      status,
      redeemable: item.redeemable === true,
      selectable: item.selectable === true,
      defaultSelected: item.defaultSelected === true,
    }]
  })
  return {
    token: root.token,
    activity: { id: activity.id, title: activity.title },
    registration: {
      id: registration.id,
      status: registration.status,
      checkedInAt: typeof registration.checkedInAt === 'string' ? registration.checkedInAt : null,
      verifiedAt: typeof registration.verifiedAt === 'string' ? registration.verifiedAt : null,
    },
    user: { uid: user.uid, nickname: user.nickname },
    entitlements,
  }
}

export const activityAdminApi = {
  lookup: (scannedValue: string) => apiClient.post<ActivityRedemptionLookup>(
    '/api/admin/activities/checkin',
    { token: scannedValue },
    { authenticated: true },
    parseLookup,
  ),
  confirm: (activityId: string, token: string, entitlements: readonly ActivityRedemptionSelection[]) => apiClient.post<Record<string, unknown>>(
    `/api/admin/activities/${encodeURIComponent(activityId)}/redemption-confirm`,
    { token, entitlements },
    { authenticated: true },
  ),
}
