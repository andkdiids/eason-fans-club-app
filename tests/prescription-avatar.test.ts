import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { AsyncResourceCache } from '../src/lib/async-resource-cache'

function loadAvatarModule(fetchMock: (url: string, options: { credentials: string }) => Promise<unknown>) {
  const module = { exports: {} }
  const source = readFileSync(join(process.cwd(), 'src/lib/prescription-avatar.ts'), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const requireModule = (id: string) => {
    if (id === '@/src/lib/async-resource-cache') return { AsyncResourceCache }
    if (id === '@/src/lib/media-url') return { resolveMediaUrl: (url?: string | null) => url && /^https?:\/\//.test(url) ? url : null }
    if (id === '@shopify/react-native-skia') return { Skia: {
      Data: { fromBytes: () => ({ dispose() {} }) },
      Image: { MakeImageFromEncoded: () => ({ width: () => 80, height: () => 80, dispose() {} }) },
    } }
    throw new Error('Unexpected avatar dependency ' + id)
  }
  runInNewContext(code, { require: requireModule, module, exports: module.exports, fetch: fetchMock, AbortController, setTimeout, clearTimeout, Uint8Array })
  return (module.exports as { acquirePrescriptionAvatar: (url?: string | null) => Promise<{ value: unknown; release: () => void } | null> }).acquirePrescriptionAvatar
}

test('avatar requests are deduplicated, omit credentials and remain scoped to each URL', async () => {
  const calls: string[] = []
  const acquire = loadAvatarModule(async (url, options) => {
    calls.push(url)
    assert.equal(options.credentials, 'omit')
    return { ok: true, headers: { get: () => null }, arrayBuffer: async () => new Uint8Array([1, 2]).buffer }
  })
  const [first, second, other] = await Promise.all([
    acquire('https://example.test/a.png'), acquire('https://example.test/a.png'), acquire('https://example.test/b.png'),
  ])
  assert.equal(calls.length, 2)
  assert.equal(first?.value, second?.value)
  assert.notEqual(first?.value, other?.value)
  first?.release(); second?.release(); other?.release()
})

test('missing, invalid and failed avatar sources safely fall back and failed requests may retry', async () => {
  let calls = 0
  const acquire = loadAvatarModule(async () => {
    calls += 1
    if (calls === 1) return { ok: false }
    return { ok: true, headers: { get: () => null }, arrayBuffer: async () => new Uint8Array([1]).buffer }
  })
  assert.equal(await acquire(null), null)
  assert.equal(await acquire('javascript:alert(1)'), null)
  assert.equal(await acquire('https://example.test/a.png'), null)
  const recovered = await acquire('https://example.test/a.png')
  assert.ok(recovered)
  assert.equal(calls, 2)
  recovered.release()
})

test('oversized avatar responses are rejected before decoding', async () => {
  let read = false
  const acquire = loadAvatarModule(async () => ({
    ok: true, headers: { get: () => String(6 * 1024 * 1024) },
    arrayBuffer: async () => { read = true; return new ArrayBuffer(1) },
  }))
  assert.equal(await acquire('https://example.test/large.png'), null)
  assert.equal(read, false)
})
