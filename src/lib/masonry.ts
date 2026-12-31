export type MasonryColumns<T> = [T[], T[]]
export type MasonryPlacement<T> = { key: string; item: T; column: 0 | 1; top: number; height: number }
export type MasonryBand<T> = { key: string; index: number; height: number; placements: MasonryPlacement<T>[] }

/** Estimates wrapped lines for mixed CJK/Latin text without measuring on scroll. */
export function estimateMasonryTextLines(text: string, columnWidth: number, fontSize: number, maxLines: number, firstLineOccupiedWidth = 0) {
  if (!text) return 0
  const width = Math.max(1, columnWidth)
  const units = Array.from(text).reduce((total, character) => {
    const codePoint = character.codePointAt(0) || 0
    return total + (codePoint > 0xff ? 1 : 0.55)
  }, 0)
  return Math.min(maxLines, Math.max(1, Math.ceil((units * fontSize + Math.max(0, firstLineOccupiedWidth)) / width)))
}

/** Stable display-only shortest-column placement; source records remain unchanged. */
export function splitMasonryColumns<T>(items: readonly T[], estimateHeight: (item: T) => number, gap = 12, groupOf?: (item: T) => number): MasonryColumns<T> {
  const columns: MasonryColumns<T> = [[], []]
  const heights = [0, 0]
  // Stable group ordering before balancing; both columns start each new group
  // at the tallest prior column. Ordinary items never climb above pinned ones.
  const ordered = groupOf ? [...items].sort((left, right) => groupOf(left) - groupOf(right)) : items
  let previousGroup: number | undefined
  for (const item of ordered) {
    const group = groupOf?.(item)
    if (previousGroup !== undefined && group !== previousGroup) {
      heights[0] = heights[1] = Math.max(heights[0], heights[1])
    }
    previousGroup = group
    const target = heights[0] <= heights[1] ? 0 : 1
    columns[target].push(item)
    heights[target] += Math.max(1, estimateHeight(item)) + gap
  }
  return columns
}

/** Places cards at independent column offsets, then bins their starts into virtualized fixed-height bands. */
export function createMasonryBands<T>(
  columns: MasonryColumns<T>,
  getHeight: (item: T) => number,
  getKey: (item: T) => string,
  bandHeight: number,
  gap = 12,
  groupOf?: (item: T) => number,
): MasonryBand<T>[] {
  const height = Math.max(1, bandHeight)
  const columnY = [0, 0]
  const placementsByBand = new Map<number, MasonryPlacement<T>[]>()

  // Re-measure the group boundary after native layout measurements arrive.
  // Merely sorting cards before splitMasonryColumns cannot guarantee that a
  // short measured column will not place an ordinary row above a tall pin.
  const groupHeights = new Map<number, [number, number]>()
  if (groupOf) columns.forEach((items, column) => {
    for (const item of items) {
      const group = groupOf(item)
      const heights: [number, number] = groupHeights.get(group) ?? [0, 0]
      heights[column] += Math.max(1, getHeight(item)) + gap
      groupHeights.set(group, heights)
    }
  })
  const groupStarts = new Map<number, number>()
  let groupY = 0
  for (const [group, heights] of [...groupHeights.entries()].sort((a, b) => a[0] - b[0])) {
    groupStarts.set(group, groupY)
    groupY += Math.max(...heights)
  }

  columns.forEach((items, column) => {
    for (const item of items) {
      const itemHeight = Math.max(1, getHeight(item))
      const top = Math.max(columnY[column], groupOf ? (groupStarts.get(groupOf(item)) ?? 0) : 0)
      const bandIndex = Math.floor(top / height)
      const placements = placementsByBand.get(bandIndex) || []
      placements.push({ key: getKey(item), item, column: column as 0 | 1, top: top - bandIndex * height, height: itemHeight })
      placementsByBand.set(bandIndex, placements)
      columnY[column] = top + itemHeight + gap
    }
  })

  const contentHeight = Math.max(0, ...columnY) - (columnY[0] || columnY[1] ? gap : 0)
  const bandCount = Math.max(placementsByBand.size ? Math.max(...placementsByBand.keys()) + 1 : 0, Math.ceil(contentHeight / height))
  return Array.from({ length: bandCount }, (_, index) => {
    const placements = placementsByBand.get(index) || []
    return {
      key: `${index}:${placements.map((placement) => placement.key).join('|')}`,
      index,
      height: Math.min(height, Math.max(1, contentHeight - index * height)),
      placements,
    }
  })
}

/** Place a sorted feed with one consistent height snapshot. Card starts are
 * monotonic in source order, so an odd final pin can share a row with the next
 * ordinary post instead of reserving a full-height empty column.
 */
export function createOrderedMasonryBands<T>(items: readonly T[], getHeight: (item: T) => number, getKey: (item: T) => string, bandHeight: number, gap = 12) {
  const snapshot = new Map(items.map(item => [getKey(item), Math.max(1, getHeight(item))]))
  const height = (item: T) => snapshot.get(getKey(item)) ?? 1
  return createMasonryBands(splitMasonryColumns(items, height, gap), height, getKey, bandHeight, gap)
}