import { File, Paths } from 'expo-file-system'
import { getCachedGlobalHomeHeroSlides, normalizeGlobalHomeHeroSlides, rememberGlobalHomeHeroSlides } from '@/src/lib/home-hero'

const cacheFile = new File(Paths.document, 'home-hero-cache-v1.json')

/** Read the tiny public slide manifest before Home becomes visible on a process cold start. */
export async function hydrateGlobalHomeHeroCache() {
  const current = getCachedGlobalHomeHeroSlides()
  if (current.length || !cacheFile.exists) return current
  try {
    const slides = normalizeGlobalHomeHeroSlides(JSON.parse(await cacheFile.text()))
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
    cacheFile.write(JSON.stringify({ slides }))
  } catch {
    // Persistence is best-effort and never blocks the live Hero or API refresh.
  }
}
