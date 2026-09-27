export type ThemePoint = { x: number; y: number }

export type ThemeRevealGeometry = {
  width: number
  height: number
  originX: number
  originY: number
  farthestCornerDistance: number
  maxRadius: number
}

export const THEME_REVEAL_DURATION_MS = 520
export const THEME_REVEAL_FEATHER_DP = 26
export const THEME_REVEAL_EDGE_OVERSCAN_DP = 1

export type ThemeFrame = { x: number; y: number; width: number; height: number }

export function themePointInRoot(windowPoint: ThemePoint, rootFrame: ThemeFrame): ThemePoint | null {
  if (![windowPoint.x, windowPoint.y, rootFrame.x, rootFrame.y, rootFrame.width, rootFrame.height].every(Number.isFinite)) return null
  if (rootFrame.width <= 0 || rootFrame.height <= 0) return null
  const localPoint = { x: windowPoint.x - rootFrame.x, y: windowPoint.y - rootFrame.y }
  if (localPoint.x < 0 || localPoint.y < 0 || localPoint.x > rootFrame.width || localPoint.y > rootFrame.height) return null
  return localPoint
}

/** Flattened native SVG radial-gradient stops: [offset, ARGB color, ...]. */
export function themeRevealGradientStops(radius: number, feather = 26): number[] {
  'worklet'
  // Keep every value local to this worklet. Module-scope/imported constants are
  // not reliably serialized into Reanimated's Android UI runtime.
  const MASK_WHITE = -1
  const MASK_WHITE_84 = 0xd6ffffff | 0
  const MASK_WHITE_50 = 0x80ffffff | 0
  const MASK_WHITE_16 = 0x29ffffff | 0
  const MASK_TRANSPARENT_WHITE = 0x00ffffff
  const safeRadius = Math.max(0, radius)
  if (safeRadius === 0) return [0, MASK_TRANSPARENT_WHITE, 1, MASK_TRANSPARENT_WHITE]

  if (safeRadius <= feather) {
    return [
      0, MASK_WHITE,
      0.25, MASK_WHITE_84,
      0.5, MASK_WHITE_50,
      0.75, MASK_WHITE_16,
      1, MASK_TRANSPARENT_WHITE,
    ]
  }

  const featherStart = (safeRadius - feather) / safeRadius
  const featherSpan = feather / safeRadius
  return [
    0, MASK_WHITE,
    featherStart, MASK_WHITE,
    featherStart + featherSpan * 0.25, MASK_WHITE_84,
    featherStart + featherSpan * 0.5, MASK_WHITE_50,
    featherStart + featherSpan * 0.75, MASK_WHITE_16,
    1, MASK_TRANSPARENT_WHITE,
  ]
}

/** Inverse alpha mask for one old-theme snapshot over the live new theme. */
export function themeRevealInverseGradientStops(radius: number, feather = 26): number[] {
  const safeRadius = Math.max(0, radius)
  if (safeRadius === 0) return [0, -1, 1, -1]
  const featherStart = Math.max(0, (safeRadius - feather) / safeRadius)
  return [
    0, 0x00ffffff,
    featherStart, 0x00ffffff,
    featherStart + (1 - featherStart) * 0.5, 0x80ffffff | 0,
    1, -1,
  ]
}

export function themeRevealGeometry(width: number, height: number, origin: ThemePoint): ThemeRevealGeometry | null {
  if (![width, height, origin.x, origin.y].every(Number.isFinite) || width <= 0 || height <= 0) return null
  if (origin.x < 0 || origin.y < 0 || origin.x > width || origin.y > height) return null
  const originX = origin.x
  const originY = origin.y
  const distances = [
    Math.hypot(originX, originY),
    Math.hypot(width - originX, originY),
    Math.hypot(originX, height - originY),
    Math.hypot(width - originX, height - originY),
  ]
  const farthestCornerDistance = Math.max(...distances)

  return {
    width,
    height,
    originX,
    originY,
    farthestCornerDistance,
    maxRadius: farthestCornerDistance,
  }
}

export function toggledAppearance(isDark: boolean): 'light' | 'dark' {
  return isDark ? 'light' : 'dark'
}
