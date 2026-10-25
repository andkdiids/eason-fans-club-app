export function formatPostLikeCount(count: number) {
  const safeCount = Math.max(0, count)
  return safeCount >= 1000 ? `${Math.floor(safeCount / 100) / 10}k+` : String(safeCount)
}
