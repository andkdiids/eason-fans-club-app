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
  | '/'
  | '/checkin'
  | '/daily-prescription'
  | '/entertainment'
  | '/create-post'
  | '/profile-edit'
  | '/contacts'
  | '/event-center'
  | '/beethoven'
  | '/badges'
  | '/ratings'
  | '/ratings?view=personal&type=songs'
  | '/ratings?view=personal&type=albums'
  | '/salon/upload'

export type ActiveTaskTab = 'index'

export const TASK_NAVIGATION_ROUTE_ALLOWLIST: readonly ActiveTaskRoute[] = [
  '/', '/checkin', '/daily-prescription', '/entertainment', '/create-post', '/profile-edit',
  '/contacts', '/event-center', '/beethoven', '/badges',
  '/ratings', '/ratings?view=personal&type=songs', '/ratings?view=personal&type=albums', '/salon/upload',
]

const ECFC_WEB_ORIGIN = 'https://ecfc.fans'

export const ACTIVE_TASK_CODES = [
  'DAILY_CHECKIN', 'DAILY_PRESCRIPTION', 'DAILY_GAME', 'DAILY_COMMENT', 'POST_LIKE_ACTIVE', 'CONTENT_SHARE_ACTIVE', 'PUBLISH_POST_ACTIVE',
  'POST_LIKED', 'POST_COLLECTED', 'POST_COMMENT_RECEIVED', 'COMMENT_LIKED', 'SALON_APPROVED', 'SALON_LIKED', 'SONG_REVIEW_CREATED', 'SONG_REVIEW_LIKED', 'BEAD_PUBLISHED', 'BEAD_LIKED', 'LISTEN_DUEL_BRANCH',
  'PROFILE_COMPLETE', 'FIRST_POST', 'FIRST_COMMENT', 'FIRST_RECEIVED_COMMENT', 'FIRST_FRIEND', 'FIRST_WALL_MESSAGE', 'FIRST_EASMUSIC_RATING', 'COMPLETE_TOP27', 'COMPLETE_TOP10_ALBUM', 'FIRST_SALON', 'FIRST_BEAD_PROJECT', 'FIRST_ACTIVITY_REGISTRATION', 'FIRST_ACTIVITY_ATTENDANCE', 'FIRST_BADGE', 'FIRST_BADGE_EQUIP', 'FIRST_CONCERT_SEEN',
] as const

export type ActiveTaskCode = typeof ACTIVE_TASK_CODES[number]
export type ActiveTaskNavigation =
  | Readonly<{ type: 'internal'; href: ActiveTaskRoute }>
  | Readonly<{ type: 'tab'; name: ActiveTaskTab }>
  | Readonly<{ type: 'external'; url: string }>
  | Readonly<{ type: 'none'; fallback: string }>

type ActiveTaskDestination = Readonly<{
  actionHref: string
  navigation: Exclude<ActiveTaskNavigation, { type: 'none' }>
}>

const internal = (actionHref: string, href: ActiveTaskRoute): ActiveTaskDestination => ({
  actionHref,
  navigation: { type: 'internal', href },
})

const tab = (actionHref: string, name: ActiveTaskTab): ActiveTaskDestination => ({
  actionHref,
  navigation: { type: 'tab', name },
})

const external = (actionHref: string, path: string): ActiveTaskDestination => ({
  actionHref,
  navigation: { type: 'external', url: `${ECFC_WEB_ORIGIN}${path}` },
})

/**
 * Mobile targets are curated against the Server growth registry. The Server
 * href must match exactly; arbitrary URLs and custom schemes are never passed
 * to Expo Router. Destinations absent from Mobile use the canonical HTTPS site.
 */
export const ACTIVE_TASK_DESTINATIONS: Readonly<Record<ActiveTaskCode, ActiveTaskDestination | null>> = {
  DAILY_CHECKIN: internal('/checkin', '/checkin'),
  DAILY_PRESCRIPTION: internal('/games/daily-prescription', '/daily-prescription'),
  DAILY_GAME: internal('/games', '/entertainment'),
  // `/forum` is the Server task destination. On Mobile, select the existing
  // plaza tab directly; pushing `/` or `/(tabs)/index` from this nested tab
  // screen resolved to +not-found on affected Android builds.
  DAILY_COMMENT: tab('/forum', 'index'),
  POST_LIKE_ACTIVE: tab('/forum', 'index'),
  CONTENT_SHARE_ACTIVE: tab('/forum', 'index'),
  PUBLISH_POST_ACTIVE: internal('/posts/new', '/create-post'),
  POST_LIKED: null,
  POST_COLLECTED: null,
  POST_COMMENT_RECEIVED: null,
  COMMENT_LIKED: null,
  SALON_APPROVED: null,
  SALON_LIKED: null,
  SONG_REVIEW_CREATED: null,
  SONG_REVIEW_LIKED: null,
  BEAD_PUBLISHED: null,
  BEAD_LIKED: null,
  // No native 1v1 route exists in this Mobile build. Open the verified Server page.
  LISTEN_DUEL_BRANCH: external('/games/guess-song/duel', '/games/guess-song/duel'),
  PROFILE_COMPLETE: internal('/profile?edit=1', '/profile-edit'),
  FIRST_POST: internal('/posts/new', '/create-post'),
  FIRST_COMMENT: tab('/forum', 'index'),
  FIRST_RECEIVED_COMMENT: null,
  FIRST_FRIEND: internal('/friends', '/contacts'),
  FIRST_WALL_MESSAGE: internal('/friends', '/contacts'),
  FIRST_EASMUSIC_RATING: internal('/ratings', '/ratings'),
  COMPLETE_TOP27: internal('/ratings?view=personal&type=songs', '/ratings?view=personal&type=songs'),
  COMPLETE_TOP10_ALBUM: internal('/ratings?view=personal&type=albums', '/ratings?view=personal&type=albums'),
  FIRST_SALON: internal('/salon/upload', '/salon/upload'),
  FIRST_BEAD_PROJECT: internal('/studio/beads', '/beethoven'),
  FIRST_ACTIVITY_REGISTRATION: internal('/activities', '/event-center'),
  FIRST_ACTIVITY_ATTENDANCE: null,
  FIRST_BADGE: internal('/badges', '/badges'),
  FIRST_BADGE_EQUIP: internal('/badges', '/badges'),
  FIRST_CONCERT_SEEN: external('/music/live/me', '/music/live/me'),
}

const NO_TASK_DESTINATION: ActiveTaskNavigation = { type: 'none', fallback: '该任务暂无可直达页面' }

export function isAllowedInternalTaskRoute(href: unknown): href is ActiveTaskRoute {
  return typeof href === 'string' && TASK_NAVIGATION_ROUTE_ALLOWLIST.includes(href as ActiveTaskRoute)
}

export function isAllowedTaskTab(name: unknown): name is ActiveTaskTab {
  return name === 'index'
}

export function isAllowedExternalTaskUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:'
      && parsed.origin === ECFC_WEB_ORIGIN
      && parsed.username === ''
      && parsed.password === ''
      && parsed.pathname !== '/'
  } catch {
    return false
  }
}

export const ACTIVE_TASK_TOTAL = ACTIVE_TASK_CODES.length
export const PASSIVE_TASK_TOTAL = 11
export const CLICKABLE_TASK_TOTAL = ACTIVE_TASK_CODES.filter((code) => ACTIVE_TASK_DESTINATIONS[code] !== null).length
export const INVALID_ROUTE_COUNT = ACTIVE_TASK_CODES.filter((code) => {
  const destination = ACTIVE_TASK_DESTINATIONS[code]?.navigation
  return destination?.type === 'internal'
    ? !isAllowedInternalTaskRoute(destination.href)
    : destination?.type === 'tab' && !isAllowedTaskTab(destination.name)
}).length
export const EMPTY_SCHEME_ROUTE_COUNT = ACTIVE_TASK_CODES.filter((code) => {
  const destination = ACTIVE_TASK_DESTINATIONS[code]?.navigation
  return destination?.type === 'internal'
    ? !destination.href || /^ecfc:\/\//iu.test(destination.href)
    : destination?.type === 'tab'
      ? !isAllowedTaskTab(destination.name)
    : destination?.type === 'external'
      ? !isAllowedExternalTaskUrl(destination.url)
      : false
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

export function resolveTaskNavigation(task: Pick<ActiveSyndromeTask, 'code' | 'actionHref'> | null | undefined): ActiveTaskNavigation {
  if (!task || typeof task.code !== 'string' || typeof task.actionHref !== 'string' || !task.actionHref.trim()) {
    return NO_TASK_DESTINATION
  }
  const destination = Object.prototype.hasOwnProperty.call(ACTIVE_TASK_DESTINATIONS, task.code)
    ? ACTIVE_TASK_DESTINATIONS[task.code as ActiveTaskCode]
    : null
  if (!destination || destination.actionHref !== task.actionHref) return NO_TASK_DESTINATION

  const navigation = destination.navigation
  if (navigation.type === 'internal' && isAllowedInternalTaskRoute(navigation.href)) return navigation
  if (navigation.type === 'tab' && isAllowedTaskTab(navigation.name)) return navigation
  if (navigation.type === 'external' && isAllowedExternalTaskUrl(navigation.url)) return navigation
  return NO_TASK_DESTINATION
}

export function canNavigateTask(task: Pick<ActiveSyndromeTask, 'code' | 'actionHref'> | null | undefined) {
  return resolveTaskNavigation(task).type !== 'none'
}

/** Shared by rendered task rows so the tappable UI and destination guard stay in sync. */
export function createTaskPressHandler<T extends Pick<ActiveSyndromeTask, 'code' | 'actionHref' | 'completed'>>(
  task: T,
  onTaskPress: (task: T) => void,
): (() => void) | undefined {
  if (task.completed || !canNavigateTask(task)) return undefined
  return () => onTaskPress(task)
}

export function getMobileTaskRoute(task: Pick<ActiveSyndromeTask, 'code' | 'actionHref'> | null | undefined): ActiveTaskRoute | undefined {
  const navigation = resolveTaskNavigation(task)
  return navigation.type === 'internal' ? navigation.href : undefined
}

export function dispatchTaskNavigation(
  task: Pick<ActiveSyndromeTask, 'code' | 'actionHref'> | null | undefined,
  handlers: Readonly<{
    push: (href: ActiveTaskRoute) => void
    selectTab: (name: ActiveTaskTab) => void
    openExternal: (url: string) => void
  }>,
): boolean {
  const navigation = resolveTaskNavigation(task)
  if (navigation.type === 'internal') {
    if (!isAllowedInternalTaskRoute(navigation.href)) return false
    handlers.push(navigation.href)
    return true
  }
  if (navigation.type === 'tab') {
    if (!isAllowedTaskTab(navigation.name)) return false
    handlers.selectTab(navigation.name)
    return true
  }
  if (navigation.type === 'external') {
    if (!isAllowedExternalTaskUrl(navigation.url)) return false
    handlers.openExternal(navigation.url)
    return true
  }
  return false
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
