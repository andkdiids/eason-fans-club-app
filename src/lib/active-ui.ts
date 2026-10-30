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
  | '/entertainment/listen'
  | '/(tabs)/index'
  | '/(tabs)/profile'
  | '/(tabs)/notifications'
  | '/create-post'
  | '/profile-edit'
  | '/contacts'
  | '/event-center'
  | '/beethoven'
  | '/badges'

export const TASK_NAVIGATION_ROUTE_ALLOWLIST: readonly ActiveTaskRoute[] = [
  '/checkin', '/entertainment', '/entertainment/listen', '/(tabs)/index', '/(tabs)/profile',
  '/(tabs)/notifications', '/create-post', '/profile-edit', '/contacts', '/event-center', '/beethoven', '/badges',
]

export const ACTIVE_TASK_CODES = [
  'DAILY_CHECKIN', 'DAILY_PRESCRIPTION', 'DAILY_GAME', 'DAILY_COMMENT', 'POST_LIKE_ACTIVE', 'CONTENT_SHARE_ACTIVE', 'PUBLISH_POST_ACTIVE',
  'POST_LIKED', 'POST_COLLECTED', 'POST_COMMENT_RECEIVED', 'COMMENT_LIKED', 'SALON_APPROVED', 'SALON_LIKED', 'SONG_REVIEW_CREATED', 'SONG_REVIEW_LIKED', 'BEAD_PUBLISHED', 'BEAD_LIKED', 'LISTEN_DUEL_BRANCH',
  'PROFILE_COMPLETE', 'FIRST_POST', 'FIRST_COMMENT', 'FIRST_RECEIVED_COMMENT', 'FIRST_FRIEND', 'FIRST_WALL_MESSAGE', 'FIRST_EASMUSIC_RATING', 'COMPLETE_TOP27', 'COMPLETE_TOP10_ALBUM', 'FIRST_SALON', 'FIRST_BEAD_PROJECT', 'FIRST_ACTIVITY_REGISTRATION', 'FIRST_ACTIVITY_ATTENDANCE', 'FIRST_BADGE', 'FIRST_BADGE_EQUIP', 'FIRST_CONCERT_SEEN',
] as const

export type ActiveTaskCode = typeof ACTIVE_TASK_CODES[number]
export type ActiveTaskNavigation =
  | Readonly<{ clickable: true; route: ActiveTaskRoute; fallback: null }>
  | Readonly<{ clickable: false; route: null; fallback: string }>

const route = (value: ActiveTaskRoute): ActiveTaskNavigation => ({ clickable: true, route: value, fallback: null })
const unavailable: ActiveTaskNavigation = { clickable: false, route: null, fallback: '此任务将在符合条件后自动完成' }

/** Explicit map of every Server growth task. Server hrefs are never used to build client routes. */
export const ACTIVE_TASK_NAVIGATION: Readonly<Record<ActiveTaskCode, ActiveTaskNavigation>> = {
  DAILY_CHECKIN: route('/checkin'),
  DAILY_PRESCRIPTION: route('/checkin'),
  DAILY_GAME: route('/entertainment'),
  DAILY_COMMENT: route('/(tabs)/index'),
  POST_LIKE_ACTIVE: route('/(tabs)/index'),
  CONTENT_SHARE_ACTIVE: route('/(tabs)/index'),
  PUBLISH_POST_ACTIVE: route('/create-post'),
  POST_LIKED: route('/(tabs)/notifications'),
  POST_COLLECTED: route('/(tabs)/notifications'),
  POST_COMMENT_RECEIVED: route('/(tabs)/notifications'),
  COMMENT_LIKED: route('/(tabs)/notifications'),
  SALON_APPROVED: route('/(tabs)/profile'),
  SALON_LIKED: route('/(tabs)/profile'),
  SONG_REVIEW_CREATED: unavailable,
  SONG_REVIEW_LIKED: unavailable,
  BEAD_PUBLISHED: route('/beethoven'),
  BEAD_LIKED: route('/beethoven'),
  LISTEN_DUEL_BRANCH: route('/entertainment/listen'),
  PROFILE_COMPLETE: route('/profile-edit'),
  FIRST_POST: route('/create-post'),
  FIRST_COMMENT: route('/(tabs)/index'),
  FIRST_RECEIVED_COMMENT: route('/(tabs)/notifications'),
  FIRST_FRIEND: route('/contacts'),
  FIRST_WALL_MESSAGE: unavailable,
  FIRST_EASMUSIC_RATING: unavailable,
  COMPLETE_TOP27: unavailable,
  COMPLETE_TOP10_ALBUM: unavailable,
  FIRST_SALON: unavailable,
  FIRST_BEAD_PROJECT: route('/beethoven'),
  FIRST_ACTIVITY_REGISTRATION: route('/event-center'),
  FIRST_ACTIVITY_ATTENDANCE: route('/event-center'),
  FIRST_BADGE: route('/badges'),
  FIRST_BADGE_EQUIP: route('/badges'),
  FIRST_CONCERT_SEEN: unavailable,
}

export const ACTIVE_TASK_TOTAL = ACTIVE_TASK_CODES.length
export const PASSIVE_TASK_TOTAL = 11
export const CLICKABLE_TASK_TOTAL = ACTIVE_TASK_CODES.filter((code) => ACTIVE_TASK_NAVIGATION[code].clickable).length
export const INVALID_ROUTE_COUNT = ACTIVE_TASK_CODES.filter((code) => {
  const navigation = ACTIVE_TASK_NAVIGATION[code]
  return navigation.clickable && !TASK_NAVIGATION_ROUTE_ALLOWLIST.includes(navigation.route)
}).length

export type ActiveQuickAccessItem = Readonly<{
  key: ActiveQuickAccessKey
  label: string
  unavailable?: boolean
}>

export function isNewLifeComplete(overview: ActiveSyndromeOverview | null) {
  return Boolean(overview && overview.newLife.total > 0 && overview.newLife.completedCount >= overview.newLife.total)
}

export function getActiveQuickAccessItems(overview: ActiveSyndromeOverview | null): ActiveQuickAccessItem[] {
  const items: ActiveQuickAccessItem[] = [
    { key: 'chat', label: '私信' },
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

export function resolveTaskNavigation(taskCode: string): ActiveTaskNavigation {
  return Object.prototype.hasOwnProperty.call(ACTIVE_TASK_NAVIGATION, taskCode)
    ? ACTIVE_TASK_NAVIGATION[taskCode as ActiveTaskCode]
    : unavailable
}

export function getMobileTaskRoute(taskCode: string): ActiveTaskRoute | undefined {
  const navigation = resolveTaskNavigation(taskCode)
  return navigation.clickable ? navigation.route : undefined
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
