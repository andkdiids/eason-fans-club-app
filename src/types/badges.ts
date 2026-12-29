export type BadgeVisibility = 'PUBLIC' | 'HIDDEN' | 'SECRET'
export type BadgeRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'LIMITED'
export type BadgeGrantType = 'AUTO' | 'MANUAL' | 'EVENT'
export type BadgeAvailabilityStatus = 'PERMANENT' | 'UPCOMING' | 'AVAILABLE' | 'ENDED'
export type BadgeValidityType = 'PERMANENT' | 'DAYS'
export type BadgeOwnershipStatus = 'ACTIVE' | 'GRAYED'

export type BadgeSeries = {
  id: string
  code: string
  name: string
  description?: string | null
  sortOrder: number
  isEnabled?: boolean
}

export type BadgeProgress = {
  current: number
  target: number
  percentage: number
  operator: 'GTE' | 'LTE' | 'EQ'
  unitLabel?: string
  progressUnsupported?: boolean
}

export type BadgeOwnershipStats = {
  ownerCount: number
  totalUsers: number
  rate: number
  display: string
}

export type EquippedBadge = {
  id: string
  position?: number
  code?: string
  name: string
  imageUrl: string | null
  effectType: 'NONE' | 'SHINE' | 'GLOW' | 'SPARKLE'
  nicknameEffect: 'NONE' | 'COLOR' | 'GOLD' | 'GRADIENT' | 'GLOW'
  nicknameColor: string | null
  nicknameGradientStart: string | null
  nicknameGradientEnd: string | null
  rarity?: BadgeRarity
  obtainedAt?: string | null
  expiresAt?: string | null
  validityType?: BadgeValidityType
  validityDays?: number | null
  description?: string | null
  acquisitionDescription?: string | null
  isWearable?: boolean
  isEnabled?: boolean
  series?: BadgeSeries | null
  tierGroupCode?: string | null
  tierLevel?: number | null
  isHighestTier?: boolean
}

export type Badge = Omit<EquippedBadge, 'rarity' | 'obtainedAt'> & {
  rarity: BadgeRarity
  description: string | null
  acquisitionDescription: string | null
  visibility: BadgeVisibility
  grantType: BadgeGrantType
  isWearable: boolean
  isEnabled: boolean
  sortOrder: number
  status: 'OBTAINED' | 'NOT_OBTAINED' | 'HIDDEN'
  obtainedAt: string | null
  expiresAt?: string | null
  validityType?: BadgeValidityType
  validityDays?: number | null
  remainingDays?: number | null
  isEquipped: boolean
  ownershipStatus?: BadgeOwnershipStatus
  isGrayed?: boolean
  series?: BadgeSeries | null
  tierGroupCode?: string | null
  tierLevel?: number | null
  isHighestTier?: boolean
  availabilityStatus?: BadgeAvailabilityStatus
  availableFrom?: string | null
  availableUntil?: string | null
  progress?: BadgeProgress | null
  ownershipStats?: BadgeOwnershipStats | null
}

export type BadgeSeriesCompletionState = 'COMPLETE' | 'INCOMPLETE' | 'INCOMPLETE_UNDISCLOSED' | 'VISITOR_VISIBLE_ONLY' | 'NO_TARGETS'

export type BadgeSeriesCompletion = {
  series: BadgeSeries
  collected: number
  total: number
  percentage: number
  completed: boolean
  displayPercentage?: number | null
  completionState?: BadgeSeriesCompletionState
  reward: Badge | null
}

export type BadgeHistory = {
  recordId: string
  badge: Pick<Badge, 'id' | 'code' | 'name' | 'imageUrl' | 'effectType' | 'rarity' | 'description' | 'acquisitionDescription' | 'visibility' | 'series' | 'validityType' | 'validityDays'>
  awardedAt: string
  obtainedAt: string
  expiresAt: string | null
  expiredAt: string | null
  revokedAt: string | null
  revokeReason?: string | null
  status: 'ACTIVE' | 'GRAYED' | 'EXPIRED' | 'REVOKED'
  sourceType: string | null
  grantReason?: string | null
}

export type BadgeCollection = {
  target: { id: string; uid: number }
  isSelf: boolean
  equippedBadges: EquippedBadge[]
  equippedBadgeId: string | null
  obtainedCount: number
  visibleTotal: number
  publicObtainedCount?: number
  publicTotal?: number
  hiddenObtainedCount?: number
  hiddenTotal?: number
  completionPercentage?: number
  items: Badge[]
  showcase?: { slot: number; badge: Badge }[]
  recent?: Badge[]
  history?: BadgeHistory[]
  seriesCompletions?: BadgeSeriesCompletion[]
}

export type BadgeDetailResponse = { badge: Badge }

export type BadgeSeriesResponse = BadgeSeriesCompletion & {
  items: Badge[]
}

export type BadgeEquipmentMutationResponse = {
  equippedBadges: EquippedBadge[]
  equippedBadgeIds: string[]
  equippedBadgeId: string | null
  equippedBadge?: EquippedBadge | null
  badge: EquippedBadge | null
}
