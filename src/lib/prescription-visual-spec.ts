export type PrescriptionLayout = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'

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

export type PrescriptionVisualSpec = Readonly<{
  seed: number
  layout: PrescriptionLayout
  palette: PrescriptionPalette
  paperRotation: number
  stripeVariant: number
  vinylX: number
  vinylY: number
  starPositions: readonly Readonly<{ x: number; y: number; scale: number; rotation: number }>[]
  scribbleOffsets: readonly number[]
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

const LAYOUTS: readonly PrescriptionLayout[] = ['A', 'B', 'C', 'D', 'E', 'F']

export function createPrescriptionSeed(input: PrescriptionVisualInput) {
  const contentIdentity = input.songTitle || input.songId || 'no-song'
  const identity = ['daily-rx', input.dateKey, contentIdentity].join('|')
  let hash = 2166136261
  for (let index = 0; index < identity.length; index += 1) {
    hash ^= identity.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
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
  const random = seededRandom(seed)
  const palette = PRESCRIPTION_PALETTE[Math.floor(random() * PRESCRIPTION_PALETTE.length)]!
  const layout = forcedLayout || LAYOUTS[Math.floor(random() * LAYOUTS.length)]!
  const starCount = 2 + Math.floor(random() * 3)
  const starPositions = Array.from({ length: starCount }, (_, index) => ({
    x: (index % 2 ? 0.9 : 0.1) + (random() - 0.5) * 0.07,
    y: [0.13, 0.24, 0.82, 0.91, 0.16][index % 5]! + (random() - 0.5) * 0.045,
    scale: 0.72 + random() * 0.56,
    rotation: -12 + random() * 24,
  }))
  const scribbleOffsets = Array.from({ length: 7 }, () => -8 + random() * 16)
  return {
    seed,
    layout,
    palette,
    paperRotation: -3.5 + random() * 7,
    stripeVariant: Math.floor(random() * 4),
    vinylX: layout === 'B' ? 0.66 + random() * 0.16 : layout === 'E' ? 0.78 + random() * 0.16 : 0.9 + random() * 0.08,
    vinylY: layout === 'B' ? 0.42 + random() * 0.18 : layout === 'E' ? 0.5 + random() * 0.2 : 0.58 + random() * 0.22,
    starPositions,
    scribbleOffsets,
  }
}
