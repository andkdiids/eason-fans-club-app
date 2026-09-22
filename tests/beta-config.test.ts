import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { ApiError } from '../src/api/client'
import { parseMobileConfig } from '../src/api/beta'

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
  assert.throws(() => parseMobileConfig(null), (error: unknown) => error instanceof ApiError && error.code === 'MOBILE_CONFIG_INVALID')
  assert.throws(() => parseMobileConfig({ betaAccessRequired: 'true' }), (error: unknown) => error instanceof ApiError && error.code === 'MOBILE_CONFIG_INVALID')
  assert.throws(() => parseMobileConfig({ message: 'bad gateway' }), (error: unknown) => error instanceof ApiError && error.code === 'MOBILE_CONFIG_INVALID')
})

test('Beta Gate keeps network failure blocking and preserves the existing credential flow', () => {
  const provider = source('src/beta/BetaAccessProvider.tsx')
  const client = source('src/api/client.ts')
  assert.match(provider, /setStatus\('network-error'\)/)
  assert.match(provider, /const credential = await betaStorage\.getCredential\(\)/)
  assert.match(provider, /await verifyBeta\(credential, installationId\)/)
  assert.doesNotMatch(provider, /betaAccessRequired\s*=\s*false/)
  assert.match(client, /safeDiagnosticText/)
  assert.doesNotMatch(client, /console\.log\([^\n]*(?:credential|accessToken|refreshToken|betaToken)/i)
})
