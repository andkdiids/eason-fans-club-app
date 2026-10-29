export function angelMaterialSeed(id: string) {
  let hash = 2166136261
  for (let index = 0; index < id.length; index += 1) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619)
  return hash >>> 0
}

export function badgeFoilStyle(id: string, rarity: string, owned: boolean, dark = false) {
  const seed = angelMaterialSeed(id)
  const palette = rarity === 'LIMITED'
    ? { metal: ['#B39B6B', '#FFF0C8', '#8B7A9F'], foil: ['#F2D986', '#99E3E6', '#E2A5E8'], specular: '#FFF8DD', opacity: 0.2 }
    : rarity === 'LEGENDARY'
      ? { metal: ['#9E8050', '#E0C896', '#79644B'], foil: ['#CFAE67', '#8EBEC9', '#B18CB9'], specular: '#F4E4BD', opacity: 0.18 }
      : rarity === 'EPIC'
        ? { metal: ['#84719D', '#DCC3EC', '#765A91'], foil: ['#B89BE8', '#91B6CA', '#E7A0D2'], specular: '#EDE0FF', opacity: 0.16 }
        : rarity === 'RARE'
          ? { metal: ['#5F8294', '#B8E0E8', '#587287'], foil: ['#70C8D8', '#8DBAE9', '#B1E2D0'], specular: '#D6F7FF', opacity: 0.15 }
          : { metal: ['#87999D', '#D4DEE0', '#77878C'], foil: ['#B8C6CE', '#E2EAF0', '#99AAB6'], specular: '#F0F6FA', opacity: 0.13 }
  return {
    seed, angle: (seed % 110) - 55, highlightX: 0.18 + ((seed >>> 8) % 60) / 100,
    grainSeed: seed ^ 0x9e3779b9,
    metal: owned ? palette.metal : ['#797D7C', '#A3A7A2', '#686F6F'],
    paper: dark ? '#242B2C' : '#ECEDE5',
    foil: owned ? palette.foil : ['#82B8BB', '#C1D0A2', '#A69FD0'],
    intensity: owned ? 0.13 : 0.035,
    specular: palette.specular,
    specularOpacity: palette.opacity,
    delay: 5 + (seed % 7000) / 1000,
  }
}

export const ANGEL_GIFT_RARITY_ORDER = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'LIMITED'] as const
export type AngelGiftRarity = typeof ANGEL_GIFT_RARITY_ORDER[number]

export const BADGE_RARITY_LABELS: Readonly<Record<AngelGiftRarity, string>> = {
  COMMON: '普通',
  RARE: '稀有',
  EPIC: '史诗',
  LEGENDARY: '传说',
  LIMITED: '限定',
}

export function getBadgeRarityLabel(rarity: string | null | undefined) {
  if (rarity && Object.prototype.hasOwnProperty.call(BADGE_RARITY_LABELS, rarity)) {
    return BADGE_RARITY_LABELS[rarity as AngelGiftRarity]
  }
  if (rarity && typeof __DEV__ !== 'undefined' && __DEV__) console.warn(`[AngelGift] Unknown badge rarity: ${rarity}`)
  return '特殊'
}

export type AngelGiftRevealStyle = Readonly<{
  rarity: AngelGiftRarity
  label: string
  primary: string
  secondary: string
  glow: string
  particleCount: number
  rayCount: number
  intensity: number
}>

const REVEAL_STYLES: Record<AngelGiftRarity, Omit<AngelGiftRevealStyle, 'label'>> = {
  COMMON: { rarity: 'COMMON', primary: '#C8B98F', secondary: '#E8DDBB', glow: '#F8EAC5', particleCount: 8, rayCount: 6, intensity: 0.52 },
  RARE: { rarity: 'RARE', primary: '#8AAFC4', secondary: '#C4DBE6', glow: '#DFEFF3', particleCount: 12, rayCount: 8, intensity: 0.62 },
  EPIC: { rarity: 'EPIC', primary: '#A894B8', secondary: '#DEC5DF', glow: '#F0DDF1', particleCount: 16, rayCount: 10, intensity: 0.72 },
  LEGENDARY: { rarity: 'LEGENDARY', primary: '#C7A95D', secondary: '#F0DCA0', glow: '#FFF0C7', particleCount: 20, rayCount: 12, intensity: 0.82 },
  LIMITED: { rarity: 'LIMITED', primary: '#BAA775', secondary: '#D9C9E8', glow: '#FFF1D4', particleCount: 24, rayCount: 16, intensity: 0.9 },
}

export function angelGiftRevealStyle(rarity: string | null | undefined): AngelGiftRevealStyle {
  const knownRarity = rarity && Object.prototype.hasOwnProperty.call(REVEAL_STYLES, rarity)
    ? rarity as AngelGiftRarity
    : 'COMMON'
  return { ...REVEAL_STYLES[knownRarity], label: getBadgeRarityLabel(rarity) }
}

export function getRevealPopupWidth(screenWidth: number) {
  const safeWidth = Number.isFinite(screenWidth) ? Math.max(240, screenWidth) : 360
  return Math.min(420, Math.max(240, safeWidth * 0.82), safeWidth * 0.84)
}

export function fullscreenBurstRadius(width: number, height: number, progress: number) {
  'worklet'
  const safeWidth = Math.max(1, Number.isFinite(width) ? width : 1)
  const safeHeight = Math.max(1, Number.isFinite(height) ? height : 1)
  const normalizedProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0))
  return Math.hypot(safeWidth, safeHeight) * (0.025 + normalizedProgress * 1.35)
}

export type BadgeMotionAngles = Readonly<{ alpha: number; beta: number; gamma: number }>
export type BadgeTilt = Readonly<{ x: number; y: number }>

export type BadgeDepthPose = Readonly<{
  parallaxX: number
  parallaxY: number
  shadowX: number
  shadowY: number
  shadowOpacity: number
}>

/** Adds a small, front-facing depth offset to the medal without rotating it independently. */
export function resolveBadgeDepthPose(tiltX: number, tiltY: number, reduced = false): BadgeDepthPose {
  'worklet'
  const safeX = Math.max(-20, Math.min(20, Number.isFinite(tiltX) ? tiltX : 0))
  const safeY = Math.max(-15, Math.min(15, Number.isFinite(tiltY) ? tiltY : 0))
  if (reduced) return { parallaxX: 0, parallaxY: 0, shadowX: 0, shadowY: 0, shadowOpacity: 0.12 }
  return {
    parallaxX: safeY === 0 ? 0 : Math.max(-6, Math.min(6, -safeY * 0.4)),
    parallaxY: Math.max(-6, Math.min(6, safeX * 0.3)),
    // The cast shadow moves gently opposite to the floating badge, while the
    // fixed Skia drop-shadow filter keeps a soft, readable distance at rest.
    shadowX: Math.max(-2.2, Math.min(2.2, safeY * 0.14)),
    shadowY: safeX === 0 ? 0 : Math.max(-1.8, Math.min(1.8, -safeX * 0.09)),
    shadowOpacity: Math.max(0.12, Math.min(0.18, 0.12 + (Math.abs(safeX) + Math.abs(safeY)) * 0.0015)),
  }
}

// Ignore tiny stationary sensor noise while retaining responsive card motion.
export const BADGE_TILT_DEADBAND_DEGREES = 0.12

export function hasMeaningfulBadgeTilt(previous: BadgeTilt, next: BadgeTilt) {
  if (!Number.isFinite(next.x) || !Number.isFinite(next.y)) return false
  if (!Number.isFinite(previous.x) || !Number.isFinite(previous.y)) return true
  return Math.abs(next.x - previous.x) >= BADGE_TILT_DEADBAND_DEGREES ||
    Math.abs(next.y - previous.y) >= BADGE_TILT_DEADBAND_DEGREES
}

/** Drag changes the viewing angle only; it cannot spin or turn the medal over. */
export function resolveBadgeDragTilt(start: BadgeTilt, translationX: number, translationY: number, width: number): BadgeTilt {
  'worklet'
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1
  const x = Number.isFinite(translationY) ? translationY : 0
  const y = Number.isFinite(translationX) ? translationX : 0
  const startX = Number.isFinite(start.x) ? start.x : 0
  const startY = Number.isFinite(start.y) ? start.y : 0
  return {
    x: Math.max(-20, Math.min(20, startX - x / safeWidth * 35)),
    y: Math.max(-15, Math.min(15, startY + y / safeWidth * 30)),
  }
}

/** Sensor and touch share one bounded pose so the foil and card stay in sync. */
export function combineBadgeTilt(sensor: BadgeTilt, touch: BadgeTilt): BadgeTilt {
  'worklet'
  const safe = (value: number) => Number.isFinite(value) ? value : 0
  return {
    x: Math.max(-20, Math.min(20, safe(sensor.x) + safe(touch.x))),
    y: Math.max(-15, Math.min(15, safe(sensor.y) + safe(touch.y))),
  }
}

export function shouldAnimateCollectorFoil(active: boolean, owned: boolean, reduced: boolean, variant: 'compact' | 'reveal' | 'viewer') {
  return active && owned && (!reduced || variant === 'viewer')
}

const shortestAngleDelta = (current: number, previous: number) => {
  'worklet'
  return ((current - previous + 540) % 360) - 180
}

/** Expo DeviceMotion supplies fused absolute attitude in radians: alpha/Z, beta/X, gamma/Y. */
export function readBadgeMotionAngles(reading: { rotation?: { alpha?: number | null; beta?: number | null; gamma?: number | null } | null } | null | undefined): BadgeMotionAngles | null {
  const beta = reading?.rotation?.beta
  const gamma = reading?.rotation?.gamma
  if (typeof beta !== 'number' || !Number.isFinite(beta) || typeof gamma !== 'number' || !Number.isFinite(gamma)) return null
  // Alpha/yaw is intentionally unused. A missing fused yaw must not disable pitch/roll feedback.
  return { alpha: 0, beta, gamma }
}

/** Wrapped pitch/roll delta only. Yaw is deliberately ignored so the badge stays front-facing. */
export function relativeBadgeMotionAngles(reference: BadgeMotionAngles, current: BadgeMotionAngles, orientation = 0) {
  'worklet'
  const degrees = 180 / Math.PI
  const beta = shortestAngleDelta(current.beta * degrees, reference.beta * degrees)
  const gamma = shortestAngleDelta(current.gamma * degrees, reference.gamma * degrees)
  if (orientation === 90) return { pitch: gamma, roll: -beta }
  if (orientation === -90) return { pitch: -gamma, roll: beta }
  if (orientation === 180) return { pitch: -beta, roll: -gamma }
  return { pitch: beta, roll: gamma }
}

/** Convert wrapped phone pitch/roll into a small, front-facing medal tilt. */
export function resolveBadgeTilt(reference: BadgeMotionAngles, current: BadgeMotionAngles, orientation = 0, degreesPerRadian = 0.65, maxTiltX = 20, maxTiltY = 15): BadgeTilt {
  'worklet'
  const sensitivity = Number.isFinite(degreesPerRadian) ? Math.max(0, degreesPerRadian) : 0.65
  const limitX = Number.isFinite(maxTiltX) ? Math.max(0, Math.min(25, Math.abs(maxTiltX))) : 20
  const limitY = Number.isFinite(maxTiltY) ? Math.max(0, Math.min(20, Math.abs(maxTiltY))) : 15
  const delta = relativeBadgeMotionAngles(reference, current, orientation)
  // A periodic soft mapping has no +/-180-degree seam and cannot accumulate a complete spin.
  const periodicTilt = (degrees: number, limit: number) => {
    'worklet'
    if (limit === 0 || !Number.isFinite(degrees)) return 0
    const radians = degrees * (Math.PI / 180)
    const response = (sensitivity * 180) / (Math.PI * limit)
    const tilt = limit * Math.tanh(response * Math.sin(radians))
    return Math.abs(tilt) < 1e-8 ? 0 : tilt
  }
  return {
    x: periodicTilt(-delta.pitch, limitX),
    y: periodicTilt(delta.roll, limitY),
  }
}

export function shouldRunBadgeMotion(enabled: boolean, appState: string | null | undefined) {
  return enabled && appState === 'active'
}

export function badgeMaterialTracking(tiltX: number, tiltY: number) {
  'worklet'
  const safeX = Math.max(-15, Math.min(15, Number.isFinite(tiltX) ? tiltX : 0))
  const safeY = Math.max(-15, Math.min(15, Number.isFinite(tiltY) ? tiltY : 0))
  return {
    specularX: Math.max(-0.2, Math.min(1.2, 0.5 + safeY / 22)),
    specularY: Math.max(-0.2, Math.min(1.2, 0.5 - safeX / 22)),
    foilGradientX: Math.max(-0.2, Math.min(1.2, 0.5 - safeY / 19)),
    foilGradientY: Math.max(-0.2, Math.min(1.2, 0.45 + safeX / 18)),
    pearlescentShift: Math.max(-1, Math.min(1, (safeX - safeY) / 22)),
    badgeGlint: Math.max(-1, Math.min(1, (safeX + safeY) / 22)),
  }
}

export function badgeTiltGlowIntensity(tiltX: number, tiltY: number) {
  'worklet'
  const safeX = Math.max(-15, Math.min(15, Number.isFinite(tiltX) ? tiltX : 0))
  const safeY = Math.max(-15, Math.min(15, Number.isFinite(tiltY) ? tiltY : 0))
  return Math.min(1, (Math.abs(safeX) + Math.abs(safeY)) / 12)
}

export type FrameQuality = { level: number; samples: number; slow: number; stable: number; budget: number }
export const INITIAL_FRAME_QUALITY: FrameQuality = { level: 0, samples: 0, slow: 0, stable: 0, budget: 16.67 }

/** Reduces draw complexity, never the cadence at which frames are displayed. */
export function sampleFrameQuality(previous: FrameQuality, frameMs: number): FrameQuality {
  'worklet'
  if (frameMs <= 0 || frameMs > 150) return previous
  const budget = Math.max(5, Math.min(20, previous.budget * 0.98 + Math.min(previous.budget, frameMs) * 0.02))
  const isSlow = frameMs > Math.max(24, budget * 1.7)
  const samples = previous.samples + 1
  const slow = previous.slow + (isSlow ? 1 : 0)
  const stable = isSlow ? 0 : previous.stable + 1
  if (samples >= 60 && slow >= 10) return { level: Math.min(2, previous.level + 1), samples: 0, slow: 0, stable: 0, budget }
  if (stable >= 240 && previous.level > 0) return { level: previous.level - 1, samples: 0, slow: 0, stable: 0, budget }
  return { level: previous.level, samples: samples >= 60 ? 0 : samples, slow: samples >= 60 ? 0 : slow, stable, budget }
}

export const GALAXY_QUALITY = [
  { stars: 120, arms: 3, nebula: true, foil: true },
  { stars: 72, arms: 2, nebula: true, foil: true },
  { stars: 36, arms: 1, nebula: false, foil: false },
] as const

export function galaxyPoolGeometry(width: number) {
  const safeWidth = Number.isFinite(width) ? Math.max(240, width) : 320
  const scale = Math.min(safeWidth / 320, 1.08)
  return {
    height: 38 + 220 * scale,
    scale,
    offsetX: (safeWidth - 320 * scale) / 2,
    offsetY: 0,
    centerX: safeWidth / 2,
    centerY: 102 * scale,
    captionBottom: 14,
  }
}

export function galaxyPoolCoreStarFrame(geometry: ReturnType<typeof galaxyPoolGeometry>) {
  const size = 36 * geometry.scale
  return {
    left: geometry.centerX - size / 2,
    top: geometry.centerY - size / 2,
    width: size,
    height: size,
  }
}

function makeGalaxyStarLayer(layer: number) {
  let state = (0x51ed270b ^ Math.imul(layer + 1, 0x9e3779b9)) >>> 0
  const random = () => {
    state = (Math.imul(state ^ (state >>> 15), 1 | state) + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 7), 61 | value) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  return Array.from({ length: 40 }, () => {
    const angle = random() * Math.PI * 2
    const radius = 18 + random() * (70 + layer * 23)
    const eccentricity = 0.4 + random() * 0.5
    return { x: 160 + Math.cos(angle) * radius, y: 102 + Math.sin(angle) * radius * eccentricity, size: 0.75 + random() * (layer + 1) * 0.42, phase: random() * Math.PI * 2 }
  })
}

export const GALAXY_STAR_LAYERS = [0, 1, 2].map(makeGalaxyStarLayer)

function makeShootingStarSchedule() {
  let state = 0x4f1bbcdc
  const random = () => {
    state = (Math.imul(state ^ (state >>> 15), 1 | state) + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 7), 61 | value) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  let at = 8
  return Array.from({ length: 90 }, () => {
    at += 12 + random() * 35
    return { at, duration: 0.42 + random() * 0.38, x: 30 + random() * 260, y: 20 + random() * 150, angle: -0.9 + random() * 1.8 }
  })
}

// Deterministic low-frequency visual events with irregular spacing, independent of rewards.
export const GALAXY_SHOOTING_STARS = makeShootingStarSchedule()
export const GALAXY_STAR_ARMS = [0, 1, 2].map((arm) => Array.from({ length: 24 }, (_, index) => {
  const radius = 20 + index * 4.4
  const angle = arm * Math.PI * 2 / 3 + index * 0.31
  return { x: 160 + Math.cos(angle) * radius, y: 102 + Math.sin(angle) * radius * 0.7 }
}))
