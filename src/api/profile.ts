import { apiClient, type ApiClient } from '@/src/api/client'
import { formatPublicUid } from '@/src/lib/user-identity'
import type { PublicModuleResponse } from '@/src/types/phase4'
import type { NativeProfilePrivacySettings } from '@/src/lib/native-profile-privacy'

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
  counts?: {
    followers: number
    following: number
  }
}

export type ProfilePostCollectionKind = 'OWN_POSTS'

export type ProfilePostCollection = {
  id: string
  name: string
  sortOrder: number
  itemCount: number
  previewPostIds: string[]
}

export type ProfilePostCollectionPage = {
  group: Pick<ProfilePostCollection, 'id' | 'name' | 'sortOrder'>
  items: { postId: string; createdAt: string }[]
  pagination: { page: number; pageSize: number; total: number; hasMore: boolean }
}

export type ProfileHistoryEntityType = 'POST' | 'SALON' | 'ASPIRIN' | 'BEETHOVEN'
export type ProfileHistoryItem = {
  id: string
  entityType: ProfileHistoryEntityType
  entityId: string | null
  viewedAt: string
  title: string
  previewUrl: string | null
  unavailable?: boolean
}
export type ProfileHistoryPage = {
  items: ProfileHistoryItem[]
  pagination: { page: number; pageSize: number; hasMore: boolean }
  supportedTypes?: ProfileHistoryEntityType[]
}

export type ProfilePrivacySettings = NativeProfilePrivacySettings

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
    return this.client.get<{ profile: Record<string, unknown> | null }>('/api/users/me', { authenticated: true })
  }

  lookup(uid: number) {
    return this.client.get<{ results: Record<string, unknown>[] }>(`/api/friends/list?q=${publicUserPath(uid)}`, { authenticated: true })
  }

  module(uid: number, module: ProfileModuleKey, page = 1, groupId?: string) {
    const params = new URLSearchParams({ module, page: String(page) })
    if (groupId) params.set('groupId', groupId)
    return this.client.get<PublicModuleResponse>(
      `${internalUserPath(publicUserPath(uid))}/public-modules?${params.toString()}`,
      { authenticated: true },
    )
  }

  postDetail(postId: string) {
    return this.client.get<ProfilePostDetailResponse>(`/api/posts/${encodeURIComponent(postId)}`, { authenticated: true })
  }

  async postCollections(uid: number) {
    const response = await this.publicPostCollections(uid)
    return { items: response.groups }
  }

  async publicPostCollections(uid: number) {
    const response = await this.client.get<{ groups: { id: string; name: string; sortOrder: number; itemCount: number; previewPostIds: string[] }[] }>(
      `${internalUserPath(publicUserPath(uid))}/post-groups`, { authenticated: true },
    )
    return { groups: response.groups.map((group) => ({
      id: group.id,
      name: group.name,
      sortOrder: group.sortOrder,
      itemCount: group.itemCount,
      previewPostIds: group.previewPostIds,
    })) }
  }

  private async collectionPage(uid: number, groupId: string, page: number): Promise<ProfilePostCollectionPage> {
    const response = await this.module(uid, 'posts', page, groupId)
    const group = response.groups?.find((item) => item.id === groupId)
    return {
      group: { id: groupId, name: group?.name || '合集', sortOrder: group?.sortOrder || 0 },
      items: response.items.map((item) => ({ postId: String(item.id || ''), createdAt: String(item.createdAt || '') })).filter((item) => item.postId),
      pagination: {
        page: response.pagination?.page || page,
        pageSize: response.pagination?.pageSize || response.items.length,
        total: response.pagination?.total || 0,
        hasMore: Boolean(response.pagination?.hasMore),
      },
    }
  }

  publicPostCollection(uid: number, groupId: string, page = 1) {
    return this.collectionPage(uid, groupId, page)
  }

  createPostCollection(name: string) {
    return this.client.post<{ group: { id: string; name: string; sortOrder: number } }>(
      '/api/profile/post-groups', { name }, { authenticated: true },
    )
  }

  postCollection(uid: number, groupId: string, page = 1) {
    return this.collectionPage(uid, groupId, page)
  }

  renamePostCollection(groupId: string, name: string) {
    return this.client.patch<{ ok: boolean }>(
      `/api/profile/post-groups/${encodeURIComponent(groupId)}`, { name }, { authenticated: true },
    )
  }

  deletePostCollection(groupId: string) {
    return this.client.delete<{ ok: boolean }>(`/api/profile/post-groups/${encodeURIComponent(groupId)}`, { authenticated: true })
  }

  addPostToCollection(groupId: string, postId: string) {
    return this.client.patch<{ ok: boolean; userPostGroupId: string | null }>(
      `/api/posts/${encodeURIComponent(postId)}/profile-group`, { groupId }, { authenticated: true },
    )
  }

  removePostFromCollection(groupId: string, postId: string) {
    return this.client.patch<{ ok: boolean; userPostGroupId: string | null }>(
      `/api/posts/${encodeURIComponent(postId)}/profile-group`, { groupId: null, expectedGroupId: groupId }, { authenticated: true },
    )
  }

  updateProfile(updates: { nickname?: string; bio?: string; birthMonth?: number; birthDay?: number; lunarBirthMonth?: number|null; lunarBirthDay?: number|null; lunarBirthIsLeap?: boolean|null; birthdayPublic?: boolean; gender?: 'MALE'|'FEMALE'|'CUSTOM'|'PRIVATE'|null; customGender?: string|null }) {
    return this.client.patch<{ profile: Record<string, unknown> }>('/api/users/me', updates, { authenticated: true })
  }

  uploadProfileImage(form: FormData) {
    return this.client.post<{ url: string; mimeType: string }>('/api/uploads/profile-image', form, { authenticated: true })
  }

  recordView(entityType: ProfileHistoryEntityType, entityId: string, browsePermit?: string) {
    return this.client.post<{ ok: boolean }>('/api/profile/view-history', { entityType, entityId, ...(browsePermit ? { browsePermit } : {}) }, { authenticated: true })
  }

  viewHistory(options: { entityType?: ProfileHistoryEntityType; query?: string; page?: number; includeUnavailable?: boolean } = {}) {
    const params = new URLSearchParams()
    if (options.entityType) params.set('entityType', options.entityType)
    if (options.query?.trim()) params.set('q', options.query.trim())
    params.set('page', String(options.page || 1))
    if (options.includeUnavailable) params.set('includeUnavailable', '1')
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
    return this.client.post<{ followed: boolean; relation?: 'FOLLOWING'|'MUTUAL' }>(`${internalUserPath(userId)}/follow`, undefined, { authenticated: true })
  }

  unfollow(userId: string) {
    return this.client.delete<{ followed: boolean }>(`${internalUserPath(userId)}/follow`, { authenticated: true })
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
