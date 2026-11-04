import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { ApiClient, ApiError } from '@/src/api/client'
import { AuthSessionManager, StaleAuthSessionError, type RefreshAuthResponse } from '@/src/api/session'
import { canLoadAuthenticatedData, isAuthRestoring } from '@/src/auth/lifecycle'

const root = join(process.cwd())
const source = (relativePath: string) => readFileSync(join(root, relativePath), 'utf8')

function tokenPair(suffix = ''): RefreshAuthResponse {
  return {
    accessToken: `access-${suffix || 'new'}`,
    accessTokenExpiresAt: '2030-01-01T00:15:00.000Z',
    refreshToken: `refresh-${suffix || 'new'}`,
    refreshTokenExpiresAt: '2030-01-31T00:00:00.000Z',
  }
}

test('stored refresh token restores the session before authenticated data is allowed', async () => {
  let storedRefreshToken: string | null = 'refresh-old'
  const manager = new AuthSessionManager({
    getRefreshToken: async () => storedRefreshToken,
    saveRefreshToken: async (value) => { storedRefreshToken = value },
    clearRefreshToken: async () => { storedRefreshToken = null },
    refresh: async () => tokenPair('restored'),
  })

  assert.equal(isAuthRestoring('restoring'), true)
  assert.equal(canLoadAuthenticatedData('restoring', false), false)
  manager.setAccessToken('expired')
  assert.equal(await manager.refreshIfNeeded('expired'), 'access-restored')
  assert.equal(storedRefreshToken, 'refresh-restored')
  assert.equal(canLoadAuthenticatedData('authenticated', true), true)
})

test('authenticated Home uses the shared AuthProvider and has no local logout path', () => {
  const home = source('app/(tabs)/home.tsx')
  assert.match(home, /useAuth\(\)/)
  assert.match(home, /canLoadAuthenticatedData\(status, authReady\)/)
  assert.doesNotMatch(home, /signOut\(/)
  assert.doesNotMatch(home, /router\.replace\(['"]\/\(auth\)\/login/)
})

test('Square to Home keeps one auth source and the tab shell does not bootstrap auth', () => {
  const tabs = source('app/(tabs)/_layout.tsx')
  assert.doesNotMatch(tabs, /AuthProvider|SecureStore|restore\(/)
  assert.match(source('app/(tabs)/index.tsx'), /useAuth\(\)/)
  assert.match(source('app/(tabs)/home.tsx'), /useAuth\(\)/)
})

test('E院中心 consumes AuthProvider without creating a second session', () => {
  const center = source('src/components/EcenterSheet.tsx')
  assert.match(center, /useAuth\(\)/)
  assert.match(center, /status === 'unauthenticated'/)
  assert.match(center, /if \(!user\)/)
  assert.match(center, /E院中心加载失败，请重试/)
  assert.doesNotMatch(center, /<AuthProvider|SecureStore|authStorage|refresh\(/)
  assert.doesNotMatch(center, /signOut\(/)
})

test('E院中心 open and close cannot clear the shared session', () => {
  const center = source('src/components/EcenterSheet.tsx')
  assert.match(center, /BackHandler\.addEventListener\('hardwareBackPress'/)
  assert.match(center, /<GestureDetector gesture=\{panGesture\}>/)
  assert.match(center, /testID="e-center-sheet"/)
  assert.match(center, /setIsOpen\(true\)/)
  assert.doesNotMatch(center, /<Modal/)
  assert.doesNotMatch(center, /deleteRefreshToken|clearAccessToken|logout\(/)
})

test('EasMusic and My remain shell consumers rather than auth providers', () => {
  assert.doesNotMatch(source('app/(tabs)/easmusic.tsx'), /<AuthProvider|SecureStore|restore\(/)
  assert.match(source('app/(tabs)/profile.tsx'), /useAuth\(\)/)
  assert.doesNotMatch(source('app/(tabs)/profile.tsx'), /<AuthProvider|SecureStore|restore\(/)
})

test('Home authenticated requests do not fire while auth is restoring', () => {
  assert.equal(canLoadAuthenticatedData('booting', false), false)
  assert.equal(canLoadAuthenticatedData('restoring', true), false)
  assert.equal(canLoadAuthenticatedData('network-error', true), false)
})

test('Home public/module failure is isolated and cannot call logout', () => {
  const home = source('app/(tabs)/home.tsx')
  const error = new ApiError(500, 'HOME_UNAVAILABLE', '首页暂时无法读取')
  assert.equal(error.status, 500)
  assert.match(home, /Promise\.allSettled/)
  assert.doesNotMatch(home, /await\s+signOut|signOut\(/)
})

test('Home authenticated GET 500 is not treated as unauthenticated', () => {
  const home = source('app/(tabs)/home.tsx')
  assert.match(home, /status === 401/)
  assert.doesNotMatch(home, /status !== 401[\s\S]*signOut|status >= 500[\s\S]*signOut/)
})

test('Home authenticated GET 403 is not blindly logged out', () => {
  const home = source('app/(tabs)/home.tsx')
  assert.doesNotMatch(home, /status === 403[\s\S]*signOut|status !== 403[\s\S]*signOut/)
})

test('an expired access token refreshes once and retries the original request', async () => {
  const client = new ApiClient('https://api.example.test')
  let refreshCalls = 0
  client.configureAuthSession({
    getRefreshToken: async () => 'refresh-old',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => { refreshCalls += 1; return tokenPair('retry') },
  })
  client.setAccessToken('expired')
  const originalFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    return requestCount === 1
      ? new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 })
      : new Response(JSON.stringify({ ok: true }), { status: 200 })
  }
  try {
    assert.deepEqual(await client.get('/home', { authenticated: true }), { ok: true })
    assert.equal(refreshCalls, 1)
    assert.equal(requestCount, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('post like POST and unlike DELETE use the same authenticated endpoint and DELETE options are not a body', async () => {
  const client = new ApiClient('https://api.example.test')
  let refreshCalls = 0
  client.configureAuthSession({
    getRefreshToken: async () => 'refresh-valid',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => { refreshCalls += 1; return tokenPair('like-retry') },
  })
  client.setAccessToken('access-valid')
  const originalFetch = globalThis.fetch
  const requests: { method?: string; authorization?: string; credentials?: RequestCredentials; body?: BodyInit | null }[] = []
  let deleteAttempts = 0
  globalThis.fetch = async (_input, init) => {
    requests.push({ method: init?.method, authorization: new Headers(init?.headers).get('authorization') || undefined, credentials: init?.credentials, body: init?.body })
    if (init?.method === 'DELETE' && deleteAttempts++ === 0) return new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 })
    return new Response(JSON.stringify({ isLiked: init?.method === 'POST', likeCount: 1 }), { status: 200 })
  }
  try {
    await client.post('/api/posts/post-1/like', undefined, { authenticated: true })
    await client.delete('/api/posts/post-1/like', { authenticated: true })
    assert.deepEqual(requests.map((request) => request.method), ['POST', 'DELETE', 'DELETE'])
    assert.equal(requests[0].authorization, 'Bearer access-valid')
    assert.equal(requests[1].authorization, 'Bearer access-valid')
    assert.equal(requests[2].authorization, 'Bearer access-like-retry')
    assert.ok(requests.every((request) => request.credentials === 'omit'))
    assert.equal(requests[1].body, undefined)
    assert.equal(refreshCalls, 1)
    assert.equal(client.getAccessToken(), 'access-like-retry')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('concurrent 401 responses share one refresh and remain authenticated', async () => {
  const client = new ApiClient('https://api.example.test')
  let refreshCalls = 0
  client.configureAuthSession({
    getRefreshToken: async () => 'refresh-old',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => {
      refreshCalls += 1
      await new Promise((resolve) => setTimeout(resolve, 5))
      return tokenPair('concurrent')
    },
  })
  client.setAccessToken('expired')
  const originalFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    if (requestCount <= 2) return new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 })
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }
  try {
    const [first, second] = await Promise.all([
      client.get('/home', { authenticated: true }),
      client.get('/checkin', { authenticated: true }),
    ])
    assert.deepEqual(first, { ok: true })
    assert.deepEqual(second, { ok: true })
    assert.equal(refreshCalls, 1)
    assert.equal(client.getAccessToken(), 'access-concurrent')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('only a truly invalid refresh clears the session and invokes expiry', async () => {
  let storedRefreshToken: string | null = 'refresh-invalid'
  let expiredCalls = 0
  const manager = new AuthSessionManager({
    getRefreshToken: async () => storedRefreshToken,
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => { storedRefreshToken = null },
    refresh: async () => { throw Object.assign(new Error('expired'), { status: 401 }) },
    onSessionExpired: async () => { expiredCalls += 1 },
  })
  manager.setAccessToken('expired')
  await assert.rejects(() => manager.refreshIfNeeded('expired'))
  assert.equal(storedRefreshToken, null)
  assert.equal(manager.getAccessToken(), null)
  assert.equal(expiredCalls, 1)
})

test('a late refresh from a switched account cannot overwrite or expire the active account', async () => {
  let activeAccountId: string | null = 'account-a'
  let savedRefreshToken: string | null = 'refresh-a'
  let savedAccountId: string | null = null
  let clearCalls = 0
  let expiredCalls = 0
  let finishRefresh!: (response: RefreshAuthResponse) => void
  const manager = new AuthSessionManager({
    getSessionId: async () => activeAccountId,
    getRefreshToken: async () => savedRefreshToken,
    saveRefreshToken: async (value, expectedId) => {
      if (expectedId !== activeAccountId) return false
      savedRefreshToken = value
      savedAccountId = expectedId || null
      return true
    },
    clearRefreshToken: async (expectedId) => {
      if (expectedId !== activeAccountId) return false
      clearCalls += 1
      savedRefreshToken = null
      return true
    },
    refresh: async () => new Promise((resolve) => { finishRefresh = resolve }),
    onSessionExpired: async () => { expiredCalls += 1 },
  })
  manager.setAccessToken('access-a-expired')
  const pending = manager.refreshIfNeeded('access-a-expired').then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  )
  await new Promise((resolve) => setImmediate(resolve))

  activeAccountId = 'account-b'
  savedRefreshToken = 'refresh-b'
  manager.setAccessToken('access-b')
  finishRefresh(tokenPair('late-account-a'))

  const outcome = await pending
  assert.ok('error' in outcome && outcome.error instanceof StaleAuthSessionError)
  assert.equal(manager.getAccessToken(), 'access-b')
  assert.equal(savedRefreshToken, 'refresh-b')
  assert.equal(savedAccountId, null)
  assert.equal(clearCalls, 0)
  assert.equal(expiredCalls, 0)
})

test('an invalid refresh from an account that is no longer active cannot sign out the new account', async () => {
  let activeAccountId: string | null = 'account-a'
  let clearCalls = 0
  let expiredCalls = 0
  let rejectRefresh!: (error: Error) => void
  const manager = new AuthSessionManager({
    getSessionId: async () => activeAccountId,
    getRefreshToken: async () => 'refresh-a',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async (expectedId) => { if (expectedId !== activeAccountId) return false; clearCalls += 1; return true },
    refresh: async () => new Promise((_resolve, reject) => { rejectRefresh = reject }),
    onSessionExpired: async () => { expiredCalls += 1 },
  })
  manager.setAccessToken('access-a-expired')
  const pending = manager.refreshIfNeeded('access-a-expired').then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  )
  await new Promise((resolve) => setImmediate(resolve))
  activeAccountId = 'account-b'
  manager.setAccessToken('access-b')
  rejectRefresh(Object.assign(new Error('expired'), { status: 401 }))

  const outcome = await pending
  assert.ok('error' in outcome && outcome.error instanceof StaleAuthSessionError)
  assert.equal(manager.getAccessToken(), 'access-b')
  assert.equal(clearCalls, 0)
  assert.equal(expiredCalls, 0)
})

test('root navigation redirects only after authoritative unauthenticated state', () => {
  const rootLayout = source('app/_layout.tsx')
  assert.match(rootLayout, /shouldRedirectToLogin\(status\)/)
  assert.match(rootLayout, /status === 'network-error'/)
  assert.match(rootLayout, /authReady/)
  assert.doesNotMatch(rootLayout, /status !== 'authenticated' && !inAuthGroup/)
})
