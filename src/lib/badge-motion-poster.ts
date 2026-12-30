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
