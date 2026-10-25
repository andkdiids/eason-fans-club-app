export const DEFAULT_BEAD_EXPORT_SCALE = 4
export const MAX_BEAD_RENDER_DIMENSION = 16_384
export const MAX_BEAD_RENDER_PIXELS = 100_000_000

export function patternCellSize(width: number, height: number) {
  const longest = Math.max(width, height)
  if (longest <= 29) return 24
  if (longest <= 58) return 16
  if (longest <= 87) return 11
  if (longest <= 150) return 7
  return 5
}

export function safeRenderScale(width: number, height: number, preferred = 1) {
  const requested = Number.isFinite(preferred) ? Math.max(0.25, preferred) : 1
  return Math.max(Number.EPSILON, Math.min(
    requested,
    MAX_BEAD_RENDER_DIMENSION / Math.max(1, width),
    MAX_BEAD_RENDER_DIMENSION / Math.max(1, height),
    Math.sqrt(MAX_BEAD_RENDER_PIXELS / (Math.max(1, width) * Math.max(1, height))),
  ))
}
