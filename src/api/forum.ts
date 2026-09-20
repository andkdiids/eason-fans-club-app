import { apiClient } from '@/src/api/client'
import type { ForumDiscoveryInput, ForumDiscoveryResponse, ForumBoard } from '@/src/types/forum'

export const forumApi = {
  discover: (input: ForumDiscoveryInput) => apiClient.post<ForumDiscoveryResponse>('/api/forum/discover', input, { authenticated: true }),
  boards: () => apiClient.get<{ boards: ForumBoard[] }>('/api/boards'),
}
