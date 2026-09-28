export type HomeHeroSlide = Readonly<{ imageUrl: string }>

let lastSuccessfulSlides: HomeHeroSlide[] = []

function safeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

/** Accept the V3 slides contract, while tolerating the currently deployed V2 imageUrl shape. */
export function normalizeGlobalHomeHeroSlides(payload: unknown): HomeHeroSlide[] {
  if (!payload || typeof payload !== 'object') return []
  const value = payload as { slides?: unknown; imageUrl?: unknown }
  const candidates = Array.isArray(value.slides)
    ? value.slides
    : value.imageUrl === null || value.imageUrl === undefined ? [] : [{ imageUrl: value.imageUrl }]

  return candidates.flatMap((candidate) => {
    if (!candidate || typeof candidate !== 'object' || !('imageUrl' in candidate)) return []
    const imageUrl = safeImageUrl((candidate as { imageUrl: unknown }).imageUrl)
    return imageUrl ? [{ imageUrl }] : []
  })
}

export function areHomeHeroSlidesEqual(left: readonly HomeHeroSlide[], right: readonly HomeHeroSlide[]): boolean {
  return left.length === right.length && left.every((slide, index) => slide.imageUrl === right[index]?.imageUrl)
}

/** Session cache survives Home tab blur and screen remounts without persisting stale admin content forever. */
export function getCachedGlobalHomeHeroSlides(): HomeHeroSlide[] {
  return lastSuccessfulSlides.map((slide) => ({ ...slide }))
}

/** Cache only a non-empty list after its first image has loaded successfully. */
export function rememberGlobalHomeHeroSlides(slides: readonly HomeHeroSlide[]): void {
  if (slides.length) lastSuccessfulSlides = slides.map((slide) => ({ imageUrl: slide.imageUrl }))
}

/** Remove a failed URL from the last-good list; the caller can then use the fallback if nothing remains. */
export function forgetCachedGlobalHomeHeroImage(imageUrl: string): HomeHeroSlide[] {
  lastSuccessfulSlides = lastSuccessfulSlides.filter((slide) => slide.imageUrl !== imageUrl)
  return getCachedGlobalHomeHeroSlides()
}
