import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { canRequestBadgeMotion, readBadgeMotion } from '../src/lib/badge-motion'
import { BadgesApi } from '../src/api/badges'
import type { ApiClient } from '../src/api/client'
import type { Badge } from '../src/types/badges'

const source = (path: string) => readFileSync(path, 'utf8')
const badge = { id: 'badge/1', hasMotion: true, visibility: 'PUBLIC', status: 'OBTAINED', isEnabled: true } as Badge

test('original GIF picker validates header, closes handle and passes the exact unmodified file', () => {
  const bytes = Buffer.from('GIF89a-original-frames')
  const opened: TestFile[] = []
  let closed = 0
  class TestFile {
    constructor(readonly uri: string) { opened.push(this) }
    get size() { return bytes.length }
    open(mode: number) {
      assert.equal(mode, 0)
      return { readBytes: (n: number) => this.uri === 'photo.png' ? Buffer.from('PNG!!!') : bytes.subarray(0, n), close: () => closed++ }
    }
  }
  const module = { exports: {} as typeof import('../src/lib/gif-original') }
  const js = ts.transpileModule(source('src/lib/gif-original.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  runInNewContext(js, { module, exports: module.exports, require: () => ({ File: TestFile, FileMode: { ReadOnly: 0 } }) })
  const helpers = module.exports
  assert.equal(helpers.ORIGINAL_GIF_PICKER.quality, 1)
  assert.equal(helpers.ORIGINAL_GIF_PICKER.allowsEditing, false)
  const result = helpers.openOriginalGif({ uri: 'original.gif', fileName: 'original.gif' })
  assert.equal(result.file, opened[0])
  assert.equal(result.size, bytes.length)
  assert.equal(result.name, 'original.gif')
  assert.equal(result.type, 'image/gif')
  assert.throws(() => helpers.openOriginalGif({ uri: 'photo.png' }), helpers.OriginalGifError)
  assert.equal(closed, 2)
})

test('only server-authorized non-gray public details can request motion', async () => {
  const calls: unknown[] = []
  const client = { get: async (...args: unknown[]) => { calls.push(args); return { url: 'https://media.example.test/motion.gif', expiresInSeconds: 60 } } } as unknown as ApiClient
  const api = new BadgesApi(client)
  assert.equal(canRequestBadgeMotion(badge), true)
  for (const overrides of [{ hasMotion: false }, { visibility: 'HIDDEN' }, { visibility: 'SECRET' }, { status: 'HIDDEN' }, { isGrayed: true }, { isEnabled: false }]) {
    assert.equal(await api.motion({ ...badge, ...overrides } as Badge), null)
  }
  assert.equal(calls.length, 0)
  assert.equal(await api.motion(badge), 'https://media.example.test/motion.gif')
  assert.deepEqual(calls, [['/api/badges/badge%2F1/motion', { authenticated: true }]])
  assert.equal(readBadgeMotion({ url: 'http://example.test/a.gif', expiresInSeconds: 60 }), null)
  assert.equal(readBadgeMotion({ url: 'https://example.test/a.gif', expiresInSeconds: 61 }), null)
  assert.equal(readBadgeMotion({ url: 'https://u:p@example.test/a.gif', expiresInSeconds: 60 }), null)
})

test('public profile and rich editor retain separate ordinary crop and original GIF paths', () => {
  const profile = source('app/profile-edit.tsx')
  assert.match(profile, /gif \? ORIGINAL_GIF_PICKER : \{ allowsEditing: true, aspect:/)
  assert.match(profile, /original\?\.file \?\? new File\(asset.uri\)/)
  const post = source('app/create-post.tsx')
  assert.match(post, /asGif \? ORIGINAL_GIF_PICKER : \{ quality: 0.82 \}/)
  assert.match(post, /original\?\.file \?\? new File\(asset.uri\)/)
  assert.match(post, /onPickGif=\{\(\) => pickRichImage\(true\)\}/)
  assert.match(source('app/badges/[badgeId].tsx'), /badgesApi\.motion\(badge\)/)
  assert.doesNotMatch(source('src/components/BadgeImage.tsx'), /badgesApi\.motion/)
})