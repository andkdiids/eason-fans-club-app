import type { Badge } from '@/src/types/badges'

export function canRequestBadgeMotion(badge: Badge) {
  return badge.hasMotion === true && badge.visibility === 'PUBLIC' && badge.isEnabled === true &&
    badge.status !== 'HIDDEN' && badge.ownershipStatus !== 'GRAYED' && !badge.isGrayed
}

export function readBadgeMotion(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null
  const { url, expiresInSeconds } = value as Record<string, unknown>
  if (typeof url !== 'string' || typeof expiresInSeconds !== 'number' || !Number.isFinite(expiresInSeconds) ||
      expiresInSeconds <= 0 || expiresInSeconds > 60) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash) return null
    return url
  } catch { return null }
}