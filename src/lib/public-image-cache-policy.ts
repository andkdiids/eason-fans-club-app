export type PublicImageCacheClass = 'avatar' | 'browse'
const family = /^[a-zA-Z0-9-]{8,64}$/
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export function publicImageCacheName(uri: string, kind: PublicImageCacheClass) {
  try {
    const u = new URL(uri)
    if (u.origin !== 'https://media.ecfc.fans' || u.username || u.password || u.search || u.hash || u.href !== uri) return null
    const parts = u.pathname.split('/')
    if (parts.length !== 6 || parts[0] !== '' || parts[1] !== 'media' || parts[2] !== (kind === 'avatar' ? 'avatars' : 'content') || !family.test(parts[3]) || !uuid.test(parts[4])) return null
    const allowed = kind === 'avatar' ? /^(?:source|avatar-sm|avatar-md)\.webp$/ : /^(?:source|thumb-sm|thumb-md|card|large)\.webp$/
    if (!allowed.test(parts[5])) return null
    return `${parts[3]}_${parts[4]}_${parts[5]}`
  } catch { return null }
}
export const IMAGE_CACHE_AGE_MS = 24 * 60 * 60 * 1000
export function canStorePublicImage(cacheControl: string, mime: string) {
  // Explicitly honor the original server policy. No private, restricted, signed,
  // mutable, or no-cache responses are persisted in shared device storage.
  if (!/^image\/webp(?:;|$)/i.test(mime) || /(?:private|no-store|no-cache)/i.test(cacheControl) || !/(?:^|,)\s*public(?:,|$)/i.test(cacheControl)) return false
  const age = /(?:^|,)\s*max-age\s*=\s*(\d+)/i.exec(cacheControl)
  return Boolean(age && Number(age[1]) >= IMAGE_CACHE_AGE_MS / 1000)
}
export const isManagedCacheFile = (file: string) => /^[a-zA-Z0-9-]{8,64}_[a-f0-9-]{36}_(?:source|avatar-sm|avatar-md|thumb-sm|thumb-md|card|large)\.webp$/i.test(file)
