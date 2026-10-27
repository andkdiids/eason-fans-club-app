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

const REVEAL_STYLES: Record<AngelGiftRarity, AngelGiftRevealStyle> = {
  COMMON: { rarity: 'COMMON', label: '普通', primary: '#C8B98F', secondary: '#E8DDBB', glow: '#F8EAC5', particleCount: 8, rayCount: 6, intensity: 0.52 },
  RARE: { rarity: 'RARE', label: '稀有', primary: '#8AAFC4', secondary: '#C4DBE6', glow: '#DFEFF3', particleCount: 12, rayCount: 8, intensity: 0.62 },
  EPIC: { rarity: 'EPIC', label: '史诗', primary: '#A894B8', secondary: '#DEC5DF', glow: '#F0DDF1', particleCount: 16, rayCount: 10, intensity: 0.72 },
  LEGENDARY: { rarity: 'LEGENDARY', label: '传说', primary: '#C7A95D', secondary: '#F0DCA0', glow: '#FFF0C7', particleCount: 20, rayCount: 12, intensity: 0.82 },
  LIMITED: { rarity: 'LIMITED', label: '限定', primary: '#BAA775', secondary: '#D9C9E8', glow: '#FFF1D4', particleCount: 24, rayCount: 16, intensity: 0.9 },
}

export function angelGiftRevealStyle(rarity: string | null | undefined): AngelGiftRevealStyle {
  return REVEAL_STYLES[rarity as AngelGiftRarity] || REVEAL_STYLES.COMMON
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

export type BadgeMotionState = {
  neutralX: number; neutralY: number; filteredX: number; filteredY: number; calibrated: boolean
  calibrationElapsedMs: number; pitchSin: number; pitchCos: number; rollSin: number; rollCos: number
}
export const INITIAL_BADGE_MOTION: BadgeMotionState = { neutralX: 0, neutralY: 0, filteredX: 0, filteredY: 0, calibrated: false, calibrationElapsedMs: 0, pitchSin: 0, pitchCos: 0, rollSin: 0, rollCos: 0 }
const angleDelta = (value: number, neutral: number) => ((value - neutral + 540) % 360) - 180
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Convert DeviceMotion's beta/gamma body axes into the displayed card axes. */
export function mapDeviceMotionAxes(beta: number, gamma: number, orientation: number) {
  if (orientation === 90) return { pitch: gamma, roll: -beta }
  if (orientation === -90) return { pitch: -gamma, roll: beta }
  if (orientation === 180) return { pitch: -beta, roll: -gamma }
  return { pitch: beta, roll: gamma }
}

export function readBadgeMotionAngles(reading: { rotation?: { beta?: number | null; gamma?: number | null } | null } | null | undefined) {
  const beta = reading?.rotation?.beta
  const gamma = reading?.rotation?.gamma
  if (typeof beta !== 'number' || !Number.isFinite(beta) || typeof gamma !== 'number' || !Number.isFinite(gamma)) return null
  return { beta, gamma }
}

/** Calibrate the held posture, then map a 10-20 degree tilt to a visible 5-9 degree card response. */
export function filterBadgeMotion(previous: BadgeMotionState, beta: number, gamma: number, orientation = 0, elapsedMs = 16) {
  const { pitch, roll } = mapDeviceMotionAxes(beta, gamma, orientation)
  if (![pitch, roll].every(Number.isFinite)) return { state: previous, x: 0, y: 0 }
  if (!previous.calibrated) {
    const radians = Math.PI / 180
    const duration = Math.max(1, Math.min(50, elapsedMs))
    const next = {
      ...previous,
      calibrationElapsedMs: previous.calibrationElapsedMs + duration,
      pitchSin: previous.pitchSin + Math.sin(pitch * radians),
      pitchCos: previous.pitchCos + Math.cos(pitch * radians),
      rollSin: previous.rollSin + Math.sin(roll * radians),
      rollCos: previous.rollCos + Math.cos(roll * radians),
    }
    if (next.calibrationElapsedMs < 400) return { state: next, x: 0, y: 0 }
    const neutralX = Math.atan2(next.pitchSin, next.pitchCos) / radians
    const neutralY = Math.atan2(next.rollSin, next.rollCos) / radians
    return { state: { ...next, neutralX, neutralY, calibrated: true }, x: 0, y: 0 }
  }
  const alpha = 1 - Math.exp(-Math.min(100, Math.max(1, elapsedMs)) / 50)
  const filteredX = previous.filteredX * (1 - alpha) + angleDelta(pitch, previous.neutralX) * alpha
  const filteredY = previous.filteredY * (1 - alpha) + angleDelta(roll, previous.neutralY) * alpha
  const deadZone = (value: number) => Math.sign(value) * Math.max(0, Math.abs(value) - 0.65)
  const curve = (value: number) => Math.sign(value) * (Math.abs(value) * 1.05) / (1 + Math.abs(value) / 32)
  return {
    state: { ...previous, filteredX, filteredY },
    x: clamp(-curve(deadZone(filteredX)), -9, 9) || 0,
    y: clamp(curve(deadZone(filteredY)), -9, 9) || 0,
  }
}

export function resolveGestureTilt(translationX: number, translationY: number, maxTilt = 15) {
  'worklet'
  const safeMax = Math.max(0, Math.min(18, Number.isFinite(maxTilt) ? Math.abs(maxTilt) : 15))
  return {
    x: Math.max(-safeMax, Math.min(safeMax, -translationY * 0.08)),
    y: Math.max(-safeMax, Math.min(safeMax, translationX * 0.08)),
  }
}

export function composeBadgeTilt(sensorX: number, sensorY: number, gestureX: number, gestureY: number, maxTilt = 15) {
  const safeMax = clamp(Number.isFinite(maxTilt) ? Math.abs(maxTilt) : 15, 0, 18)
  return {
    x: clamp(sensorX + gestureX, -safeMax, safeMax),
    y: clamp(sensorY + gestureY, -safeMax, safeMax),
  }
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
