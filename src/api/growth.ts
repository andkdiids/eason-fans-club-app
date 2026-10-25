import { ApiError, apiClient } from '@/src/api/client'
import { logQaDiagnostic } from '@/src/lib/qa-diagnostics'
import { parseActiveSyndromeOverview } from '@/src/lib/active-syndrome'
import type { ActiveSyndromeOverview } from '@/src/types/activeSyndrome'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function unwrapGrowthPayload(payload: unknown): unknown {
  if (!isRecord(payload)) return payload
  if (payload.ok === false) {
    throw new ApiError(422, String(payload.code || 'GROWTH_ERROR'), String(payload.message || '成长信息暂时无法加载'))
  }
  return Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload
}

function parseOverview(payload: unknown): ActiveSyndromeOverview {
  try {
    return parseActiveSyndromeOverview(unwrapGrowthPayload(payload))
  } catch (error) {
    if (error instanceof ApiError) throw error
    logQaDiagnostic('ACTIVE LOAD RESULT', {
      endpoint: '/api/growth',
      method: 'GET',
      status: 200,
      authTokenPresent: Boolean(apiClient.getAccessToken()),
      errorClass: 'PARSE_ERROR',
    })
    throw new ApiError(502, 'PARSE_ERROR', '活跃信息暂时无法解析')
  }
}

/**
 * The production Web endpoint returns the overview object directly. The
 * adapter also accepts the shared `{ ok, data }` envelope used by older
 * Mobile endpoints, without inventing any progress or reward fields.
 */
export const growthApi = {
  getOverview: (): Promise<ActiveSyndromeOverview> =>
    apiClient.get<unknown>('/api/growth', { authenticated: true }).then(parseOverview),

  claimNewLifeTask: async (taskCode: string): Promise<void> => {
    await apiClient.post<unknown>('/api/growth/claim', { taskCode }, { authenticated: true })
  },

  refreshProfileCompletion: async (): Promise<void> => {
    await apiClient.post<unknown>('/api/growth/refresh', undefined, { authenticated: true })
  },
}
