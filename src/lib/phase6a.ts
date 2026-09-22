export const PHASE6A_TAB_ORDER = ['首页', 'E院广场', 'E院中心', 'EasMusic', '我的'] as const

export type MobileEcenterFeature = {
  featureKey: string
  label: string
  href: string
  icon?: string
  title?: string
  sortOrder?: number
  defaultSortOrder?: number
  editable?: boolean
  hideable?: boolean
  isEnabled?: boolean
  showInCenter?: boolean
  hidden?: boolean
  requiresAdmin?: boolean
  showsUnread?: boolean
}

export const ECENTER_NATIVE_ROUTES: Readonly<Record<string, string>> = {
  CHECKIN: '/checkin',
  DAILY_PRESCRIPTION: '/prescription-history',
  BADGE_MUSEUM: '/badges',
  ENTERTAINMENT: '/entertainment',
  CREATE_POST: '/create-post',
  NOTIFICATIONS: '/(tabs)/notifications',
}

export type EcenterEntryKind = 'native' | 'route-correction' | 'deferred' | 'admin-only'

export function classifyEcenterFeature(feature: MobileEcenterFeature): EcenterEntryKind {
  if (feature.requiresAdmin) return 'admin-only'
  if (feature.featureKey === 'DAILY_PRESCRIPTION') return 'route-correction'
  if (ECENTER_NATIVE_ROUTES[feature.featureKey]) return 'native'
  return 'deferred'
}

export function getEcenterRoute(feature: MobileEcenterFeature) {
  return ECENTER_NATIVE_ROUTES[feature.featureKey] || null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function unwrapHomePayload(payload: unknown): unknown {
  if (!isRecord(payload)) return payload
  if (payload.ok === false) return null
  return Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  return null
}

export type HomeReadOnlySnapshot = {
  memberCount: number | null
  todayCheckIns: number | null
  todayBirthdays: number | null
  anywhereDoor: {
    id: string
    authorUsername: string
    title: string
    publishedAt: string
    href: string
  } | null
}

/**
 * Extracts only public, read-only fields from the existing /api/home payload.
 * Missing values stay null so the UI can show a deferred/unavailable state
 * instead of inventing a number.
 */
export function normalizeHomeReadOnlySnapshot(payload: unknown): HomeReadOnlySnapshot {
  const root = unwrapHomePayload(payload)
  const value = isRecord(root) ? root : {}
  const siteStats = isRecord(value.siteStats) ? value.siteStats : {}
  const anywhere = isRecord(value.anywhereDoor) ? value.anywhereDoor : null
  return {
    memberCount: asFiniteNumber(siteStats.memberCount),
    todayCheckIns: asFiniteNumber(siteStats.todayCheckIns ?? value.todayCheckInCount),
    todayBirthdays: asFiniteNumber(siteStats.todayBirthdays),
    anywhereDoor: anywhere && typeof anywhere.id === 'string' && typeof anywhere.title === 'string'
      ? {
          id: anywhere.id,
          authorUsername: typeof anywhere.authorUsername === 'string' ? anywhere.authorUsername : '',
          title: anywhere.title,
          publishedAt: typeof anywhere.publishedAt === 'string' ? anywhere.publishedAt : '',
          href: typeof anywhere.href === 'string' ? anywhere.href : '/anywhere-door',
        }
      : null,
  }
}
