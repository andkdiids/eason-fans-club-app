import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('../src/api/live-photo.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText

test('upload retries keep their request ID, send both resources and poll only until ready', async () => {
  const uploads: { path: string; fields: [string, unknown, string?][]; options: { authenticated: boolean } }[] = []
  let polls = 0
  const asset = { id: 'asset_12345678', status: 'PROCESSING' }
  class TestFormData {
    fields: [string, unknown, string?][] = []
    append(key: string, value: unknown, name?: string) { this.fields.push([key, value, name]) }
  }
  class TestFile { constructor(public uri: string) {} }
  class TestApiError extends Error { constructor(public status: number, public code: string, message: string) { super(message) } }
  const modules: Record<string, unknown> = {
    'expo-file-system': { File: TestFile },
    './client': {
      ApiError: TestApiError,
      apiClient: {
        post: async (path: string, form: TestFormData, options: { authenticated: boolean }) => {
          uploads.push({ path, fields: form.fields, options })
          return { asset }
        },
        get: async () => ({ asset: { ...asset, status: ++polls === 1 ? 'PROCESSING' : 'READY' } }),
      },
    },
  }
  const module = { exports: {} as { livePhotoApi: {
    upload: (input: object) => Promise<unknown>
    waitUntilReady: (id: string, active: () => boolean) => Promise<{ status: string }>
  } } }
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => modules[name], FormData: TestFormData, setTimeout: (fn: () => void) => queueMicrotask(fn) })
  const input = { coverUri: 'cache/cover.heic', coverName: 'cover.heic', videoUri: 'cache/clip.mp4', videoName: 'clip.mp4', requestId: 'stable-request-123' }
  await module.exports.livePhotoApi.upload(input)
  await module.exports.livePhotoApi.upload(input)
  assert.equal(uploads.length, 2)
  for (const upload of uploads) {
    assert.equal(upload.path, '/api/media/live-photo')
    assert.equal(upload.options.authenticated, true)
    assert.equal(upload.fields.find(([key]) => key === 'requestId')?.[1], input.requestId)
    assert.equal((upload.fields.find(([key]) => key === 'cover')?.[1] as TestFile).uri, input.coverUri)
    assert.equal((upload.fields.find(([key]) => key === 'video')?.[1] as TestFile).uri, input.videoUri)
  }
  assert.equal((await module.exports.livePhotoApi.waitUntilReady(asset.id, () => true)).status, 'READY')
  assert.equal(polls, 2)
  await assert.rejects(module.exports.livePhotoApi.waitUntilReady(asset.id, () => false), /动态照片仍在处理/)
  assert.equal(polls, 2, 'an exited session cannot issue another status request')
})

test('hard deadline returns on a never-settling native live upload', async () => {
  class TestApiError extends Error { constructor(public status: number, public code: string, message: string) { super(message) } }
  const module = { exports: {} as { withNativeLivePhotoDeadline: (fn: () => Promise<unknown>, ms: number) => Promise<unknown> } }
  runInNewContext(js, {
    module, exports: module.exports,
    require: (name: string) => name === './client' ? { ApiError: TestApiError } : {},
    setTimeout, clearTimeout, Date,
  })
  await assert.rejects(module.exports.withNativeLivePhotoDeadline(() => new Promise(() => {}), 15), { code: 'LIVE_PHOTO_TIMEOUT' })
  assert.equal(await module.exports.withNativeLivePhotoDeadline(async () => 'ok', 200), 'ok')
})
