export type Disc = {
  rarity?:string
  id: string
  title: string
  type: string
  image?: string
  badgeId?: string
  owned?: boolean
  motion?: boolean
  tier?: string
  serial?: string
  audioAvailable: boolean
  order: number
  color: string
  album?: string
  song?: string
  description?: string
  probability?: number
  hidden: boolean
  background?: string
  spine?: string
  playbackPrizeId: string
}
export type Shelf = {
  theme?:Record<string,unknown>
  prizes: Disc[]
  cabinet: Disc[]
  background: string
  accent: string
  label: string
  light: string
  artwork?: string
  timings: ReturnType<typeof cdTimings>
  idleInterval?: number
  density: number
}
function obj(x: unknown): Record<string, unknown> {
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {}
}
function str(x: unknown) {
  return typeof x === 'string' && x.trim() ? x : undefined
}
function hex(x: unknown, fallback: string) {
  return typeof x === 'string' && /^#[a-f0-9]{6}$/i.test(x) ? x : fallback
}
const tiers = { white: '#f8e9d6', blue: '#83d5ff', purple: '#ca9dff', gold: '#ffd17d' }
function discs(rows: unknown, theme: Record<string, unknown>): Disc[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((row): Disc[] => {
    const p = obj(row),
      sleeve = obj(p.sleeve)
    const id = str(p.id),
      title = str(p.title),
      type = str(p.type)
    if (!id || !title || !type) return []
    const tier = p.isHiddenBadge ? 'gold' : str(p.rarity) || str(sleeve.rarity) || 'white'
    const color = hex(obj(obj(theme.tiers)[tier]).color, tiers[tier as keyof typeof tiers] || tiers.white)
    return [
      {
        id,
        title,
        type,
        color,
        rarity:tier,
        tier: ({ white: '白', blue: '蓝', purple: '紫', gold: '金' } as Record<string, string>)[tier],
        serial: typeof p.serialNumber === 'number' ? '#' + p.serialNumber : undefined,
        hidden: p.isHiddenBadge === true,
        badgeId: str(p.badgeId),
        owned: typeof p.owned === 'boolean' ? p.owned : undefined,
        image: str(p.image),
        motion: p.motion === true,
        audioAvailable: p.audioAvailable === true && type === 'BADGE',
        playbackPrizeId: str(p.playbackPrizeId) || id,
        order: typeof sleeve.order === 'number' ? sleeve.order : 0,
        album: str(sleeve.album),
        song: str(sleeve.song),
        background: str(sleeve.background),
        spine: str(sleeve.spine),
        description: str(p.description),
        probability: typeof p.probability === 'number' ? p.probability : undefined,
      },
    ]
  })
}
export function parseShelf(source: Record<string, unknown>): Shelf | undefined {
  const shelf = obj(source.cdShelf),
    theme = obj(shelf.theme)
  if (!Array.isArray(shelf.prizes)) return undefined
  return {
    theme,
    idleInterval: typeof theme.idleInterval === "number" ? Math.min(15000,Math.max(2200,theme.idleInterval)) : 3600,
    timings: cdTimings(theme),
    prizes: discs(shelf.prizes, theme).sort((a, b) => a.order - b.order),
    cabinet: discs(source.cdCabinet, theme),
    background: hex(theme.background, '#241819'),
    accent: hex(theme.accent, '#e8b276'),
    light: hex(theme.light, '#ffc288'),
    label: str(theme.label) || '本期唱片池',
    artwork: str(theme.backgroundImage),
    density: typeof theme.density === 'number' ? Math.max(1, Math.min(9, theme.density)) : 5,
  }
}
export function parseClip(response: unknown, now: number) {
  const envelope = obj(response),
    p = obj(envelope.preview)
  const { clipId, revision, songId, durationMs, expiresAtMs, streamPath, title, artist } = p
  if (
    envelope.ok !== true ||
    ![clipId, revision, songId].every((x) => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x)) ||
    typeof durationMs !== 'number' ||
    !Number.isSafeInteger(durationMs) ||
    durationMs < 1 ||
    durationMs > 60000 ||
    typeof expiresAtMs !== 'number' ||
    !Number.isSafeInteger(expiresAtMs) ||
    expiresAtMs <= now ||
    !str(title) ||
    !str(artist) ||
    streamPath !== '/api/angel-gift/cd-preview/' + clipId + '/audio?revision=' + revision
  )
    return null
  return { streamPath, durationMs, expiresAtMs, title: String(title), artist: String(artist) }
}

function cdTimings(t: Record<string, unknown>) {
  const ms = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10000 ? v : fallback
  const extra = (key: string, n: number) => ms(obj(obj(t.tiers)[key]).extraMs, n)
  return {
    flip: ms(t.flipMs, 800),
    extract: ms(t.extractMs, 700),
    charge: ms(t.chargeMs, 700),
    open: ms(t.openMs, 700),
    launch: ms(t.launchMs, 800),
    settle: ms(t.settleMs, 300),
    goldHold: ms(t.goldHoldMs, 870),
    extra: {
      white: extra('white', 0),
      blue: extra('blue', 0),
      purple: extra('purple', 100),
      gold: extra('gold', 200),
    },
  }
}
export function motionAsset(value: unknown) {
  const { url, displayBytes } = obj(value)
  if (
    typeof url !== 'string' ||
    typeof displayBytes !== 'number' ||
    !Number.isSafeInteger(displayBytes) ||
    displayBytes < 1 ||
    displayBytes >= 7000000
  )
    return
  try {
    const media = new URL(url)
    if (
      !['https://media.ecfc.fans', 'https://ecfc.fans'].includes(media.origin) ||
      media.username ||
      media.password ||
      media.search ||
      media.hash
    )
      return
    if (
      /^\/(media\/)?badges\/motion\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\/){2}display\.gif$/.test(
        media.pathname,
      )
    )
      return media.href
  } catch {
    return
  }
}

export function createDiscGesture() {
  let held = 0
  let moving = false
  return {
    start(time: number) {
      held = time
      moving = false
    },
    begin(time: number, dx: number, dy: number) {
      if (time - held < 285 || Math.hypot(dx, dy) < 6) return false
      moving = true
      return true
    },
    active: () => moving,
  }
}

export function discInDeck(item: Disc, loaded?: Disc) {
  return (
    !!loaded &&
    (item.playbackPrizeId === loaded.playbackPrizeId || (!!item.badgeId && item.badgeId === loaded.badgeId))
  )
}
