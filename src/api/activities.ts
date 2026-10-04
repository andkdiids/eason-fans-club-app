import { apiClient } from '@/src/api/client'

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
  rewardGrantMode?: 'IMMEDIATE' | 'SCHEDULED'
  rewardGrantAt?: string | null
  rewardPoints?: number | null
  rewardBadgeCount?: number
}

export type TopicParticipation = {
  activity: TopicActivity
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
}

export const activitiesApi = {
  listTopics: () => apiClient.get<{ activities: TopicActivity[]; total: number; page: number; pageSize: number }>('/api/activities?type=TOPIC_ACTIVITY&pageSize=50', { authenticated: true }),
  detail: (activityId: string) => apiClient.get<TopicActivityDetailResponse>(`/api/activities/${encodeURIComponent(activityId)}`, { authenticated: true }),
  mine: (page = 1) => apiClient.get<{ participations: TopicParticipation[]; page: number; pageSize: number; total: number; hasMore: boolean }>(`/api/activities/me/topic-participations?page=${page}&pageSize=20`, { authenticated: true }),
  reviewSubmission: (submissionId: string, status: 'APPROVED' | 'REJECTED') => apiClient.request<{
    submission: { id: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'; rejectReason: string | null }
    alreadyCounted: boolean
    participation: { approvedSubmissionCount: number; rewardStatus: string } | null
  }>(`/api/admin/topic-activity-submissions/${encodeURIComponent(submissionId)}`, { method: 'PATCH', authenticated: true, body: { status } }),
}
