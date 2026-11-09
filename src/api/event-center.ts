import { ApiError, apiClient } from '@/src/api/client'
import type { ApiClient } from '@/src/api/client'
import { activitiesApi, type TopicParticipation } from '@/src/api/activities'
import { isTopicActivityType } from '@/src/lib/event-center-rules'

export type EventRegistrationQuestion = {
  id: string
  title: string
  type: 'TEXT' | 'TEXTAREA' | 'SINGLE_SELECT' | 'MULTI_SELECT' | 'NUMBER' | 'PHONE' | 'SELECT'
  required: boolean
  placeholder: string | null
  options: { value: string; label: string }[]
}

export type EventCenterActivity = {
  id: string
  title: string
  subtitle?: string | null
  description: string
  type: string
  activityPostId?: string | null
  status: string
  displayStatus: string
  verificationMode?: 'NONE' | 'MANUAL' | 'QR'
  coverUrl?: string | null
  bannerUrl?: string | null
  locationName?: string | null
  locationAddress?: string | null
  onlineUrl?: string | null
  registrationFee: number
  feeDescription?: string | null
  signupLimit?: number | null
  signupCount: number
  startsAt?: string | null
  endsAt?: string | null
  registrationStartAt?: string | null
  registrationEndAt?: string | null
  organizer?: string | null
  contactInfo?: string | null
  pointsReward?: number | null
  linkedMaterial?: { id: string; title: string; coverImageUrl: string | null; stockRemaining: number; status: string } | null
}

export type EventLinkedMaterialRedemption = {
  id: string
  title: string
  coverImageUrl: string | null
  status: string
  redeemCode: string
  redeemedAt: string | null
}

export type EventRegistration = {
  id: string
  status: 'ACTIVE' | 'CANCELLED'
  verificationToken?: string | null
  verificationMethod?: 'MANUAL' | 'QR' | null
  registeredAt?: string | null
  paidRegistrationFee?: number
  checkedInAt?: string | null
  linkedMaterialRedemption?: EventLinkedMaterialRedemption | null
}

export type EventRegistrationResult = {
  alreadyRegistered: boolean
  isRegistered: boolean
  registration: EventRegistration | null
  registrationCount: number | null
  registrationState: string | null
}

export type ActivityLotteryPrize = {
  id: string
  tierName: string | null
  name: string
  imageUrl: string | null
  description: string | null
  quantity: number
  prizeType: string
  virtualPrizeType: string | null
  badge: { id: string; name: string; imageUrl: string | null } | null
  registrationFeeAmount: number | null
  winners: PublicActivityLotteryWinner[]
}

export type PublicActivityLotteryWinner = {
  nickname: string
  uid: number | null
  avatarUrl: string | null
  tierName: string
  prizeName: string
  wonAt: string | null
  rewardStatus: string | null
  rewardAt: string | null
}

export type PublicActivityLotteryWinnersPage = {
  status: 'SCHEDULED' | 'DRAWN' | 'RESULTS_UNAVAILABLE'
  winners: PublicActivityLotteryWinner[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export type ActivityLotteryWinner = {
  tierName: string
  prizeName: string
  prizeType: 'PHYSICAL' | 'VIRTUAL'
  virtualPrizeType: string | null
  badge: { id: string; name: string; imageUrl: string | null } | null
  registrationFeeAmount: number | null
  redemptionStatus: 'PENDING' | 'REDEEMED'
  redemptionState: string | null
  redeemable: boolean
  fulfillmentStatus: string
  fulfilledAt: string | null
  redeemedAt: string | null
}

export type ActivityLottery = {
  id: string
  title: string
  description: string | null
  drawAt: string | null
  status: 'SCHEDULED' | 'DRAWN' | 'RESULTS_UNAVAILABLE'
  eligibleCount: number | null
  winnerCount: number | null
  drawnAt: string | null
  prizes: ActivityLotteryPrize[]
  winner: ActivityLotteryWinner | null
}

export type EventActivityDetail = {
  activity: EventCenterActivity
  questions: EventRegistrationQuestion[]
  registration: EventRegistration | null
  lotteries: ActivityLottery[]
  registrationCount: number
  isRegistered: boolean
  registrationStatus: string | null
  registrationState: string
  canRegister: boolean
}

export type MyActivityRegistration = {
  kind: 'registration'
  activity: EventCenterActivity
  registration: EventRegistration
} | {
  kind: 'topic-participation'
  activity: EventCenterActivity
  participation: TopicParticipation
}

type RecordValue = Record<string, unknown>
function asRecord(value: unknown): RecordValue | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : null
}

function contractError() {
  return new ApiError(502, 'EVENT_CENTER_INVALID_RESPONSE', '活动信息暂时无法读取，请稍后重试')
}

function nullableString(value: unknown) {
  return typeof value === 'string' ? value : null
}

function linkedMaterialRedemptionRecord(value: unknown): EventLinkedMaterialRedemption | null {
  const row = asRecord(value)
  if (!row || typeof row.id !== 'string' || typeof row.title !== 'string') return null
  return {
    id: row.id,
    title: row.title,
    coverImageUrl: nullableString(row.coverImageUrl),
    status: typeof row.status === 'string' ? row.status : 'PENDING',
    redeemCode: typeof row.redeemCode === 'string' ? row.redeemCode : '',
    redeemedAt: nullableString(row.redeemedAt),
  }
}

function registrationRecord(value: unknown): EventRegistration | null {
  const row = asRecord(value)
  if (!row || typeof row.id !== 'string' || (row.status !== 'ACTIVE' && row.status !== 'CANCELLED')) return null
  return {
    id: row.id,
    status: row.status,
    verificationToken: nullableString(row.verificationToken),
    verificationMethod: row.verificationMethod === 'QR' || row.verificationMethod === 'MANUAL' ? row.verificationMethod : null,
    registeredAt: nullableString(row.registeredAt),
    paidRegistrationFee: typeof row.paidRegistrationFee === 'number' ? row.paidRegistrationFee : undefined,
    checkedInAt: nullableString(row.checkedInAt),
    linkedMaterialRedemption: linkedMaterialRedemptionRecord(row.linkedMaterialRedemption),
  }
}

function registrationResult(payload: unknown): EventRegistrationResult {
  const row = rootRecord(payload)
  return {
    alreadyRegistered: row.alreadyRegistered === true,
    isRegistered: row.isRegistered === true,
    registration: registrationRecord(row.registration),
    registrationCount: typeof row.registrationCount === 'number' ? row.registrationCount : null,
    registrationState: nullableString(row.registrationState),
  }
}

function activityLotteryRecord(value: unknown): ActivityLottery | null {
  const row = asRecord(value)
  if (!row || typeof row.id !== 'string' || typeof row.title !== 'string' || (row.status !== 'SCHEDULED' && row.status !== 'DRAWN')) return null
  const prizes = Array.isArray(row.prizes) ? row.prizes.flatMap((item) => {
    const prize = asRecord(item)
    if (!prize || typeof prize.id !== 'string' || typeof prize.name !== 'string') return []
    const badgeRaw = asRecord(prize.badge)
    const badge = badgeRaw && typeof badgeRaw.id === 'string' && typeof badgeRaw.name === 'string'
      ? { id: badgeRaw.id, name: badgeRaw.name, imageUrl: nullableString(badgeRaw.imageUrl) }
      : null
    const winners = Array.isArray(prize.winners) ? prize.winners.flatMap((winnerValue) => {
      const winner = asRecord(winnerValue)
      if (!winner || typeof winner.nickname !== 'string' || typeof winner.prizeName !== 'string') return []
      return [{
        nickname: winner.nickname,
        uid: typeof winner.uid === 'number' && Number.isSafeInteger(winner.uid) ? winner.uid : null,
        avatarUrl: nullableString(winner.avatarUrl),
        tierName: typeof winner.tierName === 'string' ? winner.tierName : '',
        prizeName: winner.prizeName,
        wonAt: nullableString(winner.wonAt),
        rewardStatus: nullableString(winner.rewardStatus),
        rewardAt: nullableString(winner.rewardAt),
      }]
    }) : []
    return [{
      id: prize.id,
      tierName: nullableString(prize.tierName),
      name: prize.name,
      imageUrl: nullableString(prize.imageUrl),
      description: nullableString(prize.description),
      quantity: typeof prize.quantity === 'number' ? prize.quantity : 0,
      prizeType: typeof prize.prizeType === 'string' ? prize.prizeType : 'PHYSICAL',
      virtualPrizeType: nullableString(prize.virtualPrizeType),
      badge,
      registrationFeeAmount: typeof prize.registrationFeeAmount === 'number' ? prize.registrationFeeAmount : null,
      winners,
    }]
  }) : []
  const winnerRaw = asRecord(row.winner)
  const winnerBadgeRaw = asRecord(winnerRaw?.badge)
  const winnerBadge = winnerBadgeRaw && typeof winnerBadgeRaw.id === 'string' && typeof winnerBadgeRaw.name === 'string'
    ? { id: winnerBadgeRaw.id, name: winnerBadgeRaw.name, imageUrl: nullableString(winnerBadgeRaw.imageUrl) }
    : null
  const winner = winnerRaw
    && typeof winnerRaw.tierName === 'string'
    && typeof winnerRaw.prizeName === 'string'
    && (winnerRaw.prizeType === 'PHYSICAL' || winnerRaw.prizeType === 'VIRTUAL')
    && (winnerRaw.redemptionStatus === 'PENDING' || winnerRaw.redemptionStatus === 'REDEEMED')
    ? {
        tierName: winnerRaw.tierName,
        prizeName: winnerRaw.prizeName,
        prizeType: winnerRaw.prizeType as ActivityLotteryWinner['prizeType'],
        virtualPrizeType: nullableString(winnerRaw.virtualPrizeType),
        badge: winnerBadge,
        registrationFeeAmount: typeof winnerRaw.registrationFeeAmount === 'number' ? winnerRaw.registrationFeeAmount : null,
        redemptionStatus: winnerRaw.redemptionStatus as ActivityLotteryWinner['redemptionStatus'],
        redemptionState: nullableString(winnerRaw.redemptionState),
        redeemable: winnerRaw.redeemable === true,
        fulfillmentStatus: typeof winnerRaw.fulfillmentStatus === 'string' ? winnerRaw.fulfillmentStatus : 'NOT_REQUIRED',
        fulfilledAt: nullableString(winnerRaw.fulfilledAt),
        redeemedAt: nullableString(winnerRaw.redeemedAt),
      }
    : null
  return {
    id: row.id,
    title: row.title,
    description: nullableString(row.description),
    drawAt: nullableString(row.drawAt),
    status: row.status,
    eligibleCount: typeof row.eligibleCount === 'number' ? row.eligibleCount : null,
    winnerCount: typeof row.winnerCount === 'number' ? row.winnerCount : null,
    drawnAt: nullableString(row.drawnAt),
    prizes,
    winner,
  }
}

export function activityCheckinUrl(token: string) {
  return `https://ecfc.fans/activities/checkin/${encodeURIComponent(token)}`
}

function activityRecord(value: unknown): EventCenterActivity {
  const row = asRecord(value)
  if (!row || typeof row.id !== 'string' || typeof row.title !== 'string') throw contractError()
  return {
    id: row.id,
    title: row.title,
    subtitle: typeof row.subtitle === 'string' ? row.subtitle : null,
    description: typeof row.description === 'string' ? row.description : '',
    type: typeof row.type === 'string' ? row.type : 'OTHER',
    activityPostId: nullableString(row.activityPostId),
    status: typeof row.status === 'string' ? row.status : 'PUBLISHED',
    displayStatus: typeof row.displayStatus === 'string' ? row.displayStatus : 'UPCOMING',
    verificationMode: row.verificationMode === 'QR' || row.verificationMode === 'MANUAL' || row.verificationMode === 'NONE' ? row.verificationMode : undefined,
    coverUrl: typeof row.coverUrl === 'string' ? row.coverUrl : null,
    bannerUrl: typeof row.bannerUrl === 'string' ? row.bannerUrl : null,
    locationName: typeof row.locationName === 'string' ? row.locationName : null,
    locationAddress: typeof row.locationAddress === 'string' ? row.locationAddress : null,
    onlineUrl: typeof row.onlineUrl === 'string' ? row.onlineUrl : null,
    registrationFee: typeof row.registrationFee === 'number' ? row.registrationFee : 0,
    feeDescription: typeof row.feeDescription === 'string' ? row.feeDescription : null,
    signupLimit: typeof row.signupLimit === 'number' ? row.signupLimit : null,
    signupCount: typeof row.signupCount === 'number' ? row.signupCount : 0,
    startsAt: typeof row.startsAt === 'string' ? row.startsAt : null,
    endsAt: typeof row.endsAt === 'string' ? row.endsAt : null,
    registrationStartAt: typeof row.registrationStartAt === 'string' ? row.registrationStartAt : null,
    registrationEndAt: typeof row.registrationEndAt === 'string' ? row.registrationEndAt : null,
    organizer: typeof row.organizer === 'string' ? row.organizer : null,
    contactInfo: typeof row.contactInfo === 'string' ? row.contactInfo : null,
    pointsReward: typeof row.pointsReward === 'number' ? row.pointsReward : null,
    linkedMaterial: asRecord(row.linkedMaterial) && typeof asRecord(row.linkedMaterial)?.title === 'string'
      ? { id: String(asRecord(row.linkedMaterial)?.id || ''), title: String(asRecord(row.linkedMaterial)?.title), coverImageUrl: nullableString(asRecord(row.linkedMaterial)?.coverImageUrl), stockRemaining: Number(asRecord(row.linkedMaterial)?.stockRemaining) || 0, status: String(asRecord(row.linkedMaterial)?.status || '') }
      : null,
  }
}

function rootRecord(payload: unknown): RecordValue {
  const row = asRecord(payload)
  if (!row || row.__ecfcJsonParseError) throw contractError()
  return row
}

export const eventCenterApi = {
  list: async (options: { page?: number; status?: string; pageSize?: number } = {}, client: ApiClient = apiClient) => client.get<{ activities: EventCenterActivity[]; total: number; page: number; pageSize: number; pageCount: number }>(
    `/api/activities?type=ALL&status=${encodeURIComponent(options.status || 'ALL')}&page=${options.page || 1}&pageSize=${options.pageSize || 20}`,
    {},
    (payload) => {
      const value = rootRecord(payload)
      if (!Array.isArray(value.activities) || typeof value.total !== 'number') throw contractError()
      return { activities: value.activities.map(activityRecord), total: value.total, page: Number(value.page) || 1, pageSize: Number(value.pageSize) || 20, pageCount: Number(value.pageCount) || 1 }
    },
  ),
  detail: async (activityId: string, client: ApiClient = apiClient) => client.get<EventActivityDetail>(
    `/api/activities/${encodeURIComponent(activityId)}`,
    { authenticated: true },
    (payload) => {
      const value = rootRecord(payload)
      if (!Array.isArray(value.questions)) throw contractError()
      const registration = registrationRecord(value.registration)
      return {
        activity: activityRecord(value.activity),
        questions: value.questions.flatMap((item) => {
          const row = asRecord(item)
          if (!row || typeof row.id !== 'string' || typeof row.title !== 'string') return []
          return [{ id: row.id, title: row.title, type: row.type as EventRegistrationQuestion['type'], required: row.required === true, placeholder: typeof row.placeholder === 'string' ? row.placeholder : null, options: Array.isArray(row.options) ? row.options.flatMap((option) => { const optionRow = asRecord(option); return optionRow && typeof optionRow.value === 'string' && typeof optionRow.label === 'string' ? [{ value: optionRow.value, label: optionRow.label }] : [] }) : [] }]
        }),
        registration,
        lotteries: Array.isArray(value.lotteries) ? value.lotteries.flatMap((item) => { const lottery = activityLotteryRecord(item); return lottery ? [lottery] : [] }) : [],
        registrationCount: Number(value.registrationCount) || 0,
        isRegistered: value.isRegistered === true,
        registrationStatus: typeof value.registrationStatus === 'string' ? value.registrationStatus : null,
        registrationState: typeof value.registrationState === 'string' ? value.registrationState : 'UNKNOWN',
        canRegister: value.canRegister === true,
      }
    },
  ),
  publicWinners: async (activityId: string, lotteryId: string, page = 1, pageSize = 20, client: ApiClient = apiClient) => client.get<PublicActivityLotteryWinnersPage>(
    `/api/activities/${encodeURIComponent(activityId)}/lottery-winners?lotteryId=${encodeURIComponent(lotteryId)}&page=${Math.max(1, Math.floor(page))}&pageSize=${Math.max(1, Math.min(50, Math.floor(pageSize)))}`,
    { authenticated: true },
    (payload) => {
      const value = rootRecord(payload)
      if (!Array.isArray(value.winners) || !['SCHEDULED', 'DRAWN', 'RESULTS_UNAVAILABLE'].includes(String(value.status))) throw contractError()
      if (value.status !== 'DRAWN' && value.winners.length > 0) throw contractError()
      const winners = value.winners.flatMap((item) => {
        const row = asRecord(item)
        if (!row || typeof row.nickname !== 'string' || typeof row.prizeName !== 'string') return []
        return [{
          nickname: row.nickname,
          uid: typeof row.uid === 'number' && Number.isSafeInteger(row.uid) ? row.uid : null,
          avatarUrl: nullableString(row.avatarUrl),
          tierName: typeof row.tierName === 'string' ? row.tierName : '',
          prizeName: row.prizeName,
          wonAt: nullableString(row.wonAt),
          rewardStatus: nullableString(row.rewardStatus),
          rewardAt: nullableString(row.rewardAt),
        }]
      })
      return { status: value.status as PublicActivityLotteryWinnersPage['status'], winners, page: Number(value.page) || 1, pageSize: Number(value.pageSize) || 20, total: Number(value.total) || 0, totalPages: Number(value.totalPages) || 0 }
    },
  ),
  mine: async (options: { page?: number; pageSize?: number; sources?: { ordinary: number | null; topic: number | null } } = {}, client: ApiClient = apiClient) => {
    const page = options.page || 1
    const pageSize = options.pageSize || 20
    const sources = options.sources ?? { ordinary: page, topic: page }
    const [ordinaryResult, topicResult] = await Promise.allSettled([
      sources.ordinary === null ? Promise.resolve({ registrations: [] as MyActivityRegistration[], page: 0, pageSize, total: 0, hasMore: false }) : client.get<{ registrations: MyActivityRegistration[]; page: number; pageSize: number; total: number; hasMore: boolean }>(
        `/api/activities/me/registrations?page=${sources.ordinary}&pageSize=${pageSize}`,
        { authenticated: true },
        (payload) => {
      const value = rootRecord(payload)
      if (!Array.isArray(value.registrations)) throw contractError()
      const registrations = value.registrations.flatMap((item) => {
        const row = asRecord(item)
        const registrationRaw = asRecord(row?.registration)
        if (!row || !registrationRaw || typeof registrationRaw.id !== 'string' || (registrationRaw.status !== 'ACTIVE' && registrationRaw.status !== 'CANCELLED')) return []
        return [{
          kind: 'registration' as const,
          activity: activityRecord(row.activity),
          registration: {
            ...registrationRecord(registrationRaw)!,
          },
        }]
      })
      const page = Number(value.page) || 1
      const pageSize = Number(value.pageSize) || 20
      const total = Number(value.total) || 0
      return { registrations, page, pageSize, total, hasMore: value.hasMore === true }
        },
      ),
      sources.topic === null ? Promise.resolve({ participations: [] as TopicParticipation[], page: 0, pageSize: 20, total: 0, hasMore: false }) : activitiesApi.mine(sources.topic, client),
    ])
    if (ordinaryResult.status === 'rejected' && topicResult.status === 'rejected') throw ordinaryResult.reason
    const ordinaryFailed = ordinaryResult.status === 'rejected'
    let topicFailed = topicResult.status === 'rejected'
    const ordinary = ordinaryResult.status === 'fulfilled' ? ordinaryResult.value : { registrations: [] as MyActivityRegistration[], hasMore: false }
    const topic = topicResult.status === 'fulfilled' ? topicResult.value : { participations: [] as TopicParticipation[], hasMore: false }
    const registrationEntries = ordinary.registrations.filter((entry) => !isTopicActivityType(entry.activity.type))
    const registeredActivityIds = new Set(registrationEntries.map((entry) => entry.activity.id))
    let approvedTopicEntries: MyActivityRegistration[] = []
    try {
      approvedTopicEntries = topic.participations.flatMap((participation) => {
        const activity = activityRecord(participation.activity)
        if (!isTopicActivityType(activity.type) || !participation.countedInActivity || participation.approvedSubmissionCount <= 0 || registeredActivityIds.has(activity.id)) return []
        registeredActivityIds.add(activity.id)
        return [{ kind: 'topic-participation', activity, participation }]
      })
    } catch {
      topicFailed = true
      approvedTopicEntries = []
    }
    return {
      registrations: [...registrationEntries, ...approvedTopicEntries],
      page,
      pageSize,
      // The topic total includes unapproved submissions, so no combined total is authoritative.
      total: null,
      hasMore: ordinaryFailed || topicFailed || ordinary.hasMore || topic.hasMore,
      partialFailure: ordinaryFailed || topicFailed,
      nextSources: {
        ordinary: ordinaryFailed ? sources.ordinary : sources.ordinary !== null && ordinary.hasMore ? sources.ordinary + 1 : null,
        topic: topicFailed ? sources.topic : sources.topic !== null && topic.hasMore ? sources.topic + 1 : null,
      },
    }
  },
  register: async (activityId: string, answers: Record<string, string | string[]>, client: ApiClient = apiClient) => client.post<EventRegistrationResult>(
    `/api/activities/${encodeURIComponent(activityId)}/register`,
    { confirm: true, answers },
    { authenticated: true },
    registrationResult,
  ),
  cancelRegistration: async (activityId: string, client: ApiClient = apiClient) => client.request<RecordValue>(
    `/api/activities/${encodeURIComponent(activityId)}/register/cancel`,
    { method: 'POST', authenticated: true },
  ),
}
