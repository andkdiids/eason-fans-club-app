export type CheckinRecord = {
  id: string | null
  dateKey: string | null
  checkDate: string | null
  points: number
  exp: number
  mood: string | null
  moodType: string | null
  moodEmoji: string | null
  moodText: string | null
  message: string | null
  streakDay: number | null
  createdAt: string | null
  type: string | null
  isMakeUp: boolean
  madeUpAt: string | null
  makeupCost: number | null
  dailyMessageId: string | null
}

export type CheckinStatus = {
  checkedToday: boolean
  todayCheckIn: CheckinRecord | null
  consecutiveDays: number
  currentStreak: number
  longestStreak: number
  totalCheckIns: number
  totalDays: number
  points: number
  exp: number
  experience: number
  level: number
  todayCount: number
  checkinMoodEnabled: boolean
  todayValue: string
}

export type CheckinMutation = CheckinStatus & {
  message: string | null
  checkDate: string | null
  gainedPoints: number
  gainedExp: number
  bonus: number
  ordinaryRegistrationFee: number
  streakBonusRegistrationFee: number
  weeklyMilestoneRewards: unknown[]
  weeklyCompletedDays: number
  created: boolean
}

export type CheckinHistoryRecord = {
  id: string
  dateKey: string
  mood: string | null
  moodType: string | null
  moodEmoji: string | null
  moodText: string | null
  type: string | null
  hasMessage: boolean
}

export type MakeupDate = {
  dateKey: string
  cost: number
  freeChallengeAvailable: boolean
  canUseNow: boolean
  weeklyUsed: boolean
  blockedReason: string | null
}

export type CheckinMakeupSummary = {
  eligibleDateKeys: string[]
  availableDates: MakeupDate[]
  weeklyAvailable: boolean
  weeklyUsed: boolean
  weeklyRemaining: number
  weeklyLimit: number
  monthlyChallengeAvailable: boolean
  monthlyChallengePending: boolean
  monthlyChallengeTargetDate: string | null
  cost: number
  currentBalance: number
}

export type CheckinHistory = {
  year: number
  month: number
  monthKey: string
  todayKey: string
  currentYear: number
  currentMonth: number
  earliestYear: number
  records: CheckinHistoryRecord[]
  makeup: CheckinMakeupSummary | null
  isFutureMonth: boolean
}

export type CheckinDetail = {
  record: CheckinRecord | null
}

export type PrescriptionLyric = {
  id: string | null
  text: string
  songTitle: string
  albumTitle: string | null
}

export type PrescriptionDraw = {
  id: string
  userId: string | null
  dateKey: string
  points: number
  totalPoints: number
  prescriptionCode: string | null
  issuedAt: string | null
  issuedAtBeijing: string | null
  lyric: PrescriptionLyric | null
}

export type PrescriptionStatus = {
  todayDateKey: string
  hasDrawn: boolean
  remainingCount: number
  availableLyricCount: number
  draw: PrescriptionDraw | null
  totalPoints: number
}

export type PrescriptionMutation = PrescriptionStatus & {
  created: boolean
  weeklyMilestoneRewards: unknown[]
  weeklyCompletedDays: number
}

export type Pagination = {
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasPrevious: boolean
  hasNext: boolean
}

export type PrescriptionHistoryRecord = {
  id: string
  dateKey: string
  points: number
  rewarded: boolean
  rewardFromLedger: number
  prescriptionCode: string | null
  issuedAtBeijing: string | null
  lyric: PrescriptionLyric | null
  lyricSnippet: string | null
}

export type PrescriptionHistory = {
  records: PrescriptionHistoryRecord[]
  query: string
  dateKey: string | null
  pagination: Pagination
}

export type PointRecord = {
  id: string
  amount: number
  sourceType: string | null
  sourceLabel: string
  description: string | null
  relatedId: string | null
  activityRegistrationId: string | null
  createdAt: string | null
  displayTime: string | null
  displayDateTime: string | null
}

export type PointsToday = {
  currentBalance: number
  todayEarned: number
  dateKey: string
  records: PointRecord[]
}

export type PointsHistoryRange = 'all' | 'today' | 'yesterday' | 'week' | 'date'
export type PointsHistoryCategory = 'all' | 'checkin' | 'prescription' | 'shun' | 'dailyActivity' | 'event' | 'packet' | 'creator' | 'pharmacy' | 'market' | 'growth' | 'leaderboard' | 'entertainment' | 'redemption' | 'system' | 'other'
export type PointsHistorySource = Exclude<PointsHistoryCategory, 'all'>
export type PointsHistoryAmounts = { count: number; income: number; expense: number; net: number }
export type PointsHistoryBreakdown = {
  asOf: string
  total: PointsHistoryAmounts
  sources: Array<PointsHistoryAmounts & { category: PointsHistorySource }>
}

export type PointsHistory = {
  currentBalance: number
  records: PointRecord[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  summary: PointsHistoryBreakdown | null
  snapshotAt: string | null
  filter: {
    category: PointsHistoryCategory
    range: PointsHistoryRange
    dateKey: string | null
    timezone: string
  }
}
