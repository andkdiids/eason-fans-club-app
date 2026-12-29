export function isPrivateReviewMediaCandidate(uri?: string | null): boolean {
  if (!uri) return false
  try {
    const path = new URL(uri, 'https://invalid.local').pathname
    return path.startsWith('/api/studio/frame-assets/') || /^\/api\/studio\/projects\/[^/]+\/thumbnail(?:\/|$)/.test(path)
  } catch {
    return false
  }
}

const frame = /^\/api\/studio\/frame-assets\/([A-Za-z0-9_-]{1,191})$/
const thumbnail = /^\/api\/studio\/projects\/([A-Za-z0-9_-]{1,191})\/thumbnail$/

/** No URL from arbitrary post body may receive a bearer or beta credential. */
export function protectedReviewImageUrl(uri: string | undefined, base: string | null, mediaId: string | undefined): string | null {
  if (!uri || !base || !mediaId) return null
  try {
    const origin = new URL(base)
    const value = new URL(uri, origin.origin)
    if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password
      || value.origin !== origin.origin || value.username || value.password || value.hash) return null
    const asset = frame.exec(value.pathname)
    if (asset) return !value.search && asset[1] === mediaId ? value.toString() : null
    const thumb = thumbnail.exec(value.pathname)
    if (thumb && mediaId === thumb[1] + ':thumbnail' && /^\?v=[a-f0-9]{64}$/.test(value.search)) return value.toString()
    return null
  } catch { return null }
}

export function isReviewImageBytes(bytes: Uint8Array, mime: string): boolean {
  if (mime === 'image/png') return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((value,index) => bytes[index] === value)
  if (mime === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
  if (mime === 'image/webp') return bytes.length >= 12 && [82,73,70,70].every((value,index) => bytes[index] === value) && [87,69,66,80].every((value,index) => bytes[index+8] === value)
  return false
}
