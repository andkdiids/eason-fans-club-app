import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { activateBeta } from '../src/api/beta'
import { ApiError } from '../src/api/client'
import { betaAccessErrorMessage } from '../src/beta/error-message'
import { isAppBetaGateRequired, mayUseCachedGateDisabledGrace } from '../src/beta/policy'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('FRESH_INSTALL_SHOWS_BETA_GATE=PASS', () => {
  const layout = source('app/_layout.tsx')
  const provider = source('src/beta/BetaAccessProvider.tsx')
  assert.match(provider, /if \(!credential\)[\s\S]*?setStatus\('needs-activation'\)/)
  assert.match(layout, /status !== 'valid' && status !== 'bypassed'[\s\S]*?return <BetaGateScreen \/>/)
})

test('BETA_GATE_BEFORE_AUTH=PASS and existing auth state cannot bypass an unverified device', () => {
  const layout = source('app/_layout.tsx')
  assert.match(layout, /function BetaAwareRoot[\s\S]*?if \(status !== 'valid' && status !== 'bypassed'\) return <BetaGateScreen \/>[\s\S]*?<AuthProvider>/)
  assert.match(layout, /<BetaAccessProvider>[\s\S]*<BetaAwareRoot[\s\S]*<\/BetaAccessProvider>/)
})

test('INVALID_CODE_REJECTED=PASS', async () => {
  const previousFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, code: 'BETA_INVALID', message: 'invalid' }), {
    status: 400,
    headers: { 'content-type': 'application/json' },
  })
  try {
    await assert.rejects(() => activateBeta('ECFC-ABCD-EFGH-JKLM', '00000000-0000-4000-8000-000000000000'), (error: unknown) => {
      assert.ok(error instanceof ApiError)
      assert.equal(error.code, 'BETA_INVALID')
      assert.equal(betaAccessErrorMessage(error), '内测码无效，请检查后重试')
      return true
    })
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('VALID_CODE_ACCEPTED=PASS and continues using the independent device credential', async () => {
  const previousFetch = globalThis.fetch
  const credential = 'c'.repeat(48)
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, credential, expiresAt: null }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
  try {
    assert.deepEqual(await activateBeta('ECFC-ABCD-EFGH-JKLM', '00000000-0000-4000-8000-000000000000'), { ok: true, credential, expiresAt: null })
  } finally {
    globalThis.fetch = previousFetch
  }
  const provider = source('src/beta/BetaAccessProvider.tsx')
  assert.match(provider, /await betaStorage\.setCredential\(response\.credential\)/)
  assert.match(provider, /setStatus\('valid'\)/)
})

test('BETA_ACCESS_PERSISTED=PASS and restart verifies stored device access without re-entry', () => {
  const storage = source('src/beta/storage.ts')
  const provider = source('src/beta/BetaAccessProvider.tsx')
  assert.match(storage, /SecureStore\.setItemAsync\(BETA_ACCESS_TOKEN_KEY/)
  assert.match(storage, /SecureStore\.getItemAsync\(BETA_ACCESS_TOKEN_KEY/)
  assert.match(provider, /const credential = await betaStorage\.getCredential\(\)[\s\S]*?await verifyBeta\(credential, installationId\)[\s\S]*?setStatus\('valid'\)/)
})

test('RELEASE_BUILD_DOES_NOT_BYPASS_GATE=PASS', () => {
  const config = JSON.parse(source('app.json')) as { expo: { version: string; android: { versionCode: number }; extra?: Record<string, unknown> } }
  const provider = source('src/beta/BetaAccessProvider.tsx')
  assert.match(config.expo.version, /^1\.0\.0-beta\.[1-9][0-9]*$/)
  assert.ok(Number.isSafeInteger(config.expo.android.versionCode) && config.expo.android.versionCode >= 54)
  assert.equal(config.expo.extra?.APP_BETA_GATE_ENABLED, 'YES')
  assert.equal(isAppBetaGateRequired(true, false), true)
  assert.equal(isAppBetaGateRequired(true, true), true)
  assert.equal(mayUseCachedGateDisabledGrace(true, true, true), false)
  assert.doesNotMatch(provider, /__DEV__/)
})

test('CANTONESE_HAS_NO_EXTRA_BETA_GATE=PASS', () => {
  const cantonese = source('app/cantonese/index.tsx') + source('app/cantonese/foundation.tsx') + source('app/cantonese/server-lesson/[lessonId].tsx')
  assert.doesNotMatch(cantonese, /BetaGateScreen|BetaAccessProvider|内测码/)
})

test('fresh Beta config and cache failures remain fail-closed for Beta 2', () => {
  assert.equal(isAppBetaGateRequired(true, false), true)
  assert.equal(mayUseCachedGateDisabledGrace(true, true, true), false)
  assert.equal(mayUseCachedGateDisabledGrace(false, true, true), true)
  assert.equal(mayUseCachedGateDisabledGrace(false, true, false), false)
})
