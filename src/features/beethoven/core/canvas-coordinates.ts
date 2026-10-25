export function getCellIndex(x: number, y: number, offsetX: number, offsetY: number, scale: number, width: number, height: number, cellSize: number) {
  if (!scale) return -1
  const column = Math.floor((x - offsetX) / (cellSize * scale))
  const row = Math.floor((y - offsetY) / (cellSize * scale))
  if (column < 0 || row < 0 || column >= width || row >= height) return -1
  return row * width + column
}
