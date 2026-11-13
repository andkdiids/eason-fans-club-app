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
  requires: readonly ActivityRedemptionEntitlement['type'][]
  blockedReason: string | null
  redemptionState: string | null
  prizeType: string | null
  rewardType: string | null
  lotteryTitle: string | null
  wonAt: string | null
  fulfillmentStatus: string | null
}>

export type ActivityRedemptionLookup = Readonly<{
  token: string
  activity: Readonly<{ id: string; title: string; coverUrl: string | null; startsAt: string | null; endsAt: string | null; locationName: string | null; locationAddress: string | null }>
  registration: Readonly<{ id: string; status: 'ACTIVE' | 'CANCELLED'; checkedInAt: string | null; verifiedAt: string | null }>
  user: Readonly<{ uid: number; nickname: string; avatarUrl: string | null }>
  entitlements: readonly ActivityRedemptionEntitlement[]
}>

export type ActivityRedemptionSelection = Readonly<{ type: ActivityRedemptionEntitlement['type']; id: string }>

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

export function parseActivityRedemptionLookup(payload: unknown): ActivityRedemptionLookup {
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
    if (typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new ApiError(502, 'API_CONTRACT_ERROR', '核销项目数量暂时无法读取')
    }
    const status: ActivityRedemptionEntitlement['status'] = item.status === 'REDEEMED' || item.status === 'UNAVAILABLE'
      ? item.status
      : 'PENDING'
    return [{
      type: item.type as ActivityRedemptionEntitlement['type'],
      id: item.id,
      title: item.title,
      subtitle: typeof item.subtitle === 'string' ? item.subtitle : null,
      quantity: item.quantity,
      status,
      redeemable: item.redeemable === true,
      selectable: item.selectable === true,
      defaultSelected: item.defaultSelected === true,
      requires: Array.isArray(item.requires) ? item.requires.filter((type): type is ActivityRedemptionEntitlement['type'] => ['ACTIVITY_REGISTRATION', 'MATERIAL', 'LOTTERY_PRIZE'].includes(String(type))) : [],
      blockedReason: typeof item.blockedReason === 'string' ? item.blockedReason : null,
      redemptionState: typeof item.redemptionState === 'string' ? item.redemptionState : null,
      prizeType: typeof item.prizeType === 'string' ? item.prizeType : null,
      rewardType: typeof item.rewardType === 'string' ? item.rewardType : null,
      lotteryTitle: typeof item.lotteryTitle === 'string' ? item.lotteryTitle : null,
      wonAt: typeof item.wonAt === 'string' ? item.wonAt : null,
      fulfillmentStatus: typeof item.fulfillmentStatus === 'string' ? item.fulfillmentStatus : null,
    }]
  })
  return {
    token: root.token,
    activity: {
      id: activity.id, title: activity.title,
      coverUrl: typeof activity.coverUrl === 'string' ? activity.coverUrl : null,
      startsAt: typeof activity.startsAt === 'string' ? activity.startsAt : null,
      endsAt: typeof activity.endsAt === 'string' ? activity.endsAt : null,
      locationName: typeof activity.locationName === 'string' ? activity.locationName : null,
      locationAddress: typeof activity.locationAddress === 'string' ? activity.locationAddress : null,
    },
    registration: {
      id: registration.id,
      status: registration.status,
      checkedInAt: typeof registration.checkedInAt === 'string' ? registration.checkedInAt : null,
      verifiedAt: typeof registration.verifiedAt === 'string' ? registration.verifiedAt : null,
    },
    user: { uid: user.uid, nickname: user.nickname, avatarUrl: typeof user.avatarUrl === 'string' ? user.avatarUrl : null },
    entitlements,
  }
}

export const activityAdminApi = {
  lookup: (scannedValue: string) => apiClient.post<ActivityRedemptionLookup>(
    '/api/admin/activities/checkin',
    { token: scannedValue },
    { authenticated: true },
    parseActivityRedemptionLookup,
  ),
  confirm: (activityId: string, token: string, entitlements: readonly ActivityRedemptionSelection[]) => apiClient.post<Record<string, unknown>>(
    `/api/admin/activities/${encodeURIComponent(activityId)}/redemption-confirm`,
    { token, entitlements },
    { authenticated: true },
  ),
}
