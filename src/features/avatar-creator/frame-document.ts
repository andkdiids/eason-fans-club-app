export const FRAME_CANVAS_SIZE = 1024
/** A new editor preset, expressed exclusively in the existing V1 placement coordinates. */
export const EDITOR_FRAME_PLACEMENT = Object.freeze({ avatarScale: 0.8, avatarOffsetX: 0, avatarOffsetY: 0, frameScale: 1 })
export type FrameLayer = { id: string; assetId: string; kind: 'BODY' | 'DECORATION'; name: string; x: number; y: number; scale: number; rotation: number; opacity: number; visible: boolean; locked: boolean }
export type FrameDocument = { tool: 'avatar-frame'; version: 1; mode: 'AUTO_CROP' | 'FREE_PNG'; ringThickness: number; cropEnabled: boolean; layers: FrameLayer[] }
export function emptyFrameDocument(): FrameDocument { return { tool: 'avatar-frame', version: 1, mode: 'FREE_PNG', ringThickness: 80, cropEnabled: false, layers: [] } }
const finite = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const identifier = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,191}$/.test(v)
/** Only asset IDs are persisted. The caller must independently enforce ownership on every reference. */
export function parseFrameDocument(value: unknown): FrameDocument | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const d = value as Record<string, unknown>
  if (d.tool !== 'avatar-frame' || d.version !== 1 || !['AUTO_CROP','FREE_PNG'].includes(String(d.mode)) || !finite(d.ringThickness, 1, 102.4) || !Array.isArray(d.layers) || d.layers.length > 256) return null
  if (d.cropEnabled !== undefined && typeof d.cropEnabled !== 'boolean') return null
  const layers: FrameLayer[] = []; const ids = new Set<string>()
  for (const raw of d.layers) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const l = raw as Record<string, unknown>
    if (!identifier(l.id) || ids.has(l.id) || !identifier(l.assetId) || !['BODY','DECORATION'].includes(String(l.kind)) || typeof l.name !== 'string' || l.name.length > 120 || !finite(l.x,-4096,5120) || !finite(l.y,-4096,5120) || !finite(l.scale,0.01,16) || !finite(l.rotation,-36000,36000) || !finite(l.opacity,0,1) || typeof l.visible !== 'boolean' || typeof l.locked !== 'boolean') return null
    ids.add(l.id)
    layers.push({ id:l.id, assetId:l.assetId, kind:l.kind as FrameLayer['kind'], name:l.name, x:l.x, y:l.y, scale:l.scale, rotation:l.rotation, opacity:l.opacity, visible:l.visible, locked:l.locked })
  }
  if (layers.filter(l=>l.kind==='BODY').length>1) return null
  return { tool:'avatar-frame', version:1, mode:d.mode as FrameDocument['mode'], ringThickness:d.ringThickness, cropEnabled:typeof d.cropEnabled==='boolean'?d.cropEnabled:d.mode==='AUTO_CROP', layers }
}
