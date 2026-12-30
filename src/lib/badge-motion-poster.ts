/** A generated WebP poster only identifies a possible published motion asset.
 * Never derive the GIF path from the poster: resolve it via the guarded API.
 */
export function isBadgeMotionPoster(imageUrl: string | null | undefined): boolean {
  if (!imageUrl || imageUrl.startsWith('//')) return false
  try {
    const uri = new URL(imageUrl, 'https://ecfc.fans')
    if (!['https://media.ecfc.fans', 'https://ecfc.fans', 'https://www.ecfc.fans'].includes(uri.origin) || uri.username || uri.password || uri.search || uri.hash) return false
    return /^\/(?:media\/)?badges\/motion-posters\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.webp$/.test(uri.pathname)
  } catch {
    return false
  }
}

/** A legacy direct GIF is allowed only if it is already a published first-party
 * badge icon. It is not a way to resolve a generated poster or private source.
 */
export function publicDirectBadgeGif(imageUrl: string | null | undefined): string | undefined {
  if (!imageUrl || imageUrl.startsWith('//')) return
  try {
    const uri = new URL(imageUrl, 'https://ecfc.fans')
    if (!['https://media.ecfc.fans', 'https://ecfc.fans', 'https://www.ecfc.fans'].includes(uri.origin) || uri.username || uri.password || uri.search || uri.hash) return
    const path = uri.pathname.replace(/^\/media\//, '/')
    if (!/^\/badges\/(?:[a-zA-Z0-9_-]{1,96}\/){0,2}[a-zA-Z0-9_-]{1,128}\.gif$/i.test(path)) return
    if (/(?:^|\/)(?:motion|motion-posters|raw|ready|private)(?:\/|$)/i.test(path) || /\/original\.gif$/i.test(path)) return
    return uri.href
  } catch {
    return
  }
}
