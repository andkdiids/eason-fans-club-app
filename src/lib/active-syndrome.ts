import type {
  ActiveSyndromeMilestone,
  ActiveSyndromeOverview,
  ActiveSyndromeRule,
  ActiveSyndromeRuleGroup,
  ActiveSyndromeTask,
} from '@/src/types/activeSyndrome'

type UnknownRecord = Record<string, unknown>

function asRecord(value: unknown, label: string): UnknownRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('INVALID_ACTIVE_SYNDROME_' + label.toUpperCase())
  }
  return value as UnknownRecord
}

function requiredString(record: UnknownRecord, key: string, label: string) {
  const value = record[key]
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('INVALID_ACTIVE_SYNDROME_' + label.toUpperCase() + '_' + key.toUpperCase())
  }
  return value
}

function requiredNumber(record: UnknownRecord, key: string, label: string) {
  const value = record[key]
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error('INVALID_ACTIVE_SYNDROME_' + label.toUpperCase() + '_' + key.toUpperCase())
  }
  return value
}

function requiredBoolean(record: UnknownRecord, key: string, label: string) {
  const value = record[key]
  if (typeof value !== 'boolean') {
    throw new Error('INVALID_ACTIVE_SYNDROME_' + label.toUpperCase() + '_' + key.toUpperCase())
  }
  return value
}

function optionalNumber(record: UnknownRecord, key: string, label: string) {
  const value = record[key]
  if (value === undefined || value === null) return undefined
  return requiredNumber(record, key, label)
}

function optionalString(record: UnknownRecord, key: string, label: string) {
  const value = record[key]
  if (value === undefined || value === null) return undefined
  return requiredString(record, key, label)
}

function parseTask(value: unknown): ActiveSyndromeTask {
  const record = asRecord(value, 'TASK')
  const frequency = record.frequency
  return {
    code: requiredString(record, 'code', 'task'),
    // Navigation is optional and is validated against the local task registry
    // before use. Ignore malformed values rather than failing the whole feed.
    actionHref: typeof record.actionHref === 'string' ? record.actionHref : undefined,
    title: requiredString(record, 'title', 'task'),
    description: optionalString(record, 'description', 'task'),
    completed: requiredBoolean(record, 'completed', 'task'),
    progress: optionalNumber(record, 'progress', 'task'),
    cap: optionalNumber(record, 'cap', 'task'),
    earned: optionalNumber(record, 'earned', 'task'),
    reward: optionalNumber(record, 'reward', 'task'),
    displayReward: optionalString(record, 'displayReward', 'task'),
    frequency: frequency === 'daily' || frequency === 'weekly' || frequency === 'once' ? frequency : undefined,
    claimed: typeof record.claimed === 'boolean' ? record.claimed : undefined,
    claimedAt: record.claimedAt === null ? null : optionalString(record, 'claimedAt', 'task'),
  }
}

function parseMilestone(value: unknown): ActiveSyndromeMilestone {
  const record = asRecord(value, 'MILESTONE')
  return {
    days: requiredNumber(record, 'days', 'milestone'),
    reward: requiredNumber(record, 'reward', 'milestone'),
    claimable: requiredBoolean(record, 'claimable', 'milestone'),
    claimed: requiredBoolean(record, 'claimed', 'milestone'),
  }
}

function parseRule(value: unknown): ActiveSyndromeRule {
  const record = asRecord(value, 'RULE')
  const amount = record.amount
  if (amount !== null && (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0)) {
    throw new Error('INVALID_ACTIVE_SYNDROME_RULE_AMOUNT')
  }
  const unit = record.unit
  return {
    code: requiredString(record, 'code', 'rule'),
    title: requiredString(record, 'title', 'rule'),
    amount,
    amountLabel: requiredString(record, 'amountLabel', 'rule'),
    dailyCap: optionalNumber(record, 'dailyCap', 'rule'),
    weeklyCap: optionalNumber(record, 'weeklyCap', 'rule'),
    detail: optionalString(record, 'detail', 'rule'),
    unit: unit === '次' || unit === '篇' || unit === '天' ? unit : undefined,
    milestoneDays: optionalNumber(record, 'milestoneDays', 'rule'),
  }
}

function parseRuleGroup(value: unknown): ActiveSyndromeRuleGroup {
  const record = asRecord(value, 'RULE_GROUP')
  if (!Array.isArray(record.items)) throw new Error('INVALID_ACTIVE_SYNDROME_RULE_GROUP_ITEMS')
  return {
    key: requiredString(record, 'key', 'rule_group'),
    title: requiredString(record, 'title', 'rule_group'),
    description: optionalString(record, 'description', 'rule_group'),
    items: record.items.map(parseRule),
  }
}

function requiredArray(value: unknown, label: string) {
  if (!Array.isArray(value)) throw new Error('INVALID_ACTIVE_SYNDROME_' + label.toUpperCase() + '_ITEMS')
  return value
}

/**
 * Parses only fields supplied by the server. It deliberately does not fill in
 * missing progress, rewards, or completion values with local defaults.
 */
export function parseActiveSyndromeOverview(value: unknown): ActiveSyndromeOverview {
  const root = asRecord(value, 'OVERVIEW')
  const today = asRecord(root.today, 'TODAY')
  const passive = asRecord(root.passive, 'PASSIVE')
  const week = asRecord(root.week, 'WEEK')
  const newLife = asRecord(root.newLife, 'NEW_LIFE')
  const todayItems = requiredArray(today.items, 'TODAY')
  const passiveItems = requiredArray(passive.items, 'PASSIVE')
  const weekMilestones = requiredArray(week.milestones, 'WEEK')
  const newLifeItems = requiredArray(newLife.items, 'NEW_LIFE')
  const rewardRules = root.rewardRules === undefined ? [] : requiredArray(root.rewardRules, 'REWARD_RULE')

  return {
    timezone: requiredString(root, 'timezone', 'overview'),
    taskSystemLaunchAt: requiredString(root, 'taskSystemLaunchAt', 'overview'),
    points: requiredNumber(root, 'points', 'overview'),
    todayEarned: requiredNumber(root, 'todayEarned', 'overview'),
    today: {
      dateKey: requiredString(today, 'dateKey', 'today'),
      total: requiredNumber(today, 'total', 'today'),
      completed: requiredNumber(today, 'completed', 'today'),
      complete: requiredBoolean(today, 'complete', 'today'),
      items: todayItems.map(parseTask),
    },
    passive: {
      dateKey: requiredString(passive, 'dateKey', 'passive'),
      weekKey: requiredString(passive, 'weekKey', 'passive'),
      items: passiveItems.map(parseTask),
    },
    week: {
      weekKey: requiredString(week, 'weekKey', 'week'),
      completedDays: requiredNumber(week, 'completedDays', 'week'),
      totalDays: requiredNumber(week, 'totalDays', 'week'),
      milestones: weekMilestones.map(parseMilestone),
    },
    newLife: {
      total: requiredNumber(newLife, 'total', 'new_life'),
      completedCount: requiredNumber(newLife, 'completedCount', 'new_life'),
      items: newLifeItems.map(parseTask),
    },
    rewardRules: rewardRules.map(parseRuleGroup),
  }
}

export function formatActiveTaskProgress(task: ActiveSyndromeTask) {
  if (task.progress !== undefined && task.cap !== undefined) {
    return String(Math.min(task.progress, task.cap)) + '/' + String(task.cap)
  }
  return task.completed ? '已完成' : '未开始'
}

export function activeTaskStatusLabel(task: ActiveSyndromeTask) {
  if (task.completed) return '已完成'
  if ((task.progress || 0) > 0) return '进行中'
  return '未开始'
}

export function serverProgressPercent(completed: number, total: number) {
  if (total <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((completed / total) * 100)))
}
