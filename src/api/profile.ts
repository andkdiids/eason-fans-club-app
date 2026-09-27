import { apiClient, type ApiClient } from '@/src/api/client'
import { phase4Api } from '@/src/api/phase4'
import { formatPublicUid } from '@/src/lib/user-identity'
import type { PublicModuleResponse } from '@/src/types/phase4'

export type ProfileModuleKey = 'posts' | 'favorites' | 'salon'
export type ProfileConnectionsKey = 'followers' | 'following'

export type ProfilePostDetailResponse = {
  post: Record<string, unknown> & { media?: Record<string, unknown>[] }
}

export type ProfileConnectionsResponse = {
  users?: Record<string, unknown>[]
  items?: Record<string, unknown>[]
  total?: number
  page?: number
  pageSize?: number
  totalPages?: number
  hasMore?: boolean
  pagination?: { page: number; pageSize: number; total: number; totalPages: number; hasMore: boolean }
}

export type ProfileRelationshipResponse = {
  relationship?: {
    state?: string
    viewerFollowsTarget?: boolean
    targetFollowsViewer?: boolean
    blocked?: boolean
    canMessage?: boolean
  }
}

export type ProfilePostCollectionKind = 'OWN_POSTS' | 'FAVORITES'
export type ProfilePostCollectionVisibility = 'PRIVATE' | 'PUBLIC'

export type ProfilePostCollection = {
  id: string
  name: string
  kind: ProfilePostCollectionKind
  visibility: ProfilePostCollectionVisibility
  sortOrder: number
  itemCount: number
  previewPostIds: string[]
}

export type ProfilePostCollectionPage = {
  group: Pick<ProfilePostCollection, 'id' | 'name' | 'kind' | 'sortOrder'>
  items: { postId: string; createdAt: string }[]
  pagination: { page: number; pageSize: number; total: number; hasMore: boolean }
}

export type ProfilePostActivityType = 'likes' | 'comments'

export type ProfilePostActivityPage = {
  items: { postId: string; occurredAt: string | null }[]
  pagination: { page: number; pageSize: number; hasMore: boolean }
}

export type ProfileHistoryEntityType = 'POST' | 'SALON' | 'ASPIRIN' | 'BEETHOVEN'
export type ProfileHistoryItem = {
  id: string
  entityType: ProfileHistoryEntityType
  entityId: string
  viewedAt: string
  title: string
  previewUrl: string | null
}
export type ProfileHistoryPage = {
  items: ProfileHistoryItem[]
  pagination: { page: number; pageSize: number; hasMore: boolean }
  supportedTypes?: ProfileHistoryEntityType[]
}

export type ProfilePrivacySettings = { showFavorites: boolean; [key: string]: boolean }

function publicUserPath(uid: number) {
  return encodeURIComponent(formatPublicUid(uid))
}

function internalUserPath(userId: string) {
  const value = userId.trim()
  if (!value) throw new Error('Internal user ID is required')
  return `/api/users/${encodeURIComponent(value)}`
}

export class ProfileApi {
  constructor(private readonly client: ApiClient = apiClient) {}

  me() {
    return phase4Api.me()
  }

  lookup(uid: number) {
    return phase4Api.friendsSearch(publicUserPath(uid))
  }

  module(uid: number, module: ProfileModuleKey, page = 1) {
    return this.client.get<PublicModuleResponse>(
      `/api/users/${publicUserPath(uid)}/public-modules?module=${encodeURIComponent(module)}&page=${page}`,
      { authenticated: true },
    )
  }

  postDetail(postId: string) {
    return this.client.get<ProfilePostDetailResponse>(`/api/posts/${encodeURIComponent(postId)}`, { authenticated: true })
  }

  postCollections(kind: ProfilePostCollectionKind) {
    return this.client.get<{ items: ProfilePostCollection[] }>(`/api/profile/post-collections?kind=${kind}`, { authenticated: true })
  }

  publicPostCollections(uid: number, kind?: ProfilePostCollectionKind) {
    const query = kind ? `?kind=${kind}` : ''
    return this.client.get<{ items: ProfilePostCollection[] }>(`/api/users/${publicUserPath(uid)}/post-groups${query}`, { authenticated: true })
  }

  publicPostCollection(uid: number, groupId: string, page = 1) {
    return this.client.get<ProfilePostCollectionPage>(`/api/users/${publicUserPath(uid)}/post-groups/${encodeURIComponent(groupId)}?page=${page}`, { authenticated: true })
  }

  createPostCollection(kind: ProfilePostCollectionKind, name: string, visibility: ProfilePostCollectionVisibility = 'PRIVATE') {
    return this.client.post<{ group: ProfilePostCollection; itemCount: number; previewPostIds: string[] }>(
      '/api/profile/post-collections', { kind, name, visibility }, { authenticated: true },
    )
  }

  postCollection(groupId: string, page = 1) {
    return this.client.get<ProfilePostCollectionPage>(
      `/api/profile/post-collections/${encodeURIComponent(groupId)}?page=${page}`, { authenticated: true },
    )
  }

  renamePostCollection(groupId: string, name?: string, visibility?: ProfilePostCollectionVisibility) {
    return this.client.patch<{ ok: boolean; name?: string; visibility?: ProfilePostCollectionVisibility }>(
      `/api/profile/post-collections/${encodeURIComponent(groupId)}`, { ...(name !== undefined ? { name } : {}), ...(visibility !== undefined ? { visibility } : {}) }, { authenticated: true },
    )
  }

  deletePostCollection(groupId: string) {
    return this.client.delete<{ ok: boolean }>(`/api/profile/post-collections/${encodeURIComponent(groupId)}`, { authenticated: true })
  }

  addPostToCollection(groupId: string, postId: string) {
    return this.client.post<{ ok: boolean; added: boolean }>(
      `/api/profile/post-collections/${encodeURIComponent(groupId)}/items`, { postId }, { authenticated: true },
    )
  }

  removePostFromCollection(groupId: string, postId: string) {
    return this.client.request<{ ok: boolean; removed: boolean }>(
      `/api/profile/post-collections/${encodeURIComponent(groupId)}/items`,
      { method: 'DELETE', body: { postId }, authenticated: true },
    )
  }

  postActivity(type: ProfilePostActivityType, page = 1) {
    return this.client.get<ProfilePostActivityPage>(`/api/profile/post-activity?type=${type}&page=${page}`, { authenticated: true })
  }

  recordView(entityType: ProfileHistoryEntityType, entityId: string) {
    return this.client.post<{ ok: boolean }>('/api/profile/view-history', { entityType, entityId }, { authenticated: true })
  }

  viewHistory(options: { entityType?: ProfileHistoryEntityType; query?: string; page?: number } = {}) {
    const params = new URLSearchParams()
    if (options.entityType) params.set('entityType', options.entityType)
    if (options.query?.trim()) params.set('q', options.query.trim())
    params.set('page', String(options.page || 1))
    return this.client.get<ProfileHistoryPage>(`/api/profile/view-history?${params.toString()}`, { authenticated: true })
  }

  privacy() {
    return this.client.get<{ privacy: ProfilePrivacySettings }>('/api/settings/privacy', { authenticated: true })
  }

  updatePrivacy(updates: Partial<ProfilePrivacySettings>) {
    return this.client.patch<{ privacy: ProfilePrivacySettings }>('/api/settings/privacy', updates, { authenticated: true })
  }

  relationship(userId: string) {
    return this.client.get<ProfileRelationshipResponse>(`${internalUserPath(userId)}/relationship`, { authenticated: true })
  }

  follow(userId: string) {
    return this.client.post<ProfileRelationshipResponse>(`${internalUserPath(userId)}/follow`, undefined, { authenticated: true })
  }

  unfollow(userId: string) {
    return this.client.delete<ProfileRelationshipResponse>(`${internalUserPath(userId)}/follow`, { authenticated: true })
  }

  connections(userId: string, kind: ProfileConnectionsKey, page = 1, pageSize = 20) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    return this.client.get<ProfileConnectionsResponse>(`${internalUserPath(userId)}/${kind}?${params.toString()}`, { authenticated: true })
  }

  followers(userId: string, page = 1, pageSize = 20) {
    return this.connections(userId, 'followers', page, pageSize)
  }

  following(userId: string, page = 1, pageSize = 20) {
    return this.connections(userId, 'following', page, pageSize)
  }
}

export const profileApi = new ProfileApi()
