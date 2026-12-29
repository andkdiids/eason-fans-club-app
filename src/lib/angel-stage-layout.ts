export type RackRect = { x: number; y: number; width: number; height: number }
export type RackGeometry = { root: RackRect; list: RackRect; rack: RackRect }
const intersect = (a: RackRect, b: RackRect): RackRect => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y)
  return { x, y, width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x), height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y) }
}
export function rackUiTranslation(measuredOffset: number, nativeOffset: number, full: boolean): number {
  'worklet'
  return full ? 0 : measuredOffset - nativeOffset
}
export function moveRackWithScroll(geometry: RackGeometry, delta: number): RackGeometry {
  if (!Number.isFinite(delta) || delta === 0) return geometry
  return { ...geometry, rack: { ...geometry.rack, y: geometry.rack.y - delta } }
}
/** A rack-origin vertical pan requests only the native list offset. The
 * original pointer translation is stable even when the overlay itself moves. */
export function rackDragOffset(start: number, translation: number, max: number): number | null {
  if (![start, translation, max].every(Number.isFinite) || max < 0) return null
  return Math.max(0, Math.min(max, start - translation))
}
export type RackPanEvent = { type:'rack-pan'; phase:'begin'|'move'|'end'; id:number; translation:number }
export function parseRackPanEvent(value: unknown): RackPanEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const e = value as Record<string,unknown>
  if (e.type !== 'rack-pan' || !['begin','move','end'].includes(String(e.phase)) || typeof e.id !== 'number' || !Number.isSafeInteger(e.id) || e.id < 1 || e.id > 2147483647 || typeof e.translation !== 'number' || !Number.isFinite(e.translation) || Math.abs(e.translation)>4096 || (e.phase !== 'move' && e.translation !== 0)) return null
  return e as RackPanEvent
}
export function rackPlacement(geometry: RackGeometry, full: boolean, frozen?: RackRect) {
  const { root, list, rack } = geometry
  const clip = intersect(intersect(rack, list), root)
  const visible = clip.width > 0 && clip.height > 0
  const target = frozen ?? rack
  const fullRack = { ...target, x: Math.max(0, Math.min(root.width - target.width, target.x)), y: Math.max(list.y, Math.min(root.height - target.height, target.y)) }
  const outer = full ? root : visible ? clip : { x: 0, y: 0, width: 1, height: 1 }
  // The idle document is rack-local and constant. The native wrapper alone moves
  // with scroll. The full draw uses the fixed root canvas for optics/receipt.
  const inner = full ? { x: 0, y: 0, width: root.width, height: root.height }
    : { x: rack.x - outer.x, y: rack.y - outer.y, width: root.width, height: root.height }
  const display = full ? fullRack : { ...rack, x: 0, y: 0 }
  const viewport = { left: display.x, top: display.y, width: display.width, height: display.height, viewWidth: root.width, viewHeight: root.height, phoneWidth: root.width }
  return { outer, inner, viewport, visible, fullRack }
}
