export type MasonryColumns<T> = [T[], T[]]
export type MasonryPlacement<T> = { key: string; item: T; column: 0 | 1; top: number; height: number }
export type MasonryBand<T> = { key: string; index: number; height: number; placements: MasonryPlacement<T>[] }

/** Estimates wrapped lines for mixed CJK/Latin text without measuring on scroll. */
export function estimateMasonryTextLines(text: string, columnWidth: number, fontSize: number, maxLines: number) {
  if (!text) return 0
  const width = Math.max(1, columnWidth)
  const units = Array.from(text).reduce((total, character) => {
    const codePoint = character.codePointAt(0) || 0
    return total + (codePoint > 0xff ? 1 : 0.55)
  }, 0)
  return Math.min(maxLines, Math.max(1, Math.ceil((units * fontSize) / width)))
}

/** Stable display-only shortest-column placement; source records remain unchanged. */
export function splitMasonryColumns<T>(items: readonly T[], estimateHeight: (item: T) => number, gap = 12): MasonryColumns<T> {
  const columns: MasonryColumns<T> = [[], []]
  const heights = [0, 0]
  for (const item of items) {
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
): MasonryBand<T>[] {
  const height = Math.max(1, bandHeight)
  const columnY = [0, 0]
  const placementsByBand = new Map<number, MasonryPlacement<T>[]>()

  columns.forEach((items, column) => {
    for (const item of items) {
      const itemHeight = Math.max(1, getHeight(item))
      const top = columnY[column]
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
