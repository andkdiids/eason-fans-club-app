export type AngelGiftVisibleBadge = {
  id: string
  name: string
  imageUrl: string | null
  rarity: string
  isHidden: boolean
  motion?: boolean
  isReward?: boolean
  isOwned: boolean
  obtainedAt: string | null
}

export type AngelGiftDraw = {
  isHiddenBadge?:boolean
  animationRarity?: string
  playbackPrizeId?: string
  id: string
  campaignId: string
  campaignTitle: string
  drawCost: number
  prizeType: string
  prizeName: string
  badge: { motion?: boolean; serial?: string; id: string; name: string; imageUrl: string | null; rarity: string | null } | null
  rewardAmount: number | null
  resultType: string
  isNewBadge: boolean
  isDuplicate: boolean
  duplicateQuantity: number
  balanceBefore: number
  balanceAfter: number
  drawAt: string
}

export type AngelGiftHistoryItem = {
  id: string
  kind: 'DRAW' | 'RECYCLE'
  createdAt: string
  result?: string
  rewardAmount?: number | null
  balanceAfter?: number
}

export type AngelGiftHistoryPage = {
  items: AngelGiftHistoryItem[]
  page: number
  pageSize: number
  hasMore: boolean
}

export type AngelGiftDuplicateSummary = Readonly<{
  total: number
  required: number | null
  recyclableCount: number
  recyclableReward: number
  recyclableTypeCount: number
  byBadge: readonly Readonly<{ badgeId: string; badgeName: string; imageUrl: string | null; quantity: number }>[]
}>

export type AngelGiftRecycleAllResult = Readonly<{
  duplicateRequest: boolean
  campaignId: string
  recycledCount: number
  recycledTypeCount: number | null
  rewardAmount: number
  balance: number
  duplicateTotal: number
  page: AngelGiftPageData | null
}>

export type AngelGiftCampaign = {
  cdShelf?: import('../lib/angel-cd').Shelf
  id: string
  title: string
  subtitle: string | null
  description: string | null
  status: string
  startsAt: string | null
  endsAt: string | null
  drawCost: number
  dailyDrawLimit: number | null
  totalDrawLimit: number | null
  prizePoolValid: boolean
  collection: {
    visibleBadges: AngelGiftVisibleBadge[]
    visibleOwnedCount: number
    visibleTotalCount: number
    collectionComplete: boolean
    hiddenRevealedCount: number
    collectionRewardRevealed: boolean
  }
}

export type AngelGiftCampaignOption = {
  id: string
  title: string
  status: string
  drawCost: number
  remainingDraws: number | null
  availability: string
}

export type AngelGiftDrawCount = 1 | 5 | 10

export type AngelGiftPageData = {
  moduleName: string
  moduleSubtitle: string
  isAuthenticated: boolean
  user: { balance: number; todayCount: number; totalCount: number } | null
  campaign: AngelGiftCampaign | null
  campaignOptions: AngelGiftCampaignOption[]
  upcomingCampaign: {
    id: string
    title: string
    subtitle: string | null
    description: string | null
    startsAt: string | null
    endsAt: string | null
    visualUrl: string | null
  } | null
  history: AngelGiftHistoryItem[]
  historyHasMore: boolean
  duplicate: AngelGiftDuplicateSummary | null
}

export type AngelGiftDrawResponse = {
  duplicateRequest: boolean
  draws: AngelGiftDraw[]
  draw: AngelGiftDraw
  balance: number
  duplicateTotal: number
  duplicateRequired: number | null
  page: AngelGiftPageData | null
}
