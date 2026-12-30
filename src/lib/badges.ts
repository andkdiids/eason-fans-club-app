import type { Badge, BadgeProgress } from '@/src/types/badges'
import type { AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { isBadgeMotionPoster } from './badge-motion-poster'

export type BadgeFilter = 'ALL' | 'OWNED' | 'UNOWNED'

/** Filters only the states already privacy-filtered by the server. */
export function filterBadges(items: Badge[], filter: BadgeFilter) {
  if (filter === 'ALL') return items
  if (filter === 'OWNED') return items.filter((badge) => badge.status === 'OBTAINED')
  return items.filter((badge) => badge.status === 'NOT_OBTAINED' || badge.status === 'HIDDEN')
}

/** Only confirmed owned timestamps participate; unowned/hidden rows retain server order. */
export function sortBadgesByObtainedTime(items: Badge[]) {
  const stamp = (badge: Badge) => badge.status === 'OBTAINED' && badge.obtainedAt ? Date.parse(badge.obtainedAt) : NaN
  return [...items].sort((a,b) => {
    const left = stamp(a), right = stamp(b)
    if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0
    return Number.isFinite(right) ? right-left : -1
  })
}

/** This is display gating only; ownership and wearable policy remain server-controlled. */
export function canEquipBadge(badge: Badge) {
  return badge.status === 'OBTAINED' && badge.isWearable && badge.isEnabled && !badge.isGrayed
}

export function swapBadgeIds(ids: string[], fromIndex: number, toIndex: number) {
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= ids.length || toIndex >= ids.length || fromIndex === toIndex) return ids
  const next = [...ids]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return next
}

export function formatBadgeProgress(progress: BadgeProgress | null | undefined) {
  if (!progress || progress.progressUnsupported) return null
  const unit = progress.unitLabel ? ` ${progress.unitLabel}` : ''
  return `${progress.current}/${progress.target}${unit}`
}

export function badgeStatusLabel(badge: Badge) {
  if (badge.status === 'HIDDEN') return '???'
  if (badge.status === 'OBTAINED') return badge.isGrayed ? '已获得 · 暂不可佩戴' : '已获得'
  return '未获得'
}

export type BadgeGalleryDisplay = Readonly<{
  badge: AngelGiftVisibleBadge
  statusLabel: string
  description: string | null
  canOpenDetails: boolean
}>

/** Maps the existing server-owned collection state into Angel Gift's card model. */
export function badgeGalleryDisplay(badge: Badge): BadgeGalleryDisplay {
  const isOwned = badge.status === 'OBTAINED'
  const isHidden = badge.status === 'HIDDEN' || badge.visibility !== 'PUBLIC'
  const concealed = isHidden && !isOwned
  return {
    badge: {
      id: badge.id,
      name: concealed ? '未揭晓收藏款' : badge.name,
      imageUrl: concealed ? null : badge.imageUrl,
      ...(badge.visibility === 'PUBLIC' && badge.isEnabled && !badge.isGrayed && isBadgeMotionPoster(badge.imageUrl) ? { motion: true } : {}),
      rarity: badge.rarity,
      isHidden,
      isOwned,
      obtainedAt: badge.obtainedAt,
    },
    statusLabel: badgeStatusLabel(badge),
    description: concealed ? null : badge.description,
    canOpenDetails: isOwned || !isHidden,
  }
}

/** Series thumbnails are chosen only from public, already returned artwork.
 * No additional fetch, hidden-name leakage, or fabricated progress.
 */
export function seriesPreviewBadge(items: readonly Badge[], seriesId: string): Badge | undefined {
  const candidates = items.filter((badge) => badge.series?.id === seriesId && badge.visibility === 'PUBLIC' && badge.status !== 'HIDDEN' && badge.imageUrl)
  return candidates.find((badge) => badge.status === 'OBTAINED') ?? candidates[0]
}
