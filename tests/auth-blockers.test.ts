import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { ApiClient, ApiError } from '../src/api/client'
import { getFriendsActivity } from '../src/api/phase4'
import { materialRedemptionsApi } from '../src/api/material-redemptions'
import { postMobileFeedbackImageUpload, submitMobileFeedback } from '../src/api/feedback'
import type { AuthSessionBridge, RefreshAuthResponse } from '../src/api/session'

const root = process.cwd()
const read = (file: string) => readFileSync(path.join(root, file), 'utf8')
const environment = {
  versionName: '1.0.0-beta.21',
  versionCode: 31,
  platform: 'android' as const,
  androidVersion: '16',
  deviceModel: 'QA device',
}

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

function tokenPair(suffix: string): RefreshAuthResponse {
  return {
    accessToken: `access-${suffix}`,
    accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
    refreshToken: `refresh-${suffix}`,
    refreshTokenExpiresAt: '2099-02-01T00:00:00.000Z',
  }
}

function createClient(refresh: AuthSessionBridge['refresh'] = async () => tokenPair('refreshed')) {
  const client = new ApiClient('https://ecfc.fans')
  let activeAccountId = 'account-a'
  let refreshToken: string | null = 'refresh-account-a'
  let refreshCalls = 0
  let expiredCalls = 0
  client.configureAuthSession({
    getSessionId: async () => activeAccountId,
    getRefreshToken: async () => refreshToken,
    saveRefreshToken: async (value, expectedId) => {
      if (expectedId !== activeAccountId) return false
      refreshToken = value
      return true
    },
    clearRefreshToken: async (expectedId) => {
      if (expectedId !== activeAccountId) return false
      refreshToken = null
      return true
    },
    refresh: async (value) => { refreshCalls += 1; return refresh(value) },
    onSessionExpired: async () => { expiredCalls += 1 },
  })
  client.setAccessToken('account-a-access')
  return {
    client,
    activateAccount(accountId: string, accessToken: string) {
      activeAccountId = accountId
      refreshToken = `refresh-${accountId}`
      client.setAccessToken(accessToken)
    },
    get refreshCalls() { return refreshCalls },
    get expiredCalls() { return expiredCalls },
  }
}

test('「还有什么可以送给你」 loads its material-redemptions API with active Bearer', async () => {
  const { client } = createClient()
  const originalFetch = globalThis.fetch
  const requests: { url: string; method: string; authorization: string; credentials: RequestCredentials | undefined }[] = []
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method || 'GET',
      authorization: new Headers(init?.headers).get('Authorization') || '',
      credentials: init?.credentials as RequestCredentials | undefined,
    })
    return jsonResponse({ materials: [], userId: 'user-a' })
  }
  try {
    assert.deepEqual(await materialRedemptionsApi.list(client), [])
    assert.equal(requests[0]?.url, 'https://ecfc.fans/api/material-redemptions')
    assert.equal(requests[0]?.method, 'GET')
    assert.equal(requests[0]?.authorization, 'Bearer account-a-access')
    assert.equal(requests[0]?.credentials, 'omit')
    assert.match(read('app/material-redemptions/index.tsx'), /还有什么可以送给你/)
    assert.doesNotMatch(read('app/material-redemptions/index.tsx'), /angelGiftApi/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('feedback text of at least ten characters submits with Bearer and idempotency', async () => {
  const { client } = createClient()
  const originalFetch = globalThis.fetch
  const requests: { url: string; method: string; authorization: string; credentials: RequestCredentials | undefined; body: string }[] = []
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method || 'GET',
      authorization: new Headers(init?.headers).get('Authorization') || '',
      credentials: init?.credentials as RequestCredentials | undefined,
      body: String(init?.body || ''),
    })
    return jsonResponse({ feedback: { id: 'feedback-text-1' } }, 201)
  }
  try {
    const result = await submitMobileFeedback({
      type: 'BUG', content: '1234567890', environment, idempotencyKey: 'feedback-text-request-0001',
    }, client)
    assert.equal(result.feedback.id, 'feedback-text-1')
    assert.equal(requests[0]?.url, 'https://ecfc.fans/api/feedback')
    assert.equal(requests[0]?.method, 'POST')
    assert.equal(requests[0]?.authorization, 'Bearer account-a-access')
    assert.equal(requests[0]?.credentials, 'omit')
    const body = JSON.parse(requests[0]?.body || '{}') as { description: string }
    assert.ok(body.description.startsWith('1234567890'))
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('feedback image upload is a separate authenticated multipart Bearer request', async () => {
  const { client } = createClient()
  const originalFetch = globalThis.fetch
  const requests: { url: string; method: string; authorization: string; body: BodyInit | null | undefined; contentType: string | null }[] = []
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method || 'GET',
      authorization: new Headers(init?.headers).get('Authorization') || '',
      body: init?.body,
      contentType: new Headers(init?.headers).get('Content-Type'),
    })
    return jsonResponse({ url: 'https://ecfc.fans/uploads/feedback-one.webp', mimeType: 'image/webp' })
  }
  try {
    const form = new FormData()
    form.append('file', new Blob(['image']), 'feedback.png')
    const uploaded = await postMobileFeedbackImageUpload(form, client)
    assert.equal(uploaded.url, 'https://ecfc.fans/uploads/feedback-one.webp')
    assert.equal(requests[0]?.url, 'https://ecfc.fans/api/uploads/feedback-image')
    assert.equal(requests[0]?.method, 'POST')
    assert.equal(requests[0]?.authorization, 'Bearer account-a-access')
    assert.ok(requests[0]?.body instanceof FormData)
    assert.equal(requests[0]?.contentType, null)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('feedback image-plus-text submits after both image uploads with the same active Bearer', async () => {
  const { client } = createClient()
  const originalFetch = globalThis.fetch
  const requests: { path: string; authorization: string }[] = []
  let uploads = 0
  globalThis.fetch = async (input, init) => {
    const path = new URL(String(input)).pathname
    requests.push({ path, authorization: new Headers(init?.headers).get('Authorization') || '' })
    if (path === '/api/uploads/feedback-image') {
      uploads += 1
      return jsonResponse({ url: `https://ecfc.fans/uploads/${uploads}.webp`, mimeType: 'image/webp' })
    }
    return jsonResponse({ feedback: { id: 'feedback-full-1' } }, 201)
  }
  try {
    const first = await postMobileFeedbackImageUpload(new FormData(), client)
    const second = await postMobileFeedbackImageUpload(new FormData(), client)
    const submitted = await submitMobileFeedback({
      type: 'SUGGESTION',
      content: '反馈内容至少十个字',
      attachments: [first, second],
      environment,
      idempotencyKey: 'feedback-image-text-request-0001',
    }, client)
    assert.equal(submitted.feedback.id, 'feedback-full-1')
    assert.deepEqual(requests.map((request) => request.path), [
      '/api/uploads/feedback-image', '/api/uploads/feedback-image', '/api/feedback',
    ])
    assert.ok(requests.every((request) => request.authorization === 'Bearer account-a-access'))
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Plaza Friends feed loads through the authenticated friends-activity route', async () => {
  const { client } = createClient()
  const originalFetch = globalThis.fetch
  let authorization = ''
  globalThis.fetch = async (_input, init) => {
    authorization = new Headers(init?.headers).get('Authorization') || ''
    return jsonResponse({ activities: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1, hasPrevious: false, hasNext: false } })
  }
  try {
    const result = await getFriendsActivity(1, 20, client)
    assert.deepEqual((result as { activities: unknown[] }).activities, [])
    assert.equal(authorization, 'Bearer account-a-access')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('a Friends API 401 after one refresh shows retry state and does not sign out', async () => {
  const session = createClient()
  const originalFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    return jsonResponse({ ok: false, code: 'UNAUTHENTICATED', message: 'request rejected' }, 401)
  }
  try {
    await assert.rejects(() => getFriendsActivity(1, 20, session.client), (error: unknown) => error instanceof ApiError && error.status === 401)
    assert.equal(requestCount, 2)
    assert.equal(session.refreshCalls, 1)
    assert.equal(session.expiredCalls, 0)
    const feed = read('src/components/PlazaPrimaryFeedPage.tsx')
    assert.doesNotMatch(feed, /signOut\(/)
    assert.match(feed, /好友动态暂时无法加载，请稍后重试/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('page-level authenticated API failures do not directly sign out or route to login', () => {
  const pageSources = [
    read('src/components/PlazaPrimaryFeedPage.tsx'),
    read('app/(tabs)/index.tsx'),
    read('app/(tabs)/notifications.tsx'),
    read('app/topic/index.tsx'),
    read('app/topic/[topicId].tsx'),
    read('app/post/[postId].tsx'),
  ]
  for (const source of pageSources) {
    assert.doesNotMatch(source, /signOut\(/)
    assert.doesNotMatch(source, /router\.(replace|push)\(['"]\/?\(?auth\)?\/?login/)
  }
})

test('only a confirmed invalid refresh marks the active session expired', async () => {
  const session = createClient(async () => { throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'invalid refresh') })
  const originalFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    return jsonResponse({ ok: false, code: 'UNAUTHENTICATED' }, 401)
  }
  try {
    await assert.rejects(() => getFriendsActivity(1, 20, session.client), (error: unknown) => error instanceof ApiError && error.status === 401)
    assert.equal(requestCount, 1)
    assert.equal(session.refreshCalls, 1)
    assert.equal(session.expiredCalls, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('switching accounts makes all four APIs send the newly active token', async () => {
  const session = createClient()
  session.activateAccount('account-b', 'account-b-access')
  const originalFetch = globalThis.fetch
  const authorizations: string[] = []
  globalThis.fetch = async (input, init) => {
    authorizations.push(new Headers(init?.headers).get('Authorization') || '')
    const path = new URL(String(input)).pathname
    if (path === '/api/material-redemptions') return jsonResponse({ materials: [], userId: 'user-b' })
    if (path === '/api/uploads/feedback-image') return jsonResponse({ url: 'https://ecfc.fans/uploads/account-b.webp', mimeType: 'image/webp' })
    if (path === '/api/friends/activity') return jsonResponse({ activities: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1, hasPrevious: false, hasNext: false } })
    return jsonResponse({ feedback: { id: 'feedback-account-b' } }, 201)
  }
  try {
    await materialRedemptionsApi.list(session.client)
    await submitMobileFeedback({ type: 'BUG', content: '1234567890', environment, idempotencyKey: 'feedback-account-b-request-0001' }, session.client)
    await postMobileFeedbackImageUpload(new FormData(), session.client)
    await getFriendsActivity(1, 20, session.client)
    assert.deepEqual(authorizations, Array(4).fill('Bearer account-b-access'))
    const provider = read('src/auth/AuthProvider.tsx')
    assert.match(provider, /await authStorage\.activateAccount\(nextUser, response\.refreshToken\)[\s\S]{0,180}apiClient\.setAccessToken\(response\.accessToken\)/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('auth request-matrix diagnostics cover all four requests without printing a full token', async () => {
  const session = createClient()
  session.client.setAccessToken('secret-access-token-for-matrix')
  const originalFetch = globalThis.fetch
  const originalInfo = console.info
  const originalQaFlag = process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS
  const entries: unknown[][] = []
  process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS = '1'
  console.info = ((...args: unknown[]) => { entries.push(args) }) as typeof console.info
  globalThis.fetch = async (input) => {
    switch (new URL(String(input)).pathname) {
      case '/api/material-redemptions': return jsonResponse({ materials: [], userId: 'user-a' })
      case '/api/feedback': return jsonResponse({ feedback: { id: 'feedback-matrix' } }, 201)
      case '/api/uploads/feedback-image': return jsonResponse({ url: 'https://ecfc.fans/uploads/matrix.webp', mimeType: 'image/webp' })
      case '/api/friends/activity': return jsonResponse({ activities: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1, hasPrevious: false, hasNext: false } })
      default: return jsonResponse({ ok: false, code: 'UNEXPECTED_PATH' }, 404)
    }
  }
  try {
    await materialRedemptionsApi.list(session.client)
    await submitMobileFeedback({ type: 'BUG', content: '1234567890', environment, idempotencyKey: 'feedback-matrix-request-0001' }, session.client)
    await postMobileFeedbackImageUpload(new FormData(), session.client)
    await getFriendsActivity(1, 20, session.client)
    const requests = entries.filter((entry) => entry[0] === '[ECFC QA] AUTH REQUEST MATRIX').map((entry) => entry[1] as Record<string, unknown>)
    const responses = entries.filter((entry) => entry[0] === '[ECFC QA] AUTH RESPONSE MATRIX').map((entry) => entry[1] as Record<string, unknown>)
    assert.deepEqual(requests.map((request) => request.REQUEST_URL), [
      'https://ecfc.fans/api/material-redemptions',
      'https://ecfc.fans/api/feedback',
      'https://ecfc.fans/api/uploads/feedback-image',
      'https://ecfc.fans/api/friends/activity?page=1&limit=20',
    ])
    assert.deepEqual(requests.map((request) => request.HTTP_METHOD), ['GET', 'POST', 'POST', 'GET'])
    for (const request of requests) {
      assert.equal(request.AUTH_HELPER, 'ApiClient.requestOnce')
      assert.equal(request.AUTH_HEADER_PRESENT, 'YES')
      assert.equal(request.AUTH_SCHEME, 'BEARER')
      assert.equal(request.TOKEN_SOURCE, 'AUTH_PROVIDER_ACTIVE_ACCOUNT_MEMORY')
      assert.equal(request.TOKEN_PRESENT, 'YES')
      assert.equal(request.TOKEN_LENGTH, 'secret-access-token-for-matrix'.length)
      assert.equal(request.TOKEN_PREFIX_MASKED, 'se***')
      assert.equal(request.TOKEN_REFRESH_ATTEMPTED, 'NO')
    }
    assert.deepEqual(responses.map((response) => response.HTTP_STATUS), [200, 201, 200, 200])
    assert.ok(responses.every((response) => response.SERVER_ERROR_CODE === 'NONE'))
    assert.doesNotMatch(JSON.stringify(entries), /secret-access-token-for-matrix/)
  } finally {
    globalThis.fetch = originalFetch
    console.info = originalInfo
    if (originalQaFlag === undefined) delete process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS
    else process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS = originalQaFlag
  }
})

test('Android releases keep valid beta metadata without downgrading the auth-blocker fix', () => {
  const config = JSON.parse(read('app.json')) as { expo: { version: string; android: { versionCode: number } } }
  assert.match(config.expo.version, /^1\.0\.0-beta\.[1-9][0-9]*$/)
  assert.ok(Number.isSafeInteger(config.expo.android.versionCode) && config.expo.android.versionCode >= 54)
})

test('the four blocker requests and the normal mobile auth API share the same native request client', () => {
  const auth = read('src/api/auth.ts')
  const client = read('src/api/client.ts')
  const feedback = read('src/api/feedback.ts')
  const material = read('src/api/material-redemptions.ts')
  const friends = read('src/api/phase4.ts')
  assert.match(auth, /apiClient\.get<AuthMeResponse>\('\/api\/mobile\/auth\/me'/)
  assert.match(client, /credentials: 'omit'/)
  assert.match(material, /\/api\/material-redemptions', \{ authenticated: true \}/)
  assert.match(feedback, /\/api\/feedback'[\s\S]*authenticated: true/)
  assert.match(feedback, /\/api\/uploads\/feedback-image'[\s\S]*authenticated: true/)
  assert.match(friends, /\/api\/friends\/activity\?page=\$\{page\}&limit=\$\{limit\}.*authenticated: true/)
})

test('secure refresh-token cleanup uses the same storage key as active-account auth', () => {
  assert.match(read('src/auth/account-storage.ts'), /export const ACTIVE_REFRESH_TOKEN_KEY = 'ecfc\.refresh_token'/)
  assert.match(read('src/auth/storage-adapter.ts'), /import \{ ACTIVE_REFRESH_TOKEN_KEY, createAccountStorage \}/)
  assert.doesNotMatch(read('src/auth/storage-adapter.ts'), /['"]ecfc\.refresh_token['"]/)
})
