import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiClient, ApiError, normalizeApiErrorPayload } from '../src/api/client'
import { AuthSessionManager, type RefreshAuthResponse } from '../src/api/session'
import { DEFAULT_PUBLIC_API_BASE_URL, normalizeBaseUrl, resolveApiBaseUrl } from '../src/config/env'
import { createAuthStorage } from '../src/auth/storage-adapter'
import { resolveMediaUrl } from '../src/lib/media-url'

test('normalizes public API base URLs', () => {
  assert.equal(normalizeBaseUrl('https://example.com/'), 'https://example.com')
  assert.equal(normalizeBaseUrl('ftp://example.com'), null)
  assert.equal(normalizeBaseUrl('not a URL'), null)
  assert.equal(DEFAULT_PUBLIC_API_BASE_URL, 'https://ecfc.fans')
  assert.equal(resolveApiBaseUrl(undefined), 'https://ecfc.fans')
  assert.equal(resolveApiBaseUrl('https://staging.example.com/'), 'https://staging.example.com')
})

test('resolves absolute and site-relative media URLs without unsafe schemes', () => {
  assert.equal(resolveMediaUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png')
  assert.equal(resolveMediaUrl('/uploads/a.png', 'https://ecfc.example.com'), 'https://ecfc.example.com/uploads/a.png')
  assert.equal(resolveMediaUrl('javascript:alert(1)', 'https://ecfc.example.com'), null)
  assert.equal(resolveMediaUrl('/uploads/a.png', null), null)
})

test('normalizes API errors while retaining status, code, and request id', () => {
  const error = normalizeApiErrorPayload(429, { code: 'RATE_LIMITED', message: '太快了' }, 'req-123')
  assert.equal(error.status, 429)
  assert.equal(error.code, 'RATE_LIMITED')
  assert.equal(error.message, '太快了')
  assert.equal(error.requestId, 'req-123')
})

test('secure storage adapter stores only the refresh token', async () => {
  const values = new Map<string, string>()
  const storage = createAuthStorage({
    getItemAsync: async (key) => values.get(key) || null,
    setItemAsync: async (key, value) => { values.set(key, value) },
    deleteItemAsync: async (key) => { values.delete(key) },
  })

  await storage.setRefreshToken('test-refresh-token')
  assert.equal(await storage.getRefreshToken(), 'test-refresh-token')
  assert.deepEqual([...values.keys()], ['ecfc.refresh_token'])
  await storage.clear()
  assert.equal(await storage.getRefreshToken(), null)
})

function tokenPair(): RefreshAuthResponse {
  return {
    accessToken: 'new-access-token',
    accessTokenExpiresAt: '2030-01-01T00:15:00.000Z',
    refreshToken: 'new-refresh-token',
    refreshTokenExpiresAt: '2030-01-31T00:00:00.000Z',
  }
}

test('refresh manager single-flights concurrent rotation and preserves the new token', async () => {
  let storedRefreshToken: string | null = 'old-refresh-token'
  let refreshCalls = 0
  const manager = new AuthSessionManager({
    getRefreshToken: async () => storedRefreshToken,
    saveRefreshToken: async (value) => { storedRefreshToken = value },
    clearRefreshToken: async () => { storedRefreshToken = null },
    refresh: async () => {
      refreshCalls += 1
      await new Promise((resolve) => setTimeout(resolve, 5))
      return tokenPair()
    },
  })
  manager.setAccessToken('expired-access-token')

  const [first, second] = await Promise.all([
    manager.refreshIfNeeded('expired-access-token'),
    manager.refreshIfNeeded('expired-access-token'),
  ])

  assert.equal(refreshCalls, 1)
  assert.equal(first, 'new-access-token')
  assert.equal(second, 'new-access-token')
  assert.equal(storedRefreshToken, 'new-refresh-token')
})

test('refresh manager clears only invalid sessions and keeps tokens on network failure', async () => {
  let storedRefreshToken: string | null = 'refresh-token'
  let clearCalls = 0
  const invalidManager = new AuthSessionManager({
    getRefreshToken: async () => storedRefreshToken,
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => { clearCalls += 1; storedRefreshToken = null },
    refresh: async () => { throw Object.assign(new Error('expired'), { status: 401 }) },
  })
  invalidManager.setAccessToken('access-token')
  await assert.rejects(() => invalidManager.refreshIfNeeded('access-token'))
  assert.equal(clearCalls, 1)
  assert.equal(storedRefreshToken, null)
  assert.equal(invalidManager.getAccessToken(), null)

  let networkToken: string | null = 'network-refresh-token'
  const networkManager = new AuthSessionManager({
    getRefreshToken: async () => networkToken,
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => { networkToken = null },
    refresh: async () => { throw Object.assign(new Error('offline'), { status: 0 }) },
  })
  networkManager.setAccessToken('access-token')
  await assert.rejects(() => networkManager.refreshIfNeeded('access-token'))
  assert.equal(networkToken, 'network-refresh-token')
  assert.equal(networkManager.getAccessToken(), 'access-token')
})

test('API client refreshes a 401 once and retries with the in-memory access token', async () => {
  const client = new ApiClient('https://api.example.test')
  let storedRefreshToken: string | null = 'refresh-token'
  let refreshCalls = 0
  client.configureAuthSession({
    getRefreshToken: async () => storedRefreshToken,
    saveRefreshToken: async (value) => { storedRefreshToken = value },
    clearRefreshToken: async () => { storedRefreshToken = null },
    refresh: async () => { refreshCalls += 1; return tokenPair() },
  })
  client.setAccessToken('expired-access-token')

  const originalFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    if (requestCount === 1) return new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 })
    return new Response(JSON.stringify({ value: 'ok' }), { status: 200 })
  }
  try {
    const response = await client.get<{ value: string }>('/protected', { authenticated: true })
    assert.deepEqual(response, { value: 'ok' })
    assert.equal(requestCount, 2)
    assert.equal(refreshCalls, 1)
    assert.equal(client.getAccessToken(), 'new-access-token')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('API client retries at most once after an unauthorized response', async () => {
  const client = new ApiClient('https://api.example.test')
  client.configureAuthSession({
    getRefreshToken: async () => 'refresh-token',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => tokenPair(),
  })
  client.setAccessToken('expired-access-token')

  const originalFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    return new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 })
  }
  try {
    await assert.rejects(
      () => client.get('/protected', { authenticated: true }),
      (error: unknown) => error instanceof ApiError && error.status === 401,
    )
    assert.equal(requestCount, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})
