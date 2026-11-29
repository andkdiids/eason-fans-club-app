import { env } from '@/src/config/env'

const idPattern = /^[a-zA-Z0-9_-]{8,64}$/

export function livePhotoId(value: string | null | undefined, baseUrl = env.apiBaseUrl) {
  if (!value || !baseUrl) return null
  const marker = /^\[\[live-photo:([a-zA-Z0-9_-]{8,64})\]\]$/.exec(value)
  if (marker) return marker[1]
  try {
    const base = new URL(baseUrl)
    const url = new URL(value, base)
    const officialAlias = base.origin === 'https://ecfc.fans' && url.origin === 'https://www.ecfc.fans'
    if ((url.origin !== base.origin && !officialAlias) || url.username || url.password || url.search || url.hash) return null
    const match = /^\/api\/media\/live-photo\/([a-zA-Z0-9_-]{8,64})\/(?:cover|video)$/.exec(url.pathname)
    return match && idPattern.test(match[1]) ? match[1] : null
  } catch {
    return null
  }
}

export function livePhotoUrl(id: string, kind: 'cover' | 'video', baseUrl = env.apiBaseUrl) {
  if (!baseUrl || !idPattern.test(id)) return null
  return new URL(`/api/media/live-photo/${id}/${kind}`, baseUrl).toString()
}

export function livePhotoMarker(id: string) {
  if (!idPattern.test(id)) throw new Error('Invalid live photo identifier')
  return `[[live-photo:${id}]]`
}
