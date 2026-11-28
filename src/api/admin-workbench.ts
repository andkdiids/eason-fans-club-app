import { apiClient } from '@/src/api/client'

const auth = { authenticated: true } as const

export const profileSettings = [
  ['birthdayPublic', '公开生日'],
  ['showBadgeActivity', '展示勋章动态'],
  ['showBadgeProgressNotifications', '接收勋章进度提醒'],
] as const
type ProfileSettings = Partial<Record<typeof profileSettings[number][0], boolean>>
export type ProfileIdentityPatch = {
  birthMonth?: number | null
  birthDay?: number | null
  gender?: string | null
  customGender?: string | null
  location?: { countryCode: string; regionCode: string | null } | null
}

export const adminWorkbenchApi = {
  userDetail: (id: string) => apiClient.get<unknown>(`/api/admin/users/${encodeURIComponent(id)}?view=profile-edit`, auth),
  updateUserProfile: (id: string, body: ProfileSettings & ProfileIdentityPatch & { nickname?: string; bio?: string; reason?: string; expectedUpdatedAt: string }) =>
    apiClient.patch<{ message: string }>(`/api/admin/users/${encodeURIComponent(id)}`, { action: 'updateMobileProfile', ...body }, auth),
  updateUserStatus: (id: string, action: 'ban' | 'unban', reason: string) => apiClient.patch<unknown>(`/api/admin/users/${encodeURIComponent(id)}`, { action, reason }, auth),
  rewardUserLookup: (query: string) => apiClient.get<unknown>(`/api/admin/user-rewards/users?q=${encodeURIComponent(query.trim())}`, auth),
  grantUserReward: (body: Record<string, unknown>) => apiClient.post<unknown>('/api/admin/user-rewards', body, auth),

  adminPermissionOptions: () => apiClient.get<{ options: { key: string; label: string }[] }>('/api/admin/admins?view=permission-options', auth),
  saveAdmin: (body: Record<string, unknown>) => apiClient.post<unknown>('/api/admin/admins', body, auth),
  removeAdmin: (id: string) => apiClient.delete<unknown>(`/api/admin/admins/${encodeURIComponent(id)}`, auth),

  refundMaterialOrder: (id: string, reason: string) => apiClient.post<unknown>(`/api/admin/material-redemptions/orders/${encodeURIComponent(id)}/refund`, { reason, restoreStock: false }, auth),
  previewMaterialToken: (token: string) => apiClient.get<unknown>(`/api/admin/material-redemptions/verify?token=${encodeURIComponent(token)}`, auth),
  redeemMaterialToken: (token: string) => apiClient.post<unknown>('/api/admin/material-redemptions/verify', { token }, auth),

  saveLyric: (body: Record<string, unknown>, id?: string) => id
    ? apiClient.patch<unknown>(`/api/admin/entertainment/lyrics/${encodeURIComponent(id)}`, body, auth)
    : apiClient.post<unknown>('/api/admin/entertainment/lyrics', body, auth),
  deleteLyric: (id: string) => apiClient.delete<unknown>(`/api/admin/entertainment/lyrics/${encodeURIComponent(id)}`, auth),

  updateBadge: (id: string, body: Record<string, unknown>) => apiClient.patch<unknown>(`/api/admin/badges/${encodeURIComponent(id)}`, body, auth),
  badgeOwners: (id: string) => apiClient.get<unknown>(`/api/admin/badges/${encodeURIComponent(id)}/owners`, auth),
  grantBadge: (id: string, body: Record<string, unknown>) => apiClient.post<unknown>(`/api/admin/badges/${encodeURIComponent(id)}/grant`, body, auth),
  revokeBadge: (id: string, body: Record<string, unknown>) => apiClient.post<unknown>(`/api/admin/badges/${encodeURIComponent(id)}/revoke`, body, auth),

  topics: () => apiClient.get<unknown>('/api/admin/topics', auth),
  saveTopic: (body: Record<string, unknown>, id?: string) => id
    ? apiClient.patch<unknown>(`/api/admin/topics/${encodeURIComponent(id)}`, body, auth)
    : apiClient.post<unknown>('/api/admin/topics', body, auth),

  feedbackDetail: (id: string) => apiClient.get<unknown>(`/api/admin/feedback/${encodeURIComponent(id)}`, auth),
  updateFeedbackStatus: (id: string, status: string) => apiClient.patch<unknown>(`/api/admin/feedback/${encodeURIComponent(id)}`, { status }, auth),
  replyFeedback: (id: string, content: string) => apiClient.post<unknown>(`/api/admin/feedback/${encodeURIComponent(id)}/replies`, { content }, auth),

  changelogs: () => apiClient.get<unknown>('/api/admin/changelog', auth),
  createChangelog: (body: Record<string, unknown>) => apiClient.post<unknown>('/api/admin/changelog', body, auth),
  updateChangelog: (id: string, body: Record<string, unknown>) => apiClient.patch<unknown>(`/api/admin/changelog/${encodeURIComponent(id)}`, body, auth),
  deleteChangelog: (id: string) => apiClient.delete<unknown>(`/api/admin/changelog/${encodeURIComponent(id)}`, auth),

  angelGiftCampaigns: () => apiClient.get<unknown>('/api/admin/angel-gift/campaigns', auth),
  angelGiftCampaign: (id: string) => apiClient.get<unknown>(`/api/admin/angel-gift/campaigns/${encodeURIComponent(id)}`, auth),
  createAngelGiftCampaign: (body: Record<string, unknown>) => apiClient.post<unknown>('/api/admin/angel-gift/campaigns', body, auth),
  updateAngelGiftCampaign: (id: string, body: Record<string, unknown>) => apiClient.patch<unknown>(`/api/admin/angel-gift/campaigns/${encodeURIComponent(id)}`, body, auth),
  angelGiftDraws: (campaignId: string, page = 1) => apiClient.get<unknown>(`/api/admin/angel-gift/draws?campaignId=${encodeURIComponent(campaignId)}&page=${page}&pageSize=20`, auth),
  angelGiftBadges: (query = '') => apiClient.get<unknown>(`/api/admin/angel-gift/badges?q=${encodeURIComponent(query.trim())}`, auth),
  createAngelGiftPrize: (campaignId: string, body: Record<string, unknown>) => apiClient.post<unknown>(`/api/admin/angel-gift/campaigns/${encodeURIComponent(campaignId)}/prizes`, body, auth),
  updateAngelGiftPrize: (id: string, body: Record<string, unknown>) => apiClient.patch<unknown>(`/api/admin/angel-gift/prizes/${encodeURIComponent(id)}`, body, auth),
  disableAngelGiftPrize: (id: string) => apiClient.delete<unknown>(`/api/admin/angel-gift/prizes/${encodeURIComponent(id)}`, auth),
  previewAngelGiftCollectionReward: (campaignId: string) => apiClient.get<unknown>(`/api/admin/angel-gift/campaigns/${encodeURIComponent(campaignId)}/collection-reward/preview`, auth),
  executeAngelGiftCollectionReward: (campaignId: string) => apiClient.post<unknown>(`/api/admin/angel-gift/campaigns/${encodeURIComponent(campaignId)}/collection-reward/execute`, { confirm: true }, auth),
}
