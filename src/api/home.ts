import { apiClient } from '@/src/api/client'
import { normalizeHomeReadOnlySnapshot, type HomeReadOnlySnapshot } from '@/src/lib/phase6a'
import { normalizeGlobalHomeHeroSlides, type HomeHeroSlide } from '@/src/lib/home-hero'

export const homeApi = {
  get: (): Promise<HomeReadOnlySnapshot> => apiClient.get<unknown>('/api/home', { authenticated: true }).then(normalizeHomeReadOnlySnapshot),
  hero: (): Promise<HomeHeroSlide[]> => apiClient.get<unknown>('/api/mobile/home-hero').then(normalizeGlobalHomeHeroSlides),
}
