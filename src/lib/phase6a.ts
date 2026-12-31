export const PHASE6A_TAB_ORDER = ['EasMusic', 'E院广场', '首页', '活跃症', '我的'] as const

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
  packetStatus?: string
  showsUnread?: boolean
}

// Mobile keeps a small directory of required E院中心 entries so that a
// server-filtered or not-yet-shipped destination remains visible with an
// honest disabled status. Actionable entries below point only to routes that
// exist in this app; these local rows are never sent as server preferences.
const requiredMobileEcenterFeatures: readonly MobileEcenterFeature[] = [
  { featureKey: 'PASSWORD_PACKET', label: '口令红包', href: '/material-redemptions/redeem/packet', icon: 'packet', sortOrder: 25, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'SHUN_MASTER', label: '顺大师', href: '/shun-master', icon: 'star', sortOrder: 24, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'CREATE_POST', label: '发布帖子', href: '/posts/new', icon: 'forum', sortOrder: 14, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'CHECKIN', label: '每日挂号', href: '/checkin', icon: 'check', sortOrder: 15, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'DAILY_PRESCRIPTION', label: '每日处方', href: '/games/daily-prescription', icon: 'pill', sortOrder: 16, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'MATERIAL_REDEMPTIONS', label: '还有什么可以送给你', href: '/material-redemptions', icon: 'gift', sortOrder: 18, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'SALON', label: '沙龙', href: '/salon', icon: 'camera', sortOrder: 22, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'ANYWHERE_DOOR', label: '随意门', href: '/anywhere-door', icon: 'archive', sortOrder: 5, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'CLINIC', label: '阿士匹灵门诊部', href: '/clinic', icon: 'stethoscope', sortOrder: 7, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'ENTERTAINMENT', label: '娱乐天空', href: '/games', icon: 'star', sortOrder: 6, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'BADGE_MUSEUM', label: '勋章展览馆', href: '/badges', icon: 'archive', sortOrder: 17, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'RATINGS', label: '歌·颂', href: '/ratings', icon: 'chart', sortOrder: 8, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'ACTIVITY_CENTER', label: '活动中心', href: '/event-center', icon: 'calendar', sortOrder: 10, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'STICKERS', label: '跳蚤市场', href: '/stickers', icon: 'sticker', sortOrder: 19, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'FEEDBACK', label: '反馈与更新', href: '/feedback-and-updates', icon: 'feedback', sortOrder: 21, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'TODAY', label: '今日', href: '/today', icon: 'archive', sortOrder: 4, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'STUDIO', label: '贝多芬与我', href: '/studio', icon: 'palette', sortOrder: 11, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'ANGEL_GIFT', label: '天使的礼物', href: '/angel-gift', icon: 'gift', sortOrder: 18, editable: false, hideable: false, isEnabled: true, showInCenter: true },
  { featureKey: 'CANTONESE', label: '番茄酱牛腩面不吃辣', href: '/cantonese', icon: 'music', sortOrder: 23, editable: false, hideable: false, isEnabled: true, showInCenter: true },
]

export function includeRequiredMobileEcenterFeatures(features: readonly MobileEcenterFeature[]) {
  const featureKeys = new Set<string>()
  const normalized: MobileEcenterFeature[] = []
  for (const feature of features) {
    // BEETHOVEN is an older alias for the server's canonical STUDIO key.
    const canonicalKey = feature.featureKey === 'BEETHOVEN' ? 'STUDIO' : feature.featureKey
    if (featureKeys.has(canonicalKey)) continue
    featureKeys.add(canonicalKey)
    normalized.push(feature.featureKey === 'CANTONESE'
      ? { ...feature, label: '番茄酱牛腩面不吃辣', href: '/cantonese' }
      : canonicalKey === 'STICKERS' ? { ...feature, label: '跳蚤市场' } : feature)
  }
  return [...normalized, ...requiredMobileEcenterFeatures
    .filter((feature) => !featureKeys.has(feature.featureKey))
    .map((feature) => ({ ...feature }))]
}

export const ECENTER_NATIVE_ROUTES: Readonly<Record<string, string>> = {
  ANYWHERE_DOOR: '/anywhere-door',
  PASSWORD_PACKET: '/password-packet',
  SHUN_MASTER: '/shun-master',
  CLINIC: '/clinic',
  CHECKIN: '/checkin',
  DAILY_PRESCRIPTION: '/daily-prescription',
  MATERIAL_REDEMPTIONS: '/material-redemptions',
  ANGEL_GIFT: '/angel-gift',
  CANTONESE: '/cantonese',
  BEETHOVEN: '/beethoven',
  STUDIO: '/beethoven',
  BADGE_MUSEUM: '/badges',
  ENTERTAINMENT: '/entertainment',
  CREATE_POST: '/create-post',
  NOTIFICATIONS: '/(tabs)/notifications',
  ACTIVITY_CENTER: '/event-center',
  STICKERS: '/stickers',
  FEEDBACK: '/feedback-and-updates',
  TODAY: '/today',
  RATINGS: '/ratings',
  SALON: '/salon',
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

function asNonnegativeInteger(value: unknown) {
  const number = asFiniteNumber(value)
  return number !== null && Number.isSafeInteger(number) && number >= 0 ? number : null
}

export type HomeReadOnlySnapshot = {
  memberCount: number | null
  todayCheckIns: number | null
  todayBirthdays: number | null
  dailyPrescriptionReward: number | null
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
    memberCount: asNonnegativeInteger(siteStats.memberCount),
    todayCheckIns: asNonnegativeInteger(siteStats.todayCheckIns ?? (value.siteStats === undefined ? value.todayCheckInCount : undefined)),
    todayBirthdays: asNonnegativeInteger(siteStats.todayBirthdays),
    dailyPrescriptionReward: asNonnegativeInteger(value.dailyPrescriptionReward),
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
