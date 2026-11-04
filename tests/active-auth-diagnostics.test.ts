import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiClient, ApiError } from '@/src/api/client'
import { formatQaRequestFailure, getQaRequestFailureDetails, isQaDiagnosticBuildEnabled } from '@/src/lib/qa-diagnostics'

type CapturedRequest = {
  method?: string
  authorization: string | null
  credentials?: RequestCredentials
}

async function runUnauthorizedRequest(path: string) {
  const client = new ApiClient('https://api.example.test')
  client.configureAuthSession({
    getRefreshToken: async () => null,
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => { throw new Error('not used') },
  })
  client.setAccessToken('fixture-access-value')

  const oldFetch = globalThis.fetch
  const oldInfo = console.info
  const oldDiagnostics = process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS
  const requests: CapturedRequest[] = []
  const diagnostics: { scope: string; details: Record<string, unknown> }[] = []
  let requestError: unknown
  process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS = '1'
  globalThis.fetch = async (_input, init) => {
    requests.push({
      method: init?.method,
      authorization: new Headers(init?.headers).get('authorization'),
      credentials: init?.credentials,
    })
    return new Response(JSON.stringify({ ok: false, code: 'UNAUTHENTICATED', message: '请先登录' }), { status: 401 })
  }
  console.info = ((scope: unknown, details: unknown) => {
    if (typeof scope === 'string' && scope.startsWith('[ECFC QA] ') && details && typeof details === 'object') {
      diagnostics.push({ scope, details: details as Record<string, unknown> })
    }
  }) as typeof console.info

  try {
    await assert.rejects(client.get(path, { authenticated: true }), (error: unknown) => {
      requestError = error
      return error instanceof ApiError && error.status === 401
    })
  } finally {
    globalThis.fetch = oldFetch
    console.info = oldInfo
    if (oldDiagnostics === undefined) delete process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS
    else process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS = oldDiagnostics
  }
  return { requests, diagnostics, requestError }
}

test('Growth Bearer diagnostics expose only endpoint, auth presence, status and error class', async () => {
  const { requests, diagnostics, requestError } = await runUnauthorizedRequest('/api/growth')
  assert.equal(requests.length, 1)
  assert.equal(requests[0]?.method, 'GET')
  assert.equal(requests[0]?.authorization, 'Bearer fixture-access-value')
  assert.equal(requests[0]?.credentials, 'omit')

  const sent = diagnostics.find((item) => item.scope.endsWith('ACTIVE LOAD REQUEST'))
  const received = diagnostics.find((item) => item.scope.endsWith('ACTIVE LOAD RESPONSE'))
  assert.equal(sent?.details.endpoint, '/api/growth')
  assert.equal(sent?.details.authMode, 'BEARER')
  assert.equal(sent?.details.authTokenPresent, true)
  assert.equal(sent?.details.credentialsMode, 'OMIT')
  assert.equal(received?.details.status, 401)
  assert.equal(received?.details.errorClass, 'AUTH_ERROR')
  assert.equal((requestError as ApiError).requestTokenPresent, true)
  assert.deepEqual((requestError as ApiError).authRetryDiagnostic, {
    initialStatus: 401,
    refreshAttempted: true,
    retryTokenPresent: false,
  })
  assert.doesNotMatch(JSON.stringify(diagnostics), /fixture-access-value|请先登录/)
})

test('Ecenter GET diagnostics include token presence without logging credential or response body', async () => {
  const { requests, diagnostics } = await runUnauthorizedRequest('/api/users/me/e-center-preferences')
  assert.equal(requests[0]?.authorization, 'Bearer fixture-access-value')
  assert.equal(requests[0]?.credentials, 'omit')
  const received = diagnostics.find((item) => item.scope.endsWith('ECENTER LOAD'))
  assert.equal(received?.details.endpoint, 'https://api.example.test/api/users/me/e-center-preferences')
  assert.equal(received?.details.authMode, 'BEARER')
  assert.equal(received?.details.authTokenPresent, true)
  assert.equal(received?.details.status, 401)
  assert.equal(received?.details.responseCategory, 'AUTH_ERROR')
  assert.equal(received?.details.responseCode, 'UNAUTHENTICATED')
  assert.doesNotMatch(JSON.stringify(diagnostics), /fixture-access-value|请先登录/)
})

test('failed authenticated retry preserves initial and retry statuses without credential values', async () => {
  const client = new ApiClient('https://api.example.test')
  client.configureAuthSession({
    getRefreshToken: async () => 'fixture-refresh-value',
    saveRefreshToken: async () => undefined,
    clearRefreshToken: async () => undefined,
    refresh: async () => ({
      accessToken: 'fixture-refreshed-access',
      accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
      refreshToken: 'fixture-refreshed-refresh',
      refreshTokenExpiresAt: '2099-01-01T00:00:00.000Z',
    }),
  })
  client.setAccessToken('fixture-access-value')
  const oldFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return new Response(JSON.stringify({ ok: false, code: 'UNAUTHENTICATED' }), { status: 401 })
  }
  let requestError: unknown
  try {
    await assert.rejects(client.get('/api/growth', { authenticated: true }), (error: unknown) => {
      requestError = error
      return error instanceof ApiError && error.status === 401
    })
  } finally {
    globalThis.fetch = oldFetch
  }
  assert.equal(calls, 2)
  assert.equal((requestError as ApiError).requestTokenPresent, true)
  assert.deepEqual((requestError as ApiError).authRetryDiagnostic, {
    initialStatus: 401,
    refreshAttempted: true,
    retryTokenPresent: true,
    retryStatus: 401,
  })
  const details = getQaRequestFailureDetails(requestError, false)
  assert.deepEqual(details, {
    code: 'UNAUTHENTICATED',
    tokenPresent: true,
    initialStatus: 401,
    errorClass: 'AUTH_ERROR',
    refreshAttempted: 'YES',
    retryTokenPresent: 'YES',
    retryStatus: 401,
  })
  assert.equal(formatQaRequestFailure(details!), 'QA · Token YES · HTTP 401 · AUTH_ERROR · UNAUTHENTICATED · Refresh YES · Retry token YES · Retry HTTP 401')
  assert.doesNotMatch(JSON.stringify(details), /fixture-access-value|fixture-refreshed|fixture-refresh-value/)
})

test('temporary QA diagnostic visibility requires the explicit build flag', () => {
  const previous = process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS
  delete process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS
  assert.equal(isQaDiagnosticBuildEnabled(), false)
  process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS = '1'
  assert.equal(isQaDiagnosticBuildEnabled(), true)
  if (previous === undefined) delete process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS
  else process.env.EXPO_PUBLIC_ECFC_QA_DIAGNOSTICS = previous
})

test('technical QA diagnostics are not rendered in ordinary Active and Ecenter failure states', async () => {
  const { readFileSync } = await import('node:fs')
  const active = readFileSync('src/components/ActiveSyndromeOverlay.tsx', 'utf8')
  const ecenter = readFileSync('src/components/EcenterSheet.tsx', 'utf8')
  assert.doesNotMatch(active, /isQaDiagnosticBuildEnabled\(\) && qaFailureDetails/)
  assert.doesNotMatch(active, /testID="active-qa-diagnostic"/)
  assert.doesNotMatch(ecenter, /isQaDiagnosticBuildEnabled\(\) && qaLoadFailure/)
  assert.doesNotMatch(ecenter, /testID="e-center-qa-diagnostic"/)
})
