import { ApiError, apiClient, type ApiRequestOptions } from '@/src/api/client'

export type Identity = { displayName: string; type: 'anonymous' } | {
  displayName: string; type: 'public'; uid: number; avatarUrl: string | null; equippedBadge?: { name: string } | null
}
export type RecordItem = {
  id: string; content: string; category: string; categoryLabel: string; needLabel: string
  author: Identity; aspirinCount: number; consultationCount: number; mouthpieceCount: number
  viewerHasAspirin: boolean; canEdit: boolean; canDelete: boolean; canModerateDelete: boolean; createdAt: string
  bestMouthpiece: { content: string; mouthpieceCount: number } | null
}
export type Consultation = {
  id: string; content: string; author: Identity | null; createdAt: string; replyToName: string | null
  aspirinCount: number; mouthpieceCount: number; viewerHasAspirin: boolean; viewerHasMouthpiece: boolean
  canEdit: boolean; canDelete: boolean; canModerateDelete: boolean; isDeleted: boolean; replies: Consultation[]
}

export type ClinicRecordDetail =
  | (RecordItem & { consultations: Consultation[] })
  | { unavailable: true; status: 'HIDDEN' | 'DELETED' | 'REMOVED' }

export async function clinicRequest<T>(path: string, options?: ApiRequestOptions) {
  const response = await apiClient.request<{ ok: true; data: T }>('/api/clinic' + path, {
    authenticated: true,
    ...options,
  })
  if (response?.ok !== true || response.data === undefined) {
    throw new ApiError(502, 'CLINIC_CONTRACT', '门诊返回的数据暂不可用')
  }
  return response.data
}
