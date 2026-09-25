import type { ActiveSyndromeOverview, ActiveSyndromeTask } from '@/src/types/activeSyndrome'

export type ActiveLoadErrorClass = 'AUTH_ERROR' | 'NETWORK_ERROR' | 'SERVER_ERROR' | 'PARSE_ERROR' | 'UNKNOWN_ERROR'

function activeErrorField(error: unknown, field: 'status' | 'code') {
  if (!error || typeof error !== 'object') return undefined
  const value = (error as Record<string, unknown>)[field]
  return typeof value === (field === 'status' ? 'number' : 'string') ? value : undefined
}

export function classifyActiveLoadError(error: unknown): ActiveLoadErrorClass {
  const status = activeErrorField(error, 'status') as number | undefined
  const code = activeErrorField(error, 'code') as string | undefined
  if (code === 'PARSE_ERROR') return 'PARSE_ERROR'
  if (status === 0 || code === 'NETWORK_ERROR' || code === 'TIMEOUT') return 'NETWORK_ERROR'
  if (status === 401 || status === 403) return 'AUTH_ERROR'
  if (status !== undefined && status >= 500) return 'SERVER_ERROR'
  return 'UNKNOWN_ERROR'
}

export function getActiveLoadErrorCopy(error: unknown, authStatus: string, accessTokenPresent: boolean) {
  const status = activeErrorField(error, 'status') as number | undefined
  if (classifyActiveLoadError(error) === 'AUTH_ERROR' && status === 401 && authStatus === 'unauthenticated' && !accessTokenPresent) {
    return '登录状态已失效'
  }
  return '暂时没加载出来'
}

export type ActiveQuickAccessKey = 'chat' | 'friends' | 'today' | 'new-life'
export type ActiveTaskRoute =
  | '/checkin'
  | '/entertainment'
  | '/(tabs)/index'
  | '/(tabs)/profile'
  | '/create-post'
  | '/contacts'
  | '/badges'

export type ActiveQuickAccessItem = Readonly<{
  key: ActiveQuickAccessKey
  label: string
  unavailable?: boolean
}>

const TASK_ROUTES: Readonly<Record<string, ActiveTaskRoute>> = {
  DAILY_CHECKIN: '/checkin',
  DAILY_PRESCRIPTION: '/checkin',
  DAILY_GAME: '/entertainment',
  DAILY_COMMENT: '/(tabs)/index',
  POST_LIKE_ACTIVE: '/(tabs)/index',
  CONTENT_SHARE_ACTIVE: '/(tabs)/index',
  PUBLISH_POST_ACTIVE: '/create-post',
  PROFILE_COMPLETE: '/(tabs)/profile',
  FIRST_POST: '/create-post',
  FIRST_COMMENT: '/(tabs)/index',
  FIRST_FRIEND: '/contacts',
  FIRST_BADGE: '/badges',
  FIRST_BADGE_EQUIP: '/badges',
}

export function isNewLifeComplete(overview: ActiveSyndromeOverview | null) {
  return Boolean(overview && overview.newLife.total > 0 && overview.newLife.completedCount >= overview.newLife.total)
}

export function getActiveQuickAccessItems(overview: ActiveSyndromeOverview | null): ActiveQuickAccessItem[] {
  const items: ActiveQuickAccessItem[] = [
    { key: 'chat', label: '聊天', unavailable: true },
    { key: 'friends', label: '好友' },
    { key: 'today', label: '今天只做一件事' },
  ]
  if (!isNewLifeComplete(overview)) items.push({ key: 'new-life', label: '新生活' })
  return items
}

export function splitTodayTasks(tasks: readonly ActiveSyndromeTask[]) {
  return {
    unfinished: tasks.filter((task) => !task.completed),
    completed: tasks.filter((task) => task.completed),
  }
}

export function getPendingNewLifeClaims(overview: ActiveSyndromeOverview | null) {
  return overview?.newLife.items.filter((task) => task.completed && task.claimed === false) || []
}

export function getMobileTaskRoute(taskCode: string): ActiveTaskRoute | undefined {
  return TASK_ROUTES[taskCode]
}

export function getDailyDuelTask(overview: ActiveSyndromeOverview | null) {
  return overview?.passive.items.find((task) => task.code === 'LISTEN_DUEL_BRANCH') || null
}

export function getNextWeeklyMilestone(overview: ActiveSyndromeOverview | null) {
  if (!overview) return null
  return [...overview.week.milestones]
    .sort((first, second) => first.days - second.days)
    .find((milestone) => milestone.days > overview.week.completedDays) || null
}
