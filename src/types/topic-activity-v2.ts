import type { TopicActivityUploadedAsset } from '@/src/api/activities'

export type TopicAction = { canSubmit: boolean; code: string | null }
export type TopicEntry = {
  id: string; platformKey: string; platformName: string; title: string; instructions: string
  materialRequirement: string; minImages: number; maxImages: number; points: number
  enabled: boolean; sortOrder: number; startsAt: string | null; endsAt: string | null; allowResubmit: boolean
}
export type TopicReviewState = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'
export type TopicGrant = {
  id: string; rewardEntryId: string | null; origin: 'PLATFORM' | 'FIXED' | 'BADGE'
  kind: 'POINTS' | 'BADGE'; status: string; points: number | null; badgeId: string | null
  grantedAt: string | null
}
export type TopicTask = {
  id: string; rewardEntryId: string | null; status: TopicReviewState; commentId: string | null
  submittedAt: string; reviewedAt: string | null; rejectReason: string | null
  rewardSnapshot?: { entry?: Partial<TopicEntry>; platformName?: string; title?: string; points?: number }
  assets?: TopicActivityUploadedAsset[]
}
export type TopicPoll = {
  enabled: boolean; id: string; version: number; title: string; description: string
  mode: 'SINGLE' | 'MULTI'; maxChoices: number; options: { id: string; label: string }[]
  startsAt: string | null; endsAt: string | null; allowChange: boolean
}
export type TopicTest = {
  enabled: boolean; id: string; version: number; title: string; description: string; allowRetake: boolean
  mode: 'KNOWLEDGE' | 'PERSONALITY'
  questions: { id: string; prompt: string; options: { id: string; label: string }[] }[]
}
export type TopicAttempt = {
  id: string; testId?: string; configVersion?: number; completedAt: string
  resultSnapshot: { title: string; description: string; imageUrl?: string | null; score?: number | null; maxScore?: number | null }
}
export type TopicProgram = {
  version: 2; enabled: boolean; discussionEnabled: boolean; showRules: boolean; showRewards: boolean; materials: string
  platformRewards: { enabled: boolean; allowStacking: boolean; maxPlatforms: number | null; maxEntries: number | null }
  fixedReward: { enabled: boolean; points: number; description: string; condition: string; requiresReview: boolean }
  medal: { enabled: boolean; badgeId: string | null; description: string; triggers: string[] }
  poll: TopicPoll; test: TopicTest
}
export type TopicV2View = {
  activity: { id: string; title: string; status: string; startsAt: string | null; endsAt: string | null; activityPostId: string | null; allowImageAttachments: boolean }
  program: TopicProgram | null; entries: TopicEntry[]
  myProgress: {
    submissions: TopicTask[]; grants: TopicGrant[]; testAttempts: Omit<TopicAttempt, 'resultSnapshot'>[]; pollVotes: unknown[]
    remainingPlatformCount: number | null; remainingPlatforms: string[]; completedPlatforms: string[]
    submittedCount: number; approvedCount: number; totalGrantedPoints: number; fixedGrantedPoints: number; platformGrantedPoints: number; medal: unknown
  } | null
  availability?: {
    activityStatus: string; entries: Record<string, TopicAction>; poll: TopicAction; test: TopicAction; fixedReward: TopicAction
  }
}
export type TopicPollView = {
  poll: TopicPoll; myChoices: string[]
  results: { participantCount: number; options: { id: string; label: string; count: number; percentage: number }[] } | null
}
export type TopicLotteryView = {
  enabled: boolean; state?: string; candidateCount?: number; myStatus?: string; myEligibility?: { count: number } | null
  config?: { title: string; description: string; drawAt: string | null; eligibilityDeadline: string | null; addressDeadline: string | null
    prizes: { id: string; name: string; description: string; imageUrl: string | null; quantity: number }[] } | null
  myWinner?: { id: string; prize: { name: string; imageUrl: string | null; description: string }; wonAt: string; addressDeadline: string; shippingStatus: string; addressSaved: boolean } | null
  winners?: { nickname: string; uid: number; avatarUrl: string | null; prizeName: string; wonAt: string }[]
  winnerPage?: { page: number; pageSize: number; total: number; totalPages: number }
  draw?: { id: string; state: string; frozenAt: string | null; drawnAt: string | null; candidateCount: number | null; winnerCount: number | null; errorCode: string | null } | null
}
export type TopicAddress = { recipient: string; phone: string; province: string; city: string; district: string; address: string; remark: string }
export type TopicAddressView = {
  winner: { id: string; prizeName: string; addressDeadline: string; shippingStatus: string }
  address: TopicAddress | null; shipment: { carrier: string | null; trackingNumber: string | null } | null
}
