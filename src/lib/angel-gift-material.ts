export function angelMaterialSeed(id: string) {
  let hash = 2166136261
  for (let index = 0; index < id.length; index += 1) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619)
  return hash >>> 0
}

export function badgeFoilStyle(id: string, rarity: string, owned: boolean, dark = false) {
  const seed = angelMaterialSeed(id)
  const metal = rarity === 'LEGENDARY' ? ['#9E8050', '#E0C896', '#79644B']
    : rarity === 'EPIC' ? ['#9D9182', '#D8C8AD', '#847D94'] : ['#87999D', '#D4DEE0', '#77878C']
  return {
    seed, angle: (seed % 110) - 55, highlightX: 0.18 + ((seed >>> 8) % 60) / 100,
    grainSeed: seed ^ 0x9e3779b9,
    metal: owned ? metal : ['#797D7C', '#A3A7A2', '#686F6F'],
    paper: dark ? '#242B2C' : '#ECEDE5',
    foil: rarity === 'LEGENDARY' ? ['#B3A16C', '#9AABB9', '#B69B8E']
      : rarity === 'EPIC' ? ['#ADA395', '#A2A5BE', '#B4A0A9'] : ['#95ABB0', '#ACB9AC', '#A9AFC0'],
    intensity: owned ? 0.13 : 0.035,
    specular: rarity === 'LEGENDARY' ? '#F4E4BD' : rarity === 'EPIC' ? '#EAE5D5' : '#DCE9E9',
    specularOpacity: rarity === 'LEGENDARY' ? 0.18 : rarity === 'EPIC' ? 0.15 : 0.12,
    delay: 5 + (seed % 7000) / 1000,
  }
}

export type BadgeMotionState = {
  neutralX: number; neutralY: number; filteredX: number; filteredY: number; calibrated: boolean
  calibrationElapsedMs: number; pitchSin: number; pitchCos: number; rollSin: number; rollCos: number
}
export const INITIAL_BADGE_MOTION: BadgeMotionState = { neutralX: 0, neutralY: 0, filteredX: 0, filteredY: 0, calibrated: false, calibrationElapsedMs: 0, pitchSin: 0, pitchCos: 0, rollSin: 0, rollCos: 0 }
const angleDelta = (value: number, neutral: number) => ((value - neutral + 540) % 360) - 180

/** Convert DeviceMotion's beta/gamma body axes into the displayed card axes. */
export function mapDeviceMotionAxes(beta: number, gamma: number, orientation: number) {
  if (orientation === 90) return { pitch: gamma, roll: -beta }
  if (orientation === -90) return { pitch: -gamma, roll: beta }
  if (orientation === 180) return { pitch: -beta, roll: -gamma }
  return { pitch: beta, roll: gamma }
}

/** Calibrates a hand-held posture for 400 ms before applying gentle 2.5D tilt. */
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
  const alpha = 1 - Math.exp(-Math.min(100, Math.max(1, elapsedMs)) / 80)
  const filteredX = previous.filteredX * (1 - alpha) + angleDelta(pitch, previous.neutralX) * alpha
  const filteredY = previous.filteredY * (1 - alpha) + angleDelta(roll, previous.neutralY) * alpha
  const deadZone = (value: number) => Math.sign(value) * Math.max(0, Math.abs(value) - 0.35)
  const curve = (value: number) => Math.sign(value) * (Math.abs(value) * 0.48) / (1 + Math.abs(value) / 28)
  return {
    state: { ...previous, filteredX, filteredY },
    x: Math.max(-8, Math.min(8, -curve(deadZone(filteredX)))) || 0,
    y: Math.max(-8, Math.min(8, curve(deadZone(filteredY)))) || 0,
  }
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

function makeGalaxyStarLayer(layer: number) {
  let state = (0x51ed270b ^ Math.imul(layer + 1, 0x9e3779b9)) >>> 0
  const random = () => {
    state = (Math.imul(state ^ (state >>> 15), 1 | state) + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 7), 61 | value) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  return Array.from({ length: 40 }, (_, index) => {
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
// Generated once, shared by every frame. Each arm is transformed as one batch.
export const GALAXY_STAR_ARMS = [0, 1, 2].map((arm) => Array.from({ length: 24 }, (_, index) => {
  const radius = 20 + index * 4.4
  const angle = arm * Math.PI * 2 / 3 + index * 0.31
  return { x: 160 + Math.cos(angle) * radius, y: 102 + Math.sin(angle) * radius * 0.7 }
}))
