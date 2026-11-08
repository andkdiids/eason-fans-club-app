import { apiClient, ApiError, type ApiClient } from '@/src/api/client'

export type TopicActivity = {
  id: string
  title: string
  subtitle?: string | null
  description: string
  type: string
  status: string
  displayStatus: string
  coverUrl?: string | null
  bannerUrl?: string | null
  startsAt?: string | null
  endsAt?: string | null
  pinToPlaza?: boolean
  activityPostId?: string | null
  participationRule?: string | null
  participationMode?: 'COMMENT' | 'FORM' | 'BOTH'
  allowImageAttachments?: boolean
  rewardGrantMode?: 'IMMEDIATE' | 'SCHEDULED'
  rewardGrantAt?: string | null
  rewardPoints?: number | null
  rewardBadgeCount?: number
}

export type TopicParticipation = {
  activity: TopicActivity
  formSubmissionCount?: number
  pollVoteCount?: number
  testAttemptCount?: number
  pendingRewardGrantCount?: number
  grantedRewardGrantCount?: number
  submissionCount: number
  approvedSubmissionCount: number
  pendingSubmissionCount: number
  rejectedSubmissionCount: number
  status: 'NOT_PARTICIPATED' | 'PENDING' | 'APPROVED' | 'REJECTED'
  countedInActivity: boolean
  rewardStatus: 'NOT_ELIGIBLE' | 'PENDING' | 'PROCESSING' | 'GRANTED' | 'PARTIAL' | 'FAILED' | 'CANCELLED'
  rewardEligibleAt?: string | null
  rewardGrantedAt?: string | null
}

export type TopicActivityDetailResponse = {
  activity: TopicActivity
  topicParticipation: TopicParticipation | null
  registration?: unknown
  questions?: unknown[]
  lotteries?: unknown[]
  canManageTopicForms?: boolean
}

export type TopicActivityFormField = {
  id: string
  label: string
  type: 'TEXT' | 'TEXTAREA' | 'SINGLE_SELECT' | 'MULTI_SELECT' | 'IMAGE'
  required: boolean
  placeholder: string | null
  options: { value: string; label: string }[]
  multiple: boolean
  maxImages: number
}

export type TopicActivityUploadedAsset = { assetId: string; storageKey: string; mimeType: string; width: number; height: number; size: number; url: string; thumbnailUrl: string }
export type TopicActivityFormSubmission = {
  id: string
  activityId: string
  userId: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  submittedAt: string
  reviewedAt: string | null
  rejectReason: string | null
  formSchemaSnapshot: { version: number; fields: TopicActivityFormField[] }
  answersSnapshot: { fieldId: string; label: string; type: string; value: string | string[] | TopicActivityUploadedAsset[]; displayValue?: string }[]
  user?: { id: string; nickname: string; avatarUrl: string | null }
  replies: { id: string; content: string | null; createdAt: string; sender: { id: string; nickname: string }; images: TopicActivityUploadedAsset[] }[]
}

export type TopicActivityFormSchemaResponse = { participationMode: 'FORM' | 'BOTH'; allowImageAttachments: boolean; schema: { version: number; fields: TopicActivityFormField[] } }

export async function uploadTopicActivityImage(activityId: string, purpose: 'FORM_ANSWER' | 'ADMIN_REPLY', uri: string, name: string, mimeType: string, rewardEntryId?: string, client: ApiClient = apiClient) {
  const body = new FormData()
  body.append('activityId', activityId)
  body.append('purpose', purpose)
  if (rewardEntryId) body.append('rewardEntryId', rewardEntryId)
  body.append('file', { uri, name, type: mimeType } as unknown as Blob)
  return client.post<{ asset: TopicActivityUploadedAsset }>('/api/uploads/topic-activity-image', body, { authenticated: true })
}

function activityContract<T>(key: string, list = false) {
  return (payload: unknown): T => {
    const value = payload && typeof payload === 'object' ? payload as Record<string, unknown> : null
    if (!value || value.__ecfcJsonParseError || (list ? !Array.isArray(value[key]) : !value[key] || typeof value[key] !== 'object')) {
      throw new ApiError(502, 'TOPIC_ACTIVITY_INVALID_RESPONSE', '活动数据暂时无法读取，请稍后重试')
    }
    return value as T
  }
}
export const activitiesApi = {
  listTopics: (page = 1, status = 'ALL') => apiClient.get<{ activities: TopicActivity[]; total: number; page: number; pageSize: number }>(`/api/activities?type=TOPIC_ACTIVITY&pageSize=20&page=${page}&status=${encodeURIComponent(status)}`, { authenticated: true }, activityContract('activities', true)),
  detail: (activityId: string) => apiClient.get<TopicActivityDetailResponse>(`/api/activities/${encodeURIComponent(activityId)}`, { authenticated: true }, activityContract('activity')),
  mine: (page = 1, client: ApiClient = apiClient) => client.get<{ participations: TopicParticipation[]; page: number; pageSize: number; total: number; hasMore: boolean }>(`/api/activities/me/topic-participations?page=${page}&pageSize=20`, { authenticated: true }, activityContract('participations', true)),
  reviewSubmission: (submissionId: string, status: 'APPROVED' | 'REJECTED') => apiClient.request<{
    submission: { id: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'; rejectReason: string | null }
    alreadyCounted: boolean
    participation: { approvedSubmissionCount: number; rewardStatus: string } | null
  }>(`/api/admin/topic-activity-submissions/${encodeURIComponent(submissionId)}`, { method: 'PATCH', authenticated: true, body: { status } }),
  form: (activityId: string) => apiClient.get<TopicActivityFormSchemaResponse>(`/api/activities/${encodeURIComponent(activityId)}/form`, { authenticated: true }),
  myFormSubmissions: (activityId: string, page = 1) => apiClient.get<{ submissions: TopicActivityFormSubmission[]; page: number; pageSize: number; total: number; hasMore: boolean }>(`/api/activities/${encodeURIComponent(activityId)}/my-form-submissions?page=${page}&pageSize=20`, { authenticated: true }),
  formSubmission: (submissionId: string) => apiClient.get<{ submission: TopicActivityFormSubmission }>(`/api/topic-activity-form-submissions/${encodeURIComponent(submissionId)}`, { authenticated: true }),
  submitForm: (activityId: string, answers: Record<string, string | string[]>) => apiClient.post<{ success: true; submission: { id: string; status: string; submittedAt: string } }>(`/api/activities/${encodeURIComponent(activityId)}/form-submissions`, { answers }, { authenticated: true }),
  uploadFormImage: (activityId: string, uri: string, name: string, mimeType: string) => uploadTopicActivityImage(activityId, 'FORM_ANSWER', uri, name, mimeType),
  uploadReplyImage: (activityId: string, uri: string, name: string, mimeType: string) => uploadTopicActivityImage(activityId, 'ADMIN_REPLY', uri, name, mimeType),
  adminFormSubmissions: (activityId: string, status = '', page = 1) => apiClient.get<{ submissions: TopicActivityFormSubmission[]; page: number; pageSize: number; total: number; hasMore: boolean; counts: { commentSubmissions: number; formSubmissions: number; pendingForms: number; approvedForms: number; rejectedForms: number; approvedUsers: number } }>(`/api/admin/activities/${encodeURIComponent(activityId)}/form-submissions?status=${encodeURIComponent(status)}&page=${page}&pageSize=20`, { authenticated: true }),
  reviewFormSubmission: (submissionId: string, status: 'APPROVED' | 'REJECTED', rejectReason = '') => apiClient.request<{ submission: { id: string; status: string }; alreadyCounted: boolean }>(`/api/admin/topic-activity-form-submissions/${encodeURIComponent(submissionId)}/review`, { method: 'PATCH', authenticated: true, body: { status, rejectReason } }),
  replyToFormSubmission: (submissionId: string, content: string, assetIds: string[]) => apiClient.post<{ reply: TopicActivityFormSubmission['replies'][number] }>(`/api/admin/topic-activity-form-submissions/${encodeURIComponent(submissionId)}/replies`, { content, assetIds }, { authenticated: true }),
}
