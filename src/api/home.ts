import { apiClient } from '@/src/api/client'
import { normalizeHomeReadOnlySnapshot, type HomeReadOnlySnapshot } from '@/src/lib/phase6a'

export const homeApi = {
  get: (): Promise<HomeReadOnlySnapshot> => apiClient.get<unknown>('/api/home', { authenticated: true }).then(normalizeHomeReadOnlySnapshot),
}
