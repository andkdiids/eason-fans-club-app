import { apiClient, type ApiClient } from '@/src/api/client'
import type { PostSummary, RichTextContent } from '@/src/types/post'
import { formatPublicUid } from '@/src/lib/user-identity'
import { coarseProfileIpRegion } from '@/src/lib/profile-ip-region'
import { postMediaCover, staticPostCover } from '@/src/lib/post-cover'
import type {
  DraftResponse,
  DraftWriteResponse,
  FriendListResponse,
  FriendRequestsResponse,
  MobileProfile,
  Phase4Board,
  PublicModuleResponse,
  SearchResponse,
  ScheduledPostsResponse,
} from '@/src/types/phase4'

function query(params: Record<string, string | number | null | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const value = search.toString()
  return value ? `?${value}` : ''
}

export function getFriendsActivity(page = 1, limit = 20, client: Pick<ApiClient, 'get'> = apiClient) {
  return client.get<unknown>(`/api/friends/activity?page=${page}&limit=${limit}`, { authenticated: true })
}

export const phase4Api = {
  boards: () => apiClient.get<{ boards: Phase4Board[] }>('/api/boards', { authenticated: true }),
  createPost: (body: { boardId: string; title: string; content: string; richContent: RichTextContent; imageUrls?: string[]; topicNames?: string[]; publishMode?: 'IMMEDIATE' | 'SCHEDULED'; scheduledPublishAt?: string; expiryType?: 'TODAY' | 'HOURS_24' | 'DAYS_3' | 'DAYS_7' }, client: Pick<ApiClient, 'post'> = apiClient) => client.post<{ post: { id: string }; detailUrl: string; moderationStatus: string; publicationStatus?: string; scheduledPublishAt?: string | null; message: string }>('/api/posts', body, { authenticated: true }),
  scheduledPosts: (page = 1, pageSize = 20, client: Pick<ApiClient, 'get'> = apiClient) => client.get<ScheduledPostsResponse>(`/api/posts/scheduled?page=${Math.max(1, Math.floor(page))}&pageSize=${Math.max(1, Math.min(50, Math.floor(pageSize)))}`, { authenticated: true }),
  cancelScheduledPost: (postId: string, client: Pick<ApiClient, 'request'> = apiClient) => client.request<{ post: { id: string; publicationStatus: string; scheduledPublishAt: string | null }; message: string }>(`/api/posts/${encodeURIComponent(postId)}/schedule`, { method: 'DELETE', authenticated: true }),
  uploadContentImage: (form: FormData) => apiClient.post<{ url: string; mimeType: string }>('/api/uploads/content-image', form, { authenticated: true }),
  draft: () => apiClient.get<DraftResponse>('/api/posts/draft', { authenticated: true }),
  saveDraft: (body: { expectedVersion: number | null; boardId: string; title: string; content: string; richContent: RichTextContent; imageUrls: string[] }) => apiClient.put<DraftWriteResponse>('/api/posts/draft', body, { authenticated: true }),

  search: (keyword: string, page = 1) => apiClient.get<SearchResponse>(`/api/search${query({ q: keyword, page })}`, { authenticated: true }),
  me: () => apiClient.get<{ profile: Record<string, unknown> | null }>('/api/users/me', { authenticated: true }),
  publicModules: (uid: number, module: 'posts' | 'badges' | 'replies' | 'recent-messages' = 'posts', page = 1, groupId?: string | null) => apiClient.get<PublicModuleResponse>(`/api/users/${encodeURIComponent(formatPublicUid(uid))}/public-modules${query({ module, page, groupId })}`, { authenticated: true }),
  friendsSearch: (keyword: string) => apiClient.get<{ results: Record<string, unknown>[] }>(`/api/friends/list${query({ q: keyword })}`, { authenticated: true }),
  friends: (groupId?: string | null, page = 1, pageSize = 50) => apiClient.get<FriendListResponse>(`/api/friends/list${query({ page, pageSize, groupId })}`, { authenticated: true }),
  friendsDirectory: (groupId?: string | null, client: Pick<ApiClient, 'get'> = apiClient) => client.get<FriendListResponse>(`/api/friends/list${query({ directory: 1, groupId })}`, { authenticated: true }),
  receivedRequests: () => apiClient.get<FriendRequestsResponse>('/api/friends/requests/received', { authenticated: true }),
  sentRequests: () => apiClient.get<FriendRequestsResponse>('/api/friends/requests/sent', { authenticated: true }),
  sendFriendRequest: (uid: number, reason: string) => apiClient.post<{ ok?: boolean; message?: string }>('/api/friends/requests', { uid, reason }, { authenticated: true }),
  acceptFriendRequest: (requestId: string) => apiClient.post(`/api/friends/requests/${encodeURIComponent(requestId)}/accept`, undefined, { authenticated: true }),
  rejectFriendRequest: (requestId: string) => apiClient.post(`/api/friends/requests/${encodeURIComponent(requestId)}/reject`, undefined, { authenticated: true }),
  deleteFriend: (userId: string) => apiClient.delete<{ ok: boolean; isFriend: boolean; deleted: boolean }>(`/api/friends/${encodeURIComponent(userId)}`, { authenticated: true }),
  friendGroups: () => apiClient.get<{ groups: { id: string; name: string; count?: number; sortOrder?: number }[] }>('/api/friend-groups', { authenticated: true }),
  setFriendGroup: (userId: string, groupId: string | null) => apiClient.patch(`/api/friends/${encodeURIComponent(userId)}/group`, { groupId }, { authenticated: true }),
}

export function profileFromRecord(record: Record<string, unknown>): MobileProfile {
  const profile = (record.profile || record.Profile || {}) as Record<string, unknown>
  return {
    id: String(record.id || ''),
    uid: Number(record.uid || 0),
    nickname: String(record.nickname || record.displayName || profile.displayName || '院友'),
    avatarUrl: typeof record.avatarUrl === 'string' ? record.avatarUrl : typeof profile.avatarUrl === 'string' ? profile.avatarUrl : null,
    backgroundUrl: typeof record.backgroundUrl === 'string' ? record.backgroundUrl : typeof profile.backgroundUrl === 'string' ? profile.backgroundUrl : null,
    displayName: typeof record.displayName === 'string' ? record.displayName : typeof profile.displayName === 'string' ? profile.displayName : null,
    bio: typeof record.bio === 'string' ? record.bio : typeof profile.bio === 'string' ? profile.bio : null,
    ipRegion: coarseProfileIpRegion(record.ipRegion),
    gender: typeof record.gender === 'string' ? record.gender : null,
    customGender: typeof record.customGender === 'string' ? record.customGender : null,
    level: typeof record.level === 'number' ? record.level : null,
    experience: typeof record.experience === 'number' ? record.experience : null,
    equippedBadges: Array.isArray(record.equippedBadges) ? record.equippedBadges as MobileProfile['equippedBadges'] : record.equippedBadge ? [record.equippedBadge as NonNullable<MobileProfile['equippedBadges']>[number]] : [],
    relationshipStatus: typeof record.relationshipStatus === 'string' ? record.relationshipStatus as MobileProfile['relationshipStatus'] : undefined,
    requestId: typeof record.requestId === 'string' ? record.requestId : null,
  }
}

export function normalizeSearchPost(input: PostSummary | Record<string, unknown>): PostSummary & { coverUrl?: string | null } {
  const value = input as Record<string, unknown>
  const author = (value.author || value.User || {}) as Record<string, unknown>
  const profile = (author.profile || author.Profile || {}) as Record<string, unknown>
  const board = (value.board || value.Board || {}) as Record<string, unknown>
  const cover = (value.cover || value.coverMedia || {}) as Record<string, unknown>
  const media = Array.isArray(value.media) ? value.media as Record<string, unknown>[] : []
  const firstCover = media.filter(item => item && typeof item === 'object').map(postMediaCover).find(item => item.candidates.length)?.candidates[0]
  const contentImages = Array.isArray(value.contentImages) ? value.contentImages : []
  return {
    id: String(value.id || ''),
    title: String(value.title || ''),
    content: String(value.content || value.summary || value.contentPreview || ''),
    contentPreview: typeof value.summary === 'string' ? value.summary : typeof value.contentPreview === 'string' ? value.contentPreview : undefined,
    createdAt: String(value.createdAt || new Date().toISOString()),
    likeCount: Number(value.likeCount || 0),
    replyCount: Number(value.replyCount || 0),
    viewCount: Number(value.viewCount || 0),
    coverUrl: staticPostCover(cover.url) || firstCover || staticPostCover(contentImages[0]),
    topics: Array.isArray(value.topics) ? value.topics as PostSummary['topics'] : [],
    board: { name: String(board.name || '广场'), slug: String(board.slug || '') },
    author: { id: String(author.id || ''), uid: typeof author.uid === 'number' ? author.uid : undefined, nickname: String(author.nickname || author.displayName || '院友'), avatarUrl: typeof author.avatarUrl === 'string' ? author.avatarUrl : typeof profile.avatarUrl === 'string' ? profile.avatarUrl : null },
  }
}
