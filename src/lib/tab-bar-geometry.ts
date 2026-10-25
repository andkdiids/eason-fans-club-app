export type HorizontalFrame = { x: number; width: number; y?: number; height?: number }

export function expectedTabCenterX(rowWidth: number, index: number, count = 5) {
  return rowWidth * (index + 0.5) / count
}

export function absoluteTabCenterError(
  bar: HorizontalFrame,
  row: HorizontalFrame,
  cell: HorizontalFrame,
  index: number,
  count = 5,
) {
  const actualCenter = row.x + cell.x + cell.width / 2
  const expectedCenter = bar.x + bar.width * (index + 0.5) / count
  return Math.abs(actualCenter - expectedCenter)
}

export function localCenterError(cell: HorizontalFrame, child: HorizontalFrame) {
  return Math.abs(cell.x + child.x + child.width / 2 - (cell.x + cell.width / 2))
}

export function rowCenterError(rowWidth: number, index: number, cell: HorizontalFrame, count = 5) {
  return Math.abs(cell.x + cell.width / 2 - expectedTabCenterX(rowWidth, index, count))
}
