import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { ApiError } from '../src/api/client'
import { activateBeta, getMobileConfig, parseMobileConfig, verifyBeta } from '../src/api/beta'
import { betaAccessErrorMessage } from '../src/beta/error-message'

const root = join(process.cwd())
const source = (relativePath: string) => readFileSync(join(root, relativePath), 'utf8')

test('production public API config is the safe standalone fallback', () => {
  const env = source('src/config/env.ts')
  assert.match(env, /DEFAULT_PUBLIC_API_BASE_URL\s*=\s*['"]https:\/\/ecfc\.fans['"]/)
  assert.match(env, /resolveApiBaseUrl\(process\.env\.EXPO_PUBLIC_API_BASE_URL\)/)
  assert.doesNotMatch(env, /SECRET|PASSWORD|TOKEN|PRIVATE_KEY/i)
})

test('config success accepts the production boolean contract and a compatible envelope', () => {
  assert.deepEqual(parseMobileConfig({ betaAccessRequired: true }), { betaAccessRequired: true })
  assert.deepEqual(parseMobileConfig({ ok: true, data: { betaAccessRequired: false } }), { betaAccessRequired: false })
})

test('config invalid JSON or missing boolean fails closed', () => {
  assert.throws(() => parseMobileConfig(null), (error: unknown) => error instanceof ApiError && error.code === 'MOBILE_CONFIG_INVALID' && error.category === 'API_CONTRACT_ERROR')
  assert.throws(() => parseMobileConfig({ betaAccessRequired: 'true' }), (error: unknown) => error instanceof ApiError && error.code === 'MOBILE_CONFIG_INVALID' && error.category === 'API_CONTRACT_ERROR')
  assert.throws(() => parseMobileConfig({ message: 'bad gateway' }), (error: unknown) => error instanceof ApiError && error.code === 'MOBILE_CONFIG_INVALID' && error.category === 'API_CONTRACT_ERROR')
})

test('pre-auth config request and retry make a fresh unauthenticated HTTP request', async () => {
  const originalFetch = globalThis.fetch
  const requests: { url: string; method?: string; credentials?: RequestCredentials; body?: BodyInit | null; headers: Headers }[] = []
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method,
      credentials: init?.credentials,
      body: init?.body,
      headers: new Headers(init?.headers),
    })
    if (requests.length === 1) throw new TypeError('Network request failed')
    return new Response(JSON.stringify({ betaAccessRequired: true }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    await assert.rejects(() => getMobileConfig(), (error: unknown) => error instanceof ApiError && error.category === 'NETWORK_ERROR')
    assert.deepEqual(await getMobileConfig(), { betaAccessRequired: true })
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.equal(requests.length, 2)
  for (const request of requests) {
    assert.equal(request.url, 'https://ecfc.fans/api/mobile/config')
    assert.equal(request.method, 'GET')
    assert.equal(request.credentials, 'omit')
    assert.equal(request.body, undefined)
    assert.equal(request.headers.get('Authorization'), null)
    assert.equal(request.headers.get('Cookie'), null)
    assert.equal(request.headers.get('X-ECFC-Beta-Token'), null)
    assert.equal(request.headers.get('X-ECFC-Beta-Installation-Id'), null)
  }

  const provider = source('src/beta/BetaAccessProvider.tsx')
  assert.match(provider, /retry:\s*bootstrap/)
  assert.match(provider, /const bootstrap = useCallback\(async \(\) => \{[\s\S]*?config = await getMobileConfig\(\)/)
})

test('beta verification uses its custom pre-auth credential, never Bearer or Cookie', async () => {
  const originalFetch = globalThis.fetch
  const requests: { url: string; method?: string; credentials?: RequestCredentials; body?: BodyInit | null; headers: Headers }[] = []
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method,
      credentials: init?.credentials,
      body: init?.body,
      headers: new Headers(init?.headers),
    })
    return new Response(JSON.stringify({ valid: true, expiresAt: null }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    assert.deepEqual(await verifyBeta('x'.repeat(43), '00000000-0000-4000-8000-000000000000'), { valid: true, expiresAt: null })
  } finally {
    globalThis.fetch = originalFetch
  }
  assert.equal(requests.length, 1)
  const request = requests[0]!
  assert.equal(request.url, 'https://ecfc.fans/api/mobile/beta/verify')
  assert.equal(request.method, 'POST')
  assert.equal(request.credentials, 'omit')
  assert.equal(request.body, undefined)
  assert.equal(request.headers.get('Authorization'), null)
  assert.equal(request.headers.get('Cookie'), null)
  assert.equal(request.headers.get('X-ECFC-Beta-Token'), 'x'.repeat(43))
  assert.equal(request.headers.get('X-ECFC-Beta-Installation-Id'), '00000000-0000-4000-8000-000000000000')
})

test('beta activation uses invite-code JSON and no user auth', async () => {
  const originalFetch = globalThis.fetch
  const requests: { url: string; method?: string; credentials?: RequestCredentials; body?: BodyInit | null; headers: Headers }[] = []
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method,
      credentials: init?.credentials,
      body: init?.body,
      headers: new Headers(init?.headers),
    })
    return new Response(JSON.stringify({ ok: true, credential: 'c'.repeat(43), expiresAt: null }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const response = await activateBeta('ECFC-ABCD-EFGH-JKLM', '00000000-0000-4000-8000-000000000000')
    assert.equal(response.ok, true)
  } finally {
    globalThis.fetch = originalFetch
  }
  assert.equal(requests.length, 1)
  const request = requests[0]!
  assert.equal(request.url, 'https://ecfc.fans/api/mobile/beta/activate')
  assert.equal(request.method, 'POST')
  assert.equal(request.credentials, 'omit')
  assert.equal(request.headers.get('Authorization'), null)
  assert.equal(request.headers.get('Cookie'), null)
  assert.deepEqual(JSON.parse(String(request.body)), { code: 'ECFC-ABCD-EFGH-JKLM', installationId: '00000000-0000-4000-8000-000000000000' })
})

test('Beta Access messages distinguish network, server, eligibility, invite, and auth failures', () => {
  assert.equal(betaAccessErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'network', undefined, 'NETWORK_ERROR')), '暂时无法连接服务器，请稍后重试')
  assert.equal(betaAccessErrorMessage(new ApiError(500, 'SERVER_ERROR', 'server')), '服务器暂时出了点问题，请稍后重试')
  assert.equal(betaAccessErrorMessage(new ApiError(403, 'BETA_NOT_ELIGIBLE', 'ineligible')), '当前账号暂未获得内测资格')
  assert.equal(betaAccessErrorMessage(new ApiError(400, 'BETA_INVALID', 'invalid')), '内测码无效，请检查后重试')
  assert.equal(betaAccessErrorMessage(new ApiError(401, 'AUTH_REQUIRED', 'auth')), '请先登录或恢复身份后再继续')
  assert.equal(betaAccessErrorMessage(new ApiError(404, 'ROUTE_NOT_FOUND', 'not found')), '内测验证服务暂时不可用，请稍后重试')
})

test('Beta Gate keeps request failures blocking, preserves fail-closed behavior, and clears rejected credentials', () => {
  const provider = source('src/beta/BetaAccessProvider.tsx')
  const client = source('src/api/client.ts')
  assert.match(provider, /setStatus\('request-error'\)/)
  assert.match(provider, /const credential = await betaStorage\.getCredential\(\)/)
  assert.match(provider, /await verifyBeta\(credential, installationId\)/)
  assert.match(provider, /error\.code === 'BETA_REQUIRED'[\s\S]*?setStatus\('needs-activation'\)/)
  assert.doesNotMatch(provider, /betaAccessRequired\s*=\s*false/)
  assert.match(client, /safeDiagnosticText/)
  assert.doesNotMatch(client, /console\.log\([^\n]*(?:credential|accessToken|refreshToken|betaToken)/i)
})
