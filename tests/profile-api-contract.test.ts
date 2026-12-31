import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiClient, ApiError, type ApiClient as ApiClientPort } from '../src/api/client'
import { ProfileApi } from '../src/api/profile'

type CapturedCall = {
  method: string
  path: string
  body: unknown
  authenticated: boolean
}

function captureClient(calls: CapturedCall[]) {
  const moduleResponse = {
    items: [],
    groups: [],
    pagination: { page: 1, pageSize: 5, total: 0, totalPages: 1, hasMore: false },
  }
  const client = {
    get: async <T>(path: string, options?: { authenticated?: boolean }) => {
      calls.push({ method: 'GET', path, body: undefined, authenticated: options?.authenticated === true })
      if (path.endsWith('/post-groups')) return { groups: [] } as T
      if (path.includes('/public-modules')) return moduleResponse as T
      if (path.startsWith('/api/profile/view-history')) return { items: [], pagination: { page: 1, pageSize: 10, hasMore: false }, supportedTypes: ['POST'] } as T
      if (path === '/api/users/me') return { profile: null } as T
      if (path === '/api/friends/list?q=00007') return { results: [] } as T
      if (path === '/api/settings/privacy') return { privacy: { hideSocialConnections: false } } as T
      if (path.endsWith('/relationship')) return { relationship: { state: 'NONE' }, counts: { followers: 0, following: 0 } } as T
      if (path.endsWith('/followers') || path.endsWith('/following')) return { users: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0, hasMore: false } } as T
      if (path.startsWith('/api/posts/')) return { post: { id: 'post-1' } } as T
      return {} as T
    },
    post: async <T>(path: string, body?: unknown, options?: { authenticated?: boolean }) => {
      calls.push({ method: 'POST', path, body, authenticated: options?.authenticated === true })
      if (path === '/api/profile/post-groups') return { group: { id: 'group-1', name: '旅行', sortOrder: 0 } } as T
      if (path === '/api/uploads/profile-image') return { url: '/uploads/avatar.png', mimeType: 'image/png' } as T
      if (path === '/api/users/user%2F1/follow') return { followed: true } as T
      return { ok: true } as T
    },
    patch: async <T>(path: string, body?: unknown, options?: { authenticated?: boolean }) => {
      calls.push({ method: 'PATCH', path, body, authenticated: options?.authenticated === true })
      if (path === '/api/users/me') return { profile: {} } as T
      if (path === '/api/settings/privacy') return { privacy: { hideSocialConnections: true } } as T
      return { ok: true } as T
    },
    delete: async <T>(path: string, options?: { authenticated?: boolean }) => {
      calls.push({ method: 'DELETE', path, body: undefined, authenticated: options?.authenticated === true })
      return { followed: false } as T
    },
  }
  return client as unknown as ApiClientPort
}

test('Profile API maps each operation to the current authenticated routes and payloads', async () => {
  const calls: CapturedCall[] = []
  const api = new ProfileApi(captureClient(calls))
  const form = new FormData()

  await api.me()
  await api.lookup(7)
  await api.module(7, 'posts', 2, 'group/1')
  await api.module(7, 'favorites', 1)
  await api.postDetail('post/1')
  await api.postCollections(7)
  await api.publicPostCollections(7)
  await api.postCollection(7, 'group/1', 3)
  await api.publicPostCollection(7, 'group/1', 4)
  await api.createPostCollection('旅行')
  await api.renamePostCollection('group/1', '旅行 2026')
  await api.deletePostCollection('group/1')
  await api.addPostToCollection('group/1', 'post/1')
  await api.removePostFromCollection('group/1', 'post/1')
  await api.recordView('POST', 'post/1', 'detail-bound-permit')
  await api.viewHistory({ entityType: 'POST', query: '现场', page: 2 })
  await api.privacy()
  await api.updatePrivacy({ hideSocialConnections: true })
  await api.relationship('user/1')
  await api.follow('user/1')
  await api.unfollow('user/1')
  await api.followers('user/1', 2, 20)
  await api.following('user/1', 3, 10)
  await api.updateProfile({ nickname: '新名字', bio: '简介' })
  await api.uploadProfileImage(form)

  assert.ok(calls.every((call) => call.authenticated), 'every Profile API operation must use the shared Bearer-authenticated client')
  assert.deepEqual(calls.map(({ method, path }) => `${method} ${path}`), [
    'GET /api/users/me',
    'GET /api/friends/list?q=00007',
    'GET /api/users/00007/public-modules?module=posts&page=2&groupId=group%2F1',
    'GET /api/users/00007/public-modules?module=favorites&page=1',
    'GET /api/posts/post%2F1',
    'GET /api/users/00007/post-groups',
    'GET /api/users/00007/post-groups',
    'GET /api/users/00007/public-modules?module=posts&page=3&groupId=group%2F1',
    'GET /api/users/00007/public-modules?module=posts&page=4&groupId=group%2F1',
    'POST /api/profile/post-groups',
    'PATCH /api/profile/post-groups/group%2F1',
    'DELETE /api/profile/post-groups/group%2F1',
    'PATCH /api/posts/post%2F1/profile-group',
    'PATCH /api/posts/post%2F1/profile-group',
    'POST /api/profile/view-history',
    'GET /api/profile/view-history?entityType=POST&q=%E7%8E%B0%E5%9C%BA&page=2',
    'GET /api/settings/privacy',
    'PATCH /api/settings/privacy',
    'GET /api/users/user%2F1/relationship',
    'POST /api/users/user%2F1/follow',
    'DELETE /api/users/user%2F1/follow',
    'GET /api/users/user%2F1/followers?page=2&pageSize=20',
    'GET /api/users/user%2F1/following?page=3&pageSize=10',
    'PATCH /api/users/me',
    'POST /api/uploads/profile-image',
  ])

  assert.deepEqual(calls[13]?.body, { groupId: null, expectedGroupId: 'group/1' })
  assert.deepEqual(calls[14]?.body, { entityType: 'POST', entityId: 'post/1', browsePermit: 'detail-bound-permit' })
  assert.deepEqual(calls[17]?.body, { hideSocialConnections: true })
  assert.deepEqual(calls[23]?.body, { nickname: '新名字', bio: '简介' })
  assert.equal(calls[24]?.body, form)
})

test('Profile requests inherit Bearer refresh and retry from ApiClient without cookies', async () => {
  const client = new ApiClient('https://api.example.test')
  let refreshCalls = 0
  client.configureAuthSession({
    getRefreshToken: async () => 'refresh-original',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => {
      refreshCalls += 1
      return {
        accessToken: 'access-refreshed',
        accessTokenExpiresAt: '2030-01-01T00:15:00.000Z',
        refreshToken: 'refresh-rotated',
        refreshTokenExpiresAt: '2030-01-31T00:00:00.000Z',
      }
    },
  })
  client.setAccessToken('access-expired')
  const originalFetch = globalThis.fetch
  const requests: { authorization: string | null; credentials?: RequestCredentials }[] = []
  let requestCount = 0
  globalThis.fetch = async (_input, init) => {
    requestCount += 1
    const headers = new Headers(init?.headers)
    requests.push({ authorization: headers.get('authorization'), credentials: init?.credentials })
    return requestCount === 1
      ? new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 })
      : new Response(JSON.stringify({ profile: null }), { status: 200 })
  }
  try {
    assert.deepEqual(await new ProfileApi(client).me(), { profile: null })
    assert.equal(refreshCalls, 1)
    assert.deepEqual(requests, [
      { authorization: 'Bearer access-expired', credentials: 'omit' },
      { authorization: 'Bearer access-refreshed', credentials: 'omit' },
    ])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Profile API errors are propagated without fabricating empty success data', async () => {
  const api = new ProfileApi({
    get: async () => { throw new ApiError(503, 'PROFILE_UNAVAILABLE', 'profile unavailable') },
  } as unknown as ApiClientPort)
  await assert.rejects(() => api.viewHistory(), (error: unknown) => error instanceof ApiError && error.status === 503)
})
