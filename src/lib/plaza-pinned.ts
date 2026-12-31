import { appendUniquePlazaPosts, mergeRefreshedPlazaPosts, type PlazaIdentifiedPost } from './plaza-refresh'

export const PLAZA_PIN_FONT_SIZE = 9
export const PLAZA_PIN_HEIGHT = 14
export const PLAZA_PIN_GAP = 5
export function plazaPinPillWidth(label: string): number { return label.length * PLAZA_PIN_FONT_SIZE + 6 }
export function plazaPinInlineWidth(label: string, hasTitle = true): number { return plazaPinPillWidth(label) + (hasTitle ? PLAZA_PIN_GAP : 0) }

export type PlazaPinnedState = Readonly<{ isPinned?: boolean; activityPinned?: boolean }>

/** Match the backend's manual pin then activity pin ordering, never truthy coercion. */
export function plazaPinRank(post: PlazaPinnedState): number {
  return post.isPinned === true ? (post.activityPinned === true ? 0 : 1) : post.activityPinned === true ? 2 : 3
}

export function plazaPostPinned(post: PlazaPinnedState) {
  return plazaPinRank(post) < 3
}

/** Manual and activity pins share one masonry barrier. Sorting still keeps their priority. */
export function plazaPinMasonryGroup(post: PlazaPinnedState) { return plazaPostPinned(post) ? 0 : 1 }

export function plazaPinLabel(post: PlazaPinnedState): string | null {
  return post.isPinned === true ? '置顶' : post.activityPinned === true ? '活动置顶' : null
}

/** Stable partition only; do not invent pin flags or re-rank ordinary recommendations. */
export function orderPlazaPinnedPosts<T extends PlazaPinnedState>(items: readonly T[]): T[] {
  const groups: T[][] = [[], [], [], []]
  for (const post of items) groups[plazaPinRank(post)].push(post)
  return groups.flat()
}

type PinPost = PlazaIdentifiedPost & PlazaPinnedState

/**
 * Existing refresh semantics keep loaded normal rows and old pagination cursor.
 * The new server pin prefix, however, must stay ahead of new ordinary rows.
 * If a first-page snapshot includes ordinary posts or is exhausted, its pins
 * are complete; an old missing pin is removed from the local feed rather than
 * being falsely labelled pinned or displayed after a potential visibility change.
 */
export function refreshPlazaPinnedPosts<T extends PinPost>(current: readonly T[], refreshed: readonly T[], hasMore: boolean): T[] {
  const uniqueRefreshed = appendUniquePlazaPosts<T>([], refreshed)
  const refreshedIds = new Set(uniqueRefreshed.map(post => post.id))
  const completePinPrefix = !hasMore || uniqueRefreshed.some(post => !plazaPostPinned(post))
  const retained = completePinPrefix
    ? current.filter(post => !plazaPostPinned(post) || refreshedIds.has(post.id))
    : current
  const merged = mergeRefreshedPlazaPosts(retained, uniqueRefreshed)
  const freshPins = uniqueRefreshed.filter(plazaPostPinned)
  const freshPinIds = new Set(freshPins.map(post => post.id))
  return orderPlazaPinnedPosts([...freshPins, ...merged.filter(post => !freshPinIds.has(post.id))])
}

/** On overlapping pages retain visible card identity/data, but respect any
 * explicitly changed authoritative pin flag. Pagination remains server-owned. */
export function appendPlazaPinnedPosts<T extends PinPost>(current: readonly T[], incoming: readonly T[]): T[] {
  const firstIncoming = new Map(appendUniquePlazaPosts([], incoming).map(post => [post.id, post]))
  const merged = appendUniquePlazaPosts(current, incoming).map(post => {
    const latest = firstIncoming.get(post.id)
    if (!latest || latest === post) return post
    const manual = typeof latest.isPinned === 'boolean' ? latest.isPinned : post.isPinned
    const activity = typeof latest.activityPinned === 'boolean' ? latest.activityPinned : post.activityPinned
    if (manual === post.isPinned && activity === post.activityPinned) return post
    return { ...post, isPinned: manual, activityPinned: activity }
  })
  return orderPlazaPinnedPosts(merged)
}
