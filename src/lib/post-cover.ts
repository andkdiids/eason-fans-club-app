import { env } from '@/src/config/env'
import { livePhotoId, livePhotoUrl } from './live-media'
import { resolveMediaUrl } from './media-url'

const videoFile = /\.(?:mp4|mov|m4v|webm|avi|mkv|mpeg|m3u8)(?:[?#]|$)/i
const dynamicEndpoint = /\/api\/media\/(?:live-photo|post-video)\/[^/?#]+\/video(?:[/?#]|$)/i
const protectedPath = /^\/api\/media\/(live-photo|post-video)\/([a-zA-Z0-9_-]{8,64})\/cover$/

export function protectedPostCover(value: string | null | undefined, base = env.apiBaseUrl) {
  if (!value || !base) return null
  try {
    const api = new URL(base)
    const url = new URL(value, api)
    const officialAlias = api.origin === 'https://ecfc.fans' && url.origin === 'https://www.ecfc.fans'
    if ((url.origin !== api.origin && !officialAlias) || url.username || url.password || url.search || url.hash) return null
    const match = protectedPath.exec(url.pathname)
    return match ? { kind: match[1], id: match[2], url: new URL(url.pathname, api).toString() } : null
  } catch { return null }
}

/** Ordinary video playback uses the authoritative protected cover identity,
 * never an unrelated video URL supplied by an untrusted response. */
export function ordinaryPostVideoUrl(cover: string | null | undefined, base=env.apiBaseUrl) {
  const ref=protectedPostCover(cover,base)
  if(!ref||ref.kind!=='post-video'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(ref.id))return null
  return new URL('/api/media/post-video/'+ref.id+'/video',ref.url).toString()
}

export function staticPostCover(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const raw = value.trim()
  if (/^(?:blob|file|content|data|javascript):/i.test(raw) || raw.startsWith('//') || videoFile.test(raw) || dynamicEndpoint.test(raw)) return null
  const live = livePhotoId(raw)
  if (live && raw.startsWith('[[')) return livePhotoUrl(live, 'cover')
  try {
    const url = new URL(raw, 'https://ecfc.fans')
    const pathname = decodeURIComponent(url.pathname)
    if ((!raw.startsWith('/') && !/^https?:\/\//i.test(raw) && !/^[^:/?#]+(?:[/?#]|$)/.test(raw)) || url.username || url.password || videoFile.test(pathname) || dynamicEndpoint.test(pathname)) return null
    if (protectedPath.test(pathname) && !protectedPostCover(raw)) return null
    return raw
  } catch { return null }
}

export function postMediaCover(row: Record<string, unknown>) {
  const primary = staticPostCover(row.url)
  const thumb = staticPostCover(row.thumbnail)
  const guarded = protectedPostCover(primary)
  const guardedThumb = protectedPostCover(thumb)
  const type = String(row.type || 'IMAGE').toUpperCase()
  const live = type === 'LIVE_PHOTO' || guarded?.kind === 'live-photo' || guardedThumb?.kind === 'live-photo'
  const video = !live && (type === 'VIDEO' || guarded?.kind === 'post-video' || guardedThumb?.kind === 'post-video' || typeof row.url === 'string' && videoFile.test(row.url))
  // Protected worker cover is already the authoritative custom/automatic static frame.
  const covers = guarded?.kind === 'post-video' ? [primary] : guardedThumb?.kind === 'post-video' ? [thumb] : live ? [primary, thumb] : video ? [thumb, primary] : [thumb, primary]
  const identity = guarded || guardedThumb
  const candidates = [...new Set(covers.filter((url): url is string => {
    if (!url) return false
    const reference = protectedPostCover(url)
    return !reference || !identity || (reference.id === identity.id && reference.kind === identity.kind)
  }))]
  return { candidates, isVideo: video, isLive: live }
}

// Randomized process namespace plus the existing account generation isolates native image
// caches without putting user identity, token, or credentials into the URL.
const processScope = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
export function scopedPostCoverSource(raw: string | null, generation: number, token: string | null, mediaHeaders: Record<string, string>, scope = processScope) {
  const safe = staticPostCover(raw)
  const uri = resolveMediaUrl(safe)
  if (!uri) return null
  const protectedCover = protectedPostCover(safe)
  if (!protectedCover) return { uri }
  const url = new URL(protectedCover.url)
  url.searchParams.set('ecfcNativeCoverScope', scope + '-' + generation)
  return { uri: url.toString(), headers: { ...mediaHeaders, ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Cache-Control': 'no-store' }, cache: 'reload' as const }
}
