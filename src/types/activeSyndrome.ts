export type ActiveSyndromeTask = Readonly<{
  code: string
  /** Server-owned destination from the growth task registry. */
  actionHref?: string
  title: string
  description?: string
  completed: boolean
  progress?: number
  cap?: number
  earned?: number
  reward?: number
  displayReward?: string
  frequency?: 'daily' | 'weekly' | 'once'
  claimed?: boolean
  claimedAt?: string | null
}>

export type ActiveSyndromeMilestone = Readonly<{
  days: number
  reward: number
  claimable: boolean
  claimed: boolean
}>

export type ActiveSyndromeRule = Readonly<{
  code: string
  title: string
  amount: number | null
  amountLabel: string
  dailyCap?: number
  weeklyCap?: number
  detail?: string
  unit?: '次' | '篇' | '天'
  milestoneDays?: number
}>

export type ActiveSyndromeRuleGroup = Readonly<{
  key: string
  title: string
  description?: string
  items: readonly ActiveSyndromeRule[]
}>

export type ActiveSyndromeOverview = Readonly<{
  timezone: string
  taskSystemLaunchAt: string
  points: number
  todayEarned: number
  today: Readonly<{
    dateKey: string
    total: number
    completed: number
    complete: boolean
    items: readonly ActiveSyndromeTask[]
  }>
  passive: Readonly<{
    dateKey: string
    weekKey: string
    items: readonly ActiveSyndromeTask[]
  }>
  week: Readonly<{
    weekKey: string
    completedDays: number
    totalDays: number
    milestones: readonly ActiveSyndromeMilestone[]
  }>
  newLife: Readonly<{
    total: number
    completedCount: number
    items: readonly ActiveSyndromeTask[]
  }>
  rewardRules: readonly ActiveSyndromeRuleGroup[]
}>

export type ActiveSyndromeDataSource = {
  getOverview: () => Promise<ActiveSyndromeOverview>
  claimNewLifeTask?: (taskCode: string) => Promise<void>
}
