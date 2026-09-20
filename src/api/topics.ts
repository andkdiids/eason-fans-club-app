import { apiClient } from '@/src/api/client'
import type { TopicListResponse, TopicPostsResponse } from '@/src/types/topic'

export const topicsApi = {
  list: (search = '') => apiClient.get<TopicListResponse>(
    `/api/topics${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    { authenticated: true },
  ),
  get: (topicId: string, sort: 'latest' | 'hot' = 'latest', page = 1) => apiClient.get<TopicPostsResponse>(
    `/api/topics/${encodeURIComponent(topicId)}?sort=${sort}&page=${page}`,
    { authenticated: true },
  ),
}
