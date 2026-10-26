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

export type BadgeMotionState = { neutralX: number; neutralY: number; filteredX: number; filteredY: number; calibrated: boolean }
export const INITIAL_BADGE_MOTION: BadgeMotionState = { neutralX: 0, neutralY: 0, filteredX: 0, filteredY: 0, calibrated: false }
const angleDelta = (value: number, neutral: number) => ((value - neutral + 540) % 360) - 180

/** Portrait axes, calibrated to the current hand-held posture, never absolute flat. */
export function filterBadgeMotion(previous: BadgeMotionState, beta: number, gamma: number, orientation = 0, elapsedMs = 16) {
  const pitch = orientation === 90 ? gamma : orientation === -90 ? -gamma : orientation === 180 ? -beta : beta
  const roll = orientation === 90 ? -beta : orientation === -90 ? beta : orientation === 180 ? -gamma : gamma
  if (![pitch, roll].every(Number.isFinite)) return { state: previous, x: 0, y: 0 }
  if (!previous.calibrated) return { state: { neutralX: pitch, neutralY: roll, filteredX: 0, filteredY: 0, calibrated: true }, x: 0, y: 0 }
  const alpha = 1 - Math.exp(-Math.min(100, Math.max(1, elapsedMs)) / 80)
  const filteredX = previous.filteredX * (1 - alpha) + angleDelta(pitch, previous.neutralX) * alpha
  const filteredY = previous.filteredY * (1 - alpha) + angleDelta(roll, previous.neutralY) * alpha
  const deadZone = (value: number) => Math.sign(value) * Math.max(0, Math.abs(value) - 1.5)
  return {
    state: { ...previous, filteredX, filteredY },
    x: Math.max(-6, Math.min(6, -deadZone(filteredX) * 0.42)) || 0,
    y: Math.max(-8, Math.min(8, deadZone(filteredY) * 0.5)) || 0,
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
  { stars: 72, arms: 3, nebula: true, foil: true },
  { stars: 42, arms: 2, nebula: true, foil: true },
  { stars: 24, arms: 2, nebula: false, foil: false },
] as const

// Generated once, shared by every frame. Each arm is transformed as one batch.
export const GALAXY_STAR_ARMS = [0, 1, 2].map((arm) => Array.from({ length: 24 }, (_, index) => {
  const radius = 20 + index * 4.4
  const angle = arm * Math.PI * 2 / 3 + index * 0.31
  return { x: 160 + Math.cos(angle) * radius, y: 146 + Math.sin(angle) * radius * 0.7 }
}))
