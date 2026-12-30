import { ApiError } from '@/src/api/client'
import { isPointsHistoryCategory, normalizePointsHistoryBreakdown, normalizePointsHistorySnapshot } from '@/src/lib/points-history-model'
import type {
  CheckinDetail,
  CheckinHistory,
  CheckinHistoryRecord,
  CheckinMakeupSummary,
  CheckinMutation,
  CheckinRecord,
  CheckinStatus,
  MakeupDate,
  Pagination,
  PointRecord,
  PointsHistory,
  PointsHistoryRange,
  PointsToday,
  PrescriptionDraw,
  PrescriptionHistory,
  PrescriptionHistoryRecord,
  PrescriptionLyric,
  PrescriptionMutation,
  PrescriptionStatus,
} from '@/src/types/phase5'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function asRecord(value: unknown) {
  return isRecord(value) ? value : {}
}

function asString(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

function asNullableString(value: unknown) {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function asNumber(value: unknown, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  return fallback
}

function asNullableNumber(value: unknown) {
  if (value === null || value === undefined || value === '') return null
  return asNumber(value)
}

function asBoolean(value: unknown, fallback = false) {
  return typeof value === 'boolean' ? value : fallback
}

function asArray(value: unknown) {
  return Array.isArray(value) ? value : []
}

function unwrapData(payload: unknown) {
  const root = asRecord(payload)
  if (root.ok === false) {
    throw new ApiError(422, asString(root.errorCode || root.code, 'BUSINESS_ERROR'), asString(root.error || root.message, '操作暂时无法完成'))
  }
  return Object.prototype.hasOwnProperty.call(root, 'data') ? root.data : payload
}

function normalizeCheckinRecord(input: unknown): CheckinRecord | null {
  if (!isRecord(input)) return null
  return {
    id: asNullableString(input.id),
    dateKey: asNullableString(input.dateKey || input.checkDate || input.checkinDateKey),
    checkDate: asNullableString(input.checkDate || input.dateKey || input.checkinDateKey),
    points: asNumber(input.points),
    exp: asNumber(input.exp),
    mood: asNullableString(input.mood),
    moodType: asNullableString(input.moodType),
    moodEmoji: asNullableString(input.moodEmoji),
    moodText: asNullableString(input.moodText),
    message: asNullableString(input.message),
    streakDay: asNullableNumber(input.streakDay),
    createdAt: asNullableString(input.createdAt),
    type: asNullableString(input.type),
    isMakeUp: asBoolean(input.isMakeUp),
    madeUpAt: asNullableString(input.madeUpAt),
    makeupCost: asNullableNumber(input.makeupCost),
    dailyMessageId: asNullableString(input.dailyMessageId),
  }
}

export function normalizeCheckinStatus(payload: unknown): CheckinStatus {
  const root = asRecord(unwrapData(payload))
  return {
    checkedToday: asBoolean(root.checkedToday),
    todayCheckIn: normalizeCheckinRecord(root.todayCheckIn),
    consecutiveDays: asNumber(root.consecutiveDays),
    currentStreak: asNumber(root.currentStreak),
    longestStreak: asNumber(root.longestStreak),
    totalCheckIns: asNumber(root.totalCheckIns),
    totalDays: asNumber(root.totalDays),
    points: asNumber(root.points),
    exp: asNumber(root.exp),
    experience: asNumber(root.experience),
    level: asNumber(root.level),
    todayCount: asNumber(root.todayCount),
    checkinMoodEnabled: asBoolean(root.checkinMoodEnabled),
    todayValue: asString(root.todayValue || root.todayKey),
  }
}

export function normalizeCheckinMutation(payload: unknown): CheckinMutation {
  const root = asRecord(unwrapData(payload))
  return {
    ...normalizeCheckinStatus(root),
    message: asNullableString(root.message),
    checkDate: asNullableString(root.checkDate),
    gainedPoints: asNumber(root.gainedPoints),
    gainedExp: asNumber(root.gainedExp),
    bonus: asNumber(root.bonus),
    ordinaryRegistrationFee: asNumber(root.ordinaryRegistrationFee),
    streakBonusRegistrationFee: asNumber(root.streakBonusRegistrationFee),
    weeklyMilestoneRewards: asArray(root.weeklyMilestoneRewards),
    weeklyCompletedDays: asNumber(root.weeklyCompletedDays),
    created: asBoolean(root.created, true),
  }
}

function normalizeHistoryRecord(input: unknown): CheckinHistoryRecord | null {
  if (!isRecord(input)) return null
  const dateKey = asString(input.dateKey || input.checkDate)
  if (!dateKey) return null
  return {
    id: asString(input.id, dateKey),
    dateKey,
    mood: asNullableString(input.mood),
    moodType: asNullableString(input.moodType),
    moodEmoji: asNullableString(input.moodEmoji),
    moodText: asNullableString(input.moodText),
    type: asNullableString(input.type),
    hasMessage: asBoolean(input.hasMessage),
  }
}

function normalizeMakeup(input: unknown): CheckinMakeupSummary | null {
  if (!isRecord(input)) return null
  const availableDates: MakeupDate[] = asArray(input.availableDates).flatMap((item) => {
    if (!isRecord(item)) return []
    const dateKey = asString(item.dateKey)
    if (!dateKey) return []
    return [{
      dateKey,
      cost: asNumber(item.cost),
      freeChallengeAvailable: asBoolean(item.freeChallengeAvailable),
      canUseNow: asBoolean(item.canUseNow),
      weeklyUsed: asBoolean(item.weeklyUsed),
      blockedReason: asNullableString(item.blockedReason),
    }]
  })
  return {
    eligibleDateKeys: asArray(input.eligibleDateKeys).filter((item): item is string => typeof item === 'string'),
    availableDates,
    weeklyAvailable: asBoolean(input.weeklyAvailable),
    weeklyUsed: asBoolean(input.weeklyUsed),
    weeklyRemaining: asNumber(input.weeklyRemaining),
    weeklyLimit: asNumber(input.weeklyLimit),
    monthlyChallengeAvailable: asBoolean(input.monthlyChallengeAvailable),
    monthlyChallengePending: asBoolean(input.monthlyChallengePending),
    monthlyChallengeTargetDate: asNullableString(input.monthlyChallengeTargetDate),
    cost: asNumber(input.cost),
    currentBalance: asNumber(input.currentBalance),
  }
}

export function normalizeCheckinHistory(payload: unknown): CheckinHistory {
  const root = asRecord(unwrapData(payload))
  return {
    year: asNumber(root.year),
    month: asNumber(root.month),
    monthKey: asString(root.monthKey),
    todayKey: asString(root.todayKey),
    currentYear: asNumber(root.currentYear),
    currentMonth: asNumber(root.currentMonth),
    earliestYear: asNumber(root.earliestYear),
    records: asArray(root.records).flatMap((item) => {
      const record = normalizeHistoryRecord(item)
      return record ? [record] : []
    }),
    makeup: normalizeMakeup(root.makeup),
    isFutureMonth: asBoolean(root.isFutureMonth),
  }
}

export function normalizeCheckinDetail(payload: unknown): CheckinDetail {
  const root = asRecord(unwrapData(payload))
  return { record: normalizeCheckinRecord(root.record) }
}

function normalizeLyric(input: unknown): PrescriptionLyric | null {
  if (!isRecord(input)) return null
  return {
    id: asNullableString(input.id),
    text: asString(input.text),
    songTitle: asString(input.songTitle || input.song),
    albumTitle: asNullableString(input.albumTitle || input.album),
  }
}

function normalizeDraw(input: unknown): PrescriptionDraw | null {
  if (!isRecord(input)) return null
  const id = asString(input.id)
  const dateKey = asString(input.dateKey)
  if (!id || !dateKey) return null
  return {
    id,
    userId: asNullableString(input.userId),
    dateKey,
    points: asNumber(input.points),
    totalPoints: asNumber(input.totalPoints),
    prescriptionCode: asNullableString(input.prescriptionCode),
    issuedAt: asNullableString(input.issuedAt),
    issuedAtBeijing: asNullableString(input.issuedAtBeijing),
    lyric: normalizeLyric(input.lyric),
  }
}

export function normalizePrescriptionStatus(payload: unknown): PrescriptionStatus {
  const root = asRecord(unwrapData(payload))
  return {
    todayDateKey: asString(root.todayDateKey),
    hasDrawn: asBoolean(root.hasDrawn),
    remainingCount: asNumber(root.remainingCount),
    availableLyricCount: asNumber(root.availableLyricCount),
    draw: normalizeDraw(root.draw),
    totalPoints: asNumber(root.totalPoints),
  }
}

export function normalizePrescriptionMutation(payload: unknown): PrescriptionMutation {
  const root = asRecord(unwrapData(payload))
  return {
    ...normalizePrescriptionStatus(root),
    created: asBoolean(root.created, true),
    weeklyMilestoneRewards: asArray(root.weeklyMilestoneRewards),
    weeklyCompletedDays: asNumber(root.weeklyCompletedDays),
  }
}

function normalizePagination(input: unknown): Pagination {
  const root = asRecord(input)
  return {
    page: asNumber(root.page, 1),
    pageSize: asNumber(root.pageSize, 20),
    total: asNumber(root.total),
    totalPages: asNumber(root.totalPages, 1),
    hasPrevious: asBoolean(root.hasPrevious),
    hasNext: asBoolean(root.hasNext),
  }
}

function normalizeHistoryDraw(input: unknown): PrescriptionHistoryRecord | null {
  if (!isRecord(input)) return null
  const id = asString(input.id)
  const dateKey = asString(input.dateKey)
  if (!id || !dateKey) return null
  return {
    id,
    dateKey,
    points: asNumber(input.points),
    rewarded: asBoolean(input.rewarded),
    rewardFromLedger: asNumber(input.rewardFromLedger),
    prescriptionCode: asNullableString(input.prescriptionCode),
    issuedAtBeijing: asNullableString(input.issuedAtBeijing),
    lyric: normalizeLyric(input.lyric),
    lyricSnippet: asNullableString(input.lyricSnippet),
  }
}

export function normalizePrescriptionHistory(payload: unknown): PrescriptionHistory {
  const root = asRecord(unwrapData(payload))
  return {
    records: asArray(root.records).flatMap((item) => {
      const record = normalizeHistoryDraw(item)
      return record ? [record] : []
    }),
    query: asString(root.query),
    dateKey: asNullableString(root.dateKey),
    pagination: normalizePagination(root.pagination),
  }
}

function normalizePointRecord(input: unknown): PointRecord | null {
  if (!isRecord(input)) return null
  const id = asString(input.id)
  if (!id) return null
  return {
    id,
    amount: asNumber(input.amount),
    sourceType: asNullableString(input.sourceType),
    sourceLabel: asString(input.sourceLabel || input.sourceType, '挂号费'),
    description: asNullableString(input.description),
    relatedId: asNullableString(input.relatedId),
    activityRegistrationId: asNullableString(input.activityRegistrationId),
    createdAt: asNullableString(input.createdAt),
    displayTime: asNullableString(input.displayTime),
    displayDateTime: asNullableString(input.displayDateTime),
  }
}

export function normalizePointsToday(payload: unknown): PointsToday {
  const root = asRecord(unwrapData(payload))
  return {
    currentBalance: asNumber(root.currentBalance),
    todayEarned: asNumber(root.todayEarned),
    dateKey: asString(root.dateKey),
    records: asArray(root.records).flatMap((item) => {
      const record = normalizePointRecord(item)
      return record ? [record] : []
    }),
  }
}

export function normalizePointsHistory(payload: unknown): PointsHistory {
  const root = asRecord(unwrapData(payload))
  const filter = asRecord(root.filter)
  const range = asString(filter.range, 'all')
  const safeRange: PointsHistoryRange = ['all', 'today', 'yesterday', 'week', 'date'].includes(range)
    ? range as PointsHistoryRange
    : 'all'
  const snapshotAt = normalizePointsHistorySnapshot(root.snapshotAt)
  return {
    currentBalance: asNumber(root.currentBalance),
    records: asArray(root.records).flatMap((item) => {
      const record = normalizePointRecord(item)
      return record ? [record] : []
    }),
    page: asNumber(root.page, 1),
    pageSize: asNumber(root.pageSize, 20),
    total: asNumber(root.total),
    totalPages: asNumber(root.totalPages, 1),
    snapshotAt,
    summary: normalizePointsHistoryBreakdown(root.summary, snapshotAt),
    filter: {
      category: isPointsHistoryCategory(filter.category) ? filter.category : 'all',
      range: safeRange,
      dateKey: asNullableString(filter.dateKey),
      timezone: asString(filter.timezone, 'Asia/Shanghai'),
    },
  }
}
