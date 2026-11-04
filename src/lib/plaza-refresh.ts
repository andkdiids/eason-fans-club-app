export type PlazaIdentifiedPost = Readonly<{ id: string }>

export function appendUniquePlazaPosts<T extends PlazaIdentifiedPost>(current: readonly T[], incoming: readonly T[]): T[] {
  const ids = new Set<string>()
  return [...current, ...incoming].filter((item) => {
    if (ids.has(item.id)) return false
    ids.add(item.id)
    return true
  })
}

/**
 * Put newly discovered first-page posts ahead of the current feed while
 * preserving the order and pagination snapshot of posts already on screen.
 * Updates to posts already loaded are merged in place and duplicate IDs are
 * discarded.
 */
export function mergeRefreshedPlazaPosts<T extends PlazaIdentifiedPost>(
  current: readonly T[],
  refreshed: readonly T[],
): T[] {
  const refreshedById = new Map<string, T>()
  for (const post of refreshed) {
    if (!refreshedById.has(post.id)) refreshedById.set(post.id, post)
  }

  const currentIds = new Set(current.map((post) => post.id))
  const prepended: T[] = []
  for (const post of refreshed) {
    if (!currentIds.has(post.id) && !prepended.some((item) => item.id === post.id)) prepended.push(post)
  }

  return appendUniquePlazaPosts(prepended, current.map((post) => refreshedById.get(post.id) || post))
}

export type MasonryAnchorBand<T> = Readonly<{
  height: number
  placements: readonly Readonly<{ item: T; top: number; height: number }>[]
}>

export type MasonryScrollAnchor = Readonly<{ postId: string; viewportY: number }>

/** Captures the first card intersecting the current list viewport. */
export function findMasonryScrollAnchor<T>(
  bands: readonly MasonryAnchorBand<T>[],
  scrollOffset: number,
  getPostId: (item: T) => string,
): MasonryScrollAnchor | null {
  let bandTop = 0
  let firstVisible: { postId: string; contentY: number } | null = null

  for (const band of bands) {
    for (const placement of band.placements) {
      const contentY = bandTop + placement.top
      if (contentY + placement.height <= scrollOffset) continue
      if (!firstVisible || contentY < firstVisible.contentY) {
        firstVisible = { postId: getPostId(placement.item), contentY }
      }
    }
    bandTop += band.height
  }

  return firstVisible
    ? { postId: firstVisible.postId, viewportY: firstVisible.contentY - scrollOffset }
    : null
}

/** Returns the new list offset that keeps the same card at the same viewport Y. */
export function resolveMasonryScrollAnchorOffset<T>(
  bands: readonly MasonryAnchorBand<T>[],
  anchor: MasonryScrollAnchor,
  getPostId: (item: T) => string,
): number | null {
  let bandTop = 0
  for (const band of bands) {
    const placement = band.placements.find((item) => getPostId(item.item) === anchor.postId)
    if (placement) return Math.max(0, bandTop + placement.top - anchor.viewportY)
    bandTop += band.height
  }
  return null
}
