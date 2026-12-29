import { apiClient } from '@/src/api/client'
import { normalizePointsHistory, normalizePointsToday } from '@/src/lib/phase5-contracts'
import { buildPointsHistoryPath, DEFAULT_POINTS_HISTORY_SCOPE, isMatchingPointsHistory, type PointsHistoryScope } from '@/src/lib/points-history-model'
import type { PointsHistory, PointsToday } from '@/src/types/phase5'

export const pointsApi = {
  today: (): Promise<PointsToday> => apiClient.get<unknown>('/api/points/today', { authenticated: true }).then(normalizePointsToday),
  history: async (scope: PointsHistoryScope = DEFAULT_POINTS_HISTORY_SCOPE, page = 1, pageSize = 20, snapshotAt?: string | null): Promise<PointsHistory> => {
    const result = normalizePointsHistory(await apiClient.get<unknown>(buildPointsHistoryPath(scope, page, pageSize, snapshotAt), { authenticated: true }))
    if (!isMatchingPointsHistory(result, scope, snapshotAt)) throw new Error('挂号费筛选结果暂不可用，请重试。')
    return result
  },
}
