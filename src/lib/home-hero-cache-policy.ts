const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}'
const sourcePattern = new RegExp(`^/media/page-visuals/(home-[0-9]{1,3}-(?:mobile|desktop))/optimized/(${uuid})(?:/hero\\.webp|\\.(gif|apng|webp|png|jpg|jpeg))$`, 'i')
export const HERO_MAX_FILE_BYTES = 12 * 1024 * 1024
export const HERO_MAX_CACHE_BYTES = 48 * 1024 * 1024
export const HERO_MAX_CACHE_FILES = 12
export const HERO_CACHE_AGE_MS = 7 * 86400_000

/** Opt in only public, immutable, official home images; not generic URLs or signed/private media. */
export function publicHeroCacheName(source: string): string | null {
  try {
    const u = new URL(source)
    if (u.origin !== 'https://media.ecfc.fans' || u.search || u.hash || u.username || u.password) return null
    const m = u.pathname.match(sourcePattern)
    if (!m) return null
    return `${m[1]}_${m[2]}_${m[3] ? 'asset.'+m[3] : 'hero.webp'}`.toLowerCase()
  } catch { return null }
}
export function validHeroImageHeader(bytes: Uint8Array) {
  const text = (start:number,len:number)=>String.fromCharCode(...bytes.subarray(start,start+len))
  return bytes.length >= 12 && (
    text(0,6)==='GIF87a' || text(0,6)==='GIF89a' ||
    text(0,4)==='RIFF' && text(8,4)==='WEBP' ||
    bytes[0]===137 && text(1,3)==='PNG' && bytes[4]===13 && bytes[5]===10 && bytes[6]===26 && bytes[7]===10 ||
    bytes[0]===255 && bytes[1]===216 && bytes[2]===255
  )
}
