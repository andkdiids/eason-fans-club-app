export type PrescriptionLayout = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J'

export type PrescriptionPalette = Readonly<{
  id: string
  background: string
  secondary: string
  paper: string
  ink: string
  accent: string
}>

export type PrescriptionVisualInput = Readonly<{
  dateKey: string
  prescriptionId?: string | null
  songId?: string | null
  songTitle?: string | null
  lyricText?: string | null
}>

export type PrescriptionAccentBlock = Readonly<{
  x: number
  y: number
  width: number
  height: number
  color: 'secondary' | 'accent'
}>

export type PrescriptionVinyl = Readonly<{
  x: number
  y: number
  radiusScale: number
}>

export type PrescriptionVisualSpec = Readonly<{
  seed: number
  layout: PrescriptionLayout
  palette: PrescriptionPalette
  paperRotation: number
  paperX: number
  paperY: number
  accentBlocks: readonly PrescriptionAccentBlock[]
  vinyls: readonly PrescriptionVinyl[]
  starPositions: readonly Readonly<{ x: number; y: number; scale: number; rotation: number }>[]
}>

export const PRESCRIPTION_PALETTE: readonly PrescriptionPalette[] = [
  { id: 'cobalt-coral', background: '#1556B8', secondary: '#EF493B', paper: '#FFF4D8', ink: '#17202A', accent: '#F5C84C' },
  { id: 'warm-red', background: '#D83232', secondary: '#F2B93B', paper: '#FFF7E7', ink: '#27221F', accent: '#1659A8' },
  { id: 'mustard-blue', background: '#E5B83D', secondary: '#245EAA', paper: '#FFF8E8', ink: '#1E252B', accent: '#D94B39' },
  { id: 'forest-orange', background: '#236744', secondary: '#E9783F', paper: '#F4EBD4', ink: '#17221C', accent: '#F1C84A' },
  { id: 'burnt-purple', background: '#D96838', secondary: '#523B86', paper: '#FFF1DC', ink: '#241E27', accent: '#F2C54D' },
  { id: 'violet-paper', background: '#5946A1', secondary: '#E5524D', paper: '#FFF4D7', ink: '#20212B', accent: '#EEC94C' },
  { id: 'paper-cobalt', background: '#F1E8D0', secondary: '#194E9A', paper: '#FFFDF5', ink: '#1D2631', accent: '#E34D3A' },
  { id: 'charcoal-yellow', background: '#272A2E', secondary: '#E9B83C', paper: '#F4EEDC', ink: '#202328', accent: '#E45643' },
] as const

export const PRESCRIPTION_LAYOUTS: readonly PrescriptionLayout[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']

const COMPOSITIONS: Readonly<Record<PrescriptionLayout, readonly PrescriptionAccentBlock[]>> = {
  A: [{ x: -0.04, y: 0.22, width: 1.08, height: 0.14, color: 'secondary' }, { x: 0.82, y: 0.05, width: 0.12, height: 0.9, color: 'accent' }],
  B: [{ x: -0.04, y: 0.12, width: 0.62, height: 0.1, color: 'secondary' }, { x: 0.76, y: 0.28, width: 0.28, height: 0.1, color: 'accent' }, { x: -0.04, y: 0.75, width: 0.56, height: 0.1, color: 'accent' }],
  C: [{ x: 0.68, y: -0.04, width: 0.14, height: 0.52, color: 'accent' }, { x: -0.04, y: 0.48, width: 1.08, height: 0.13, color: 'secondary' }],
  D: [{ x: -0.04, y: 0.18, width: 0.32, height: 0.11, color: 'accent' }, { x: 0.7, y: 0.62, width: 0.34, height: 0.11, color: 'secondary' }, { x: 0.56, y: -0.03, width: 0.1, height: 0.3, color: 'secondary' }],
  E: [{ x: -0.04, y: 0.08, width: 1.08, height: 0.16, color: 'accent' }, { x: -0.04, y: 0.68, width: 0.46, height: 0.12, color: 'secondary' }],
  F: [{ x: -0.04, y: 0.31, width: 0.55, height: 0.12, color: 'secondary' }, { x: 0.72, y: 0.08, width: 0.12, height: 0.83, color: 'accent' }, { x: 0.54, y: 0.79, width: 0.5, height: 0.11, color: 'secondary' }],
  G: [{ x: -0.04, y: 0.54, width: 1.08, height: 0.12, color: 'secondary' }, { x: 0.08, y: -0.04, width: 0.12, height: 0.3, color: 'accent' }, { x: 0.82, y: 0.72, width: 0.22, height: 0.28, color: 'accent' }],
  H: [{ x: -0.04, y: 0.14, width: 0.32, height: 0.12, color: 'secondary' }, { x: 0.72, y: 0.39, width: 0.32, height: 0.12, color: 'accent' }, { x: 0.22, y: 0.82, width: 0.7, height: 0.1, color: 'secondary' }],
  I: [{ x: 0.84, y: -0.04, width: 0.12, height: 0.52, color: 'secondary' }, { x: -0.04, y: 0.76, width: 0.62, height: 0.12, color: 'accent' }, { x: -0.04, y: 0.37, width: 0.3, height: 0.1, color: 'secondary' }],
  J: [{ x: -0.04, y: 0.24, width: 1.08, height: 0.1, color: 'accent' }, { x: 0.14, y: 0.7, width: 0.12, height: 0.34, color: 'secondary' }, { x: 0.76, y: 0.58, width: 0.28, height: 0.12, color: 'secondary' }],
}

function hashIdentity(value: string) {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function createPrescriptionSeed(input: PrescriptionVisualInput) {
  const contentIdentity = input.songTitle || input.songId || 'no-song'
  return hashIdentity(['daily-rx', input.dateKey, contentIdentity].join('|'))
}

export function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state += 0x6D2B79F5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export function resolvePrescriptionVisual(input: PrescriptionVisualInput, forcedLayout?: PrescriptionLayout): PrescriptionVisualSpec {
  const seed = createPrescriptionSeed(input)
  const paletteRandom = seededRandom(seed)
  const layoutRandom = seededRandom(seed ^ 0x6d2b79f5)
  const variation = seededRandom(seed ^ 0x9e3779b9)
  const palette = PRESCRIPTION_PALETTE[Math.floor(paletteRandom() * PRESCRIPTION_PALETTE.length)]!
  const layout = forcedLayout || PRESCRIPTION_LAYOUTS[Math.floor(layoutRandom() * PRESCRIPTION_LAYOUTS.length)]!
  const vinylCount = variation() < 0.24 ? 2 : 1
  const vinyls = Array.from({ length: vinylCount }, (_, index) => {
    const side = variation()
    const x = index === 0 ? 0.66 + side * 0.34 : 0.02 + side * 0.18
    const y = index === 0 ? 0.46 + variation() * 0.4 : 0.1 + variation() * 0.75
    return { x, y, radiusScale: index === 0 ? 0.88 + variation() * 0.22 : 0.32 + variation() * 0.18 }
  })
  const baseBlocks = COMPOSITIONS[layout]
  const accentBlocks = baseBlocks.map((block) => ({
    ...block,
    x: block.x + (variation() - 0.5) * 0.035,
    y: block.y + (variation() - 0.5) * 0.03,
    width: block.width * (0.94 + variation() * 0.12),
    height: block.height * (0.9 + variation() * 0.2),
  }))
  const starCount = 2 + Math.floor(variation() * 3)
  const starAnchors = [{ x: 230, y: 346 }, { x: 854, y: 366 }, { x: 230, y: 1330 }, { x: 846, y: 1360 }] as const
  const starOrder = [0, 1, 2, 3]
  for (let index = starOrder.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(variation() * (index + 1))
    ;[starOrder[index], starOrder[swapIndex]] = [starOrder[swapIndex]!, starOrder[index]!]
  }
  const starPositions = Array.from({ length: starCount }, (_, index) => ({
    x: starAnchors[starOrder[index % starOrder.length]!]!.x + (variation() - 0.5) * 22,
    y: starAnchors[starOrder[index % starOrder.length]!]!.y + (variation() - 0.5) * 24,
    scale: 0.72 + variation() * 0.56,
    rotation: -12 + variation() * 24,
  }))
  return {
    seed,
    layout,
    palette,
    paperRotation: -3.2 + variation() * 6.4,
    paperX: 70 + variation() * 44,
    paperY: 78 + variation() * 42,
    accentBlocks,
    vinyls,
    starPositions,
  }
}
