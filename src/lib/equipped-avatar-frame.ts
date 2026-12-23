export type EquippedAvatarFrame = {
  frameId: string
  name: string
  imageUrl: string
  avatarScale: number
  avatarOffsetX: number
  avatarOffsetY: number
  frameScale: number
}

export function readEquippedFrame(value: unknown, uid: number): EquippedAvatarFrame | null {
  if (!Number.isSafeInteger(uid) || uid <= 0 || !value || typeof value !== 'object') return null
  const frame = (value as { frames?: Record<string, unknown> }).frames?.[String(uid)]
  if (!frame || typeof frame !== 'object') return null
  const row = frame as Partial<EquippedAvatarFrame>
  if (typeof row.frameId !== 'string' || typeof row.name !== 'string' || typeof row.imageUrl !== 'string' || !row.imageUrl.trim()) return null
  const bounded = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max
  if (!bounded(row.avatarScale, .3, 2) || !bounded(row.frameScale, .5, 2) ||
      !bounded(row.avatarOffsetX, -50, 50) || !bounded(row.avatarOffsetY, -50, 50)) return null
  return row as EquippedAvatarFrame
}

/** Exact Web placement: offsets are percentages of frame edge, not avatar. */
export function equippedFrameGeometry(avatarSize: number, frame: EquippedAvatarFrame) {
  const size = Math.max(1, avatarSize) / frame.avatarScale * frame.frameScale
  return { size, left: avatarSize / 2 - (size / 2 + size * frame.avatarOffsetX / 100), top: avatarSize / 2 - (size / 2 + size * frame.avatarOffsetY / 100) }
}