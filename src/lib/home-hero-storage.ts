import { File, Paths } from 'expo-file-system'
import { getCachedGlobalHomeHeroSlides, normalizeGlobalHomeHeroSlides, rememberGlobalHomeHeroSlides } from '@/src/lib/home-hero'

const cacheFile = new File(Paths.document, 'home-hero-cache-v1.json')
const MANIFEST_MAX_AGE_MS=24*60*60_000

/** Read the tiny public slide manifest before Home becomes visible on a process cold start. */
export async function hydrateGlobalHomeHeroCache() {
  const current = getCachedGlobalHomeHeroSlides()
  if (current.length || !cacheFile.exists) return current
  try {
    const manifest=JSON.parse(await cacheFile.text())
    if(typeof manifest?.checkedAt!=='number'||Date.now()-manifest.checkedAt>MANIFEST_MAX_AGE_MS||manifest.checkedAt>Date.now())return current
    const slides = normalizeGlobalHomeHeroSlides(manifest)
    rememberGlobalHomeHeroSlides(slides)
  } catch {
    // A stale or partially written local manifest is disposable; Home can fetch the public API.
  }
  return getCachedGlobalHomeHeroSlides()
}

/** Persist only public image URLs after the first image has rendered successfully. */
export function persistGlobalHomeHeroSlides(slides: readonly { imageUrl: string }[]) {
  try {
    cacheFile.create({ intermediates: true, overwrite: true })
    cacheFile.write(JSON.stringify({ slides, checkedAt:Date.now() }))
  } catch {
    // Persistence is best-effort and never blocks the live Hero or API refresh.
  }
}
