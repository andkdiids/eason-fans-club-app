import { apiClient, type ApiClient } from '@/src/api/client'
import { formatPublicUid } from '@/src/lib/user-identity'
import type {
  BadgeCollection,
  BadgeDetailResponse,
  BadgeEquipmentMutationResponse,
  BadgeSeriesResponse,
} from '@/src/types/badges'

export class BadgesApi {
  constructor(private readonly client: ApiClient = apiClient) {}

  collection(options: { preview?: boolean } = {}) {
    const suffix = options.preview ? '?preview=1' : ''
    return this.client.get<BadgeCollection>(`/api/users/me/badges${suffix}`, { authenticated: true })
  }

  publicCollection(uid: number, options: { preview?: boolean } = {}) {
    const suffix = options.preview ? '?preview=1' : ''
    return this.client.get<BadgeCollection>(`/api/users/${encodeURIComponent(formatPublicUid(uid))}/badges${suffix}`, { authenticated: true })
  }

  detail(badgeId: string) {
    return this.client.get<BadgeDetailResponse>(`/api/users/me/badges/${encodeURIComponent(badgeId)}`, { authenticated: true })
  }

  series(seriesId: string) {
    return this.client.get<BadgeSeriesResponse>(`/api/badge-series/${encodeURIComponent(seriesId)}`, { authenticated: true })
  }

  equip(badgeId: string) {
    return this.client.post<BadgeEquipmentMutationResponse>('/api/users/me/badge/equip', { badgeId }, { authenticated: true })
  }

  unequip(badgeId?: string) {
    return this.client.request<BadgeEquipmentMutationResponse>('/api/users/me/badge/equip', {
      method: 'DELETE',
      body: badgeId ? { badgeId } : undefined,
      authenticated: true,
    })
  }

  reorder(badgeIds: string[]) {
    return this.client.put<BadgeEquipmentMutationResponse>('/api/users/me/badge/equip', { badgeIds }, { authenticated: true })
  }
}

export const badgesApi = new BadgesApi()
