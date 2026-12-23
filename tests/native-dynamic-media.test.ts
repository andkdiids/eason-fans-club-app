import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { canRequestBadgeMotion, readBadgeMotion } from '../src/lib/badge-motion'
import { BadgesApi } from '../src/api/badges'
import type { ApiClient } from '../src/api/client'
import { equippedFrameGeometry, readEquippedFrame } from '../src/lib/equipped-avatar-frame'
import { advanceOriginalBadgeFrame } from '../src/lib/original-badge-frame-clock'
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
  assert.match(post, /<PostRichTextEditor[^>]*[\s\S]*?onPickGif=\{\(\) => pickRichImage\(true\)\} disabled=\{publishing \|\| submitPending\}/)
  assert.match(source('app/badges/[badgeId].tsx'), /badgesApi\.motion\(badge\)/)
  assert.doesNotMatch(source('src/components/BadgeImage.tsx'), /badgesApi\.motion/)
})
test('viewer displays first frame, honors unequal native durations, repetition and exact terminal frame', () => {
  const durations = [30, 80, 20, 30, 80, 20]
  let index = 0
  let advances = 0
  const disposed: number[] = []
  const frames = durations.map((_, n) => ({ n, dispose: () => disposed.push(n) }))
  const decoder = { currentFrameDuration: () => durations[index], getCurrentFrame: () => frames[index], decodeNextFrame: () => { advances++; if (index === durations.length - 1) return -1; index++; return durations[index] } }
  const frame = { value: null as typeof frames[number] | null }, deadline = { value: -1 }, finished = { value: false }
  const tick = (time: number) => advanceOriginalBadgeFrame(decoder, time, frame, deadline, finished)
  tick(0); assert.equal(frame.value?.n, 0); assert.equal(advances, 0)
  tick(29); assert.equal(frame.value?.n, 0)
  tick(30); assert.equal(frame.value?.n, 1)
  tick(109); assert.equal(frame.value?.n, 1)
  tick(110); assert.equal(frame.value?.n, 2)
  tick(130); assert.equal(frame.value?.n, 3)
  tick(160); assert.equal(frame.value?.n, 4)
  tick(240); assert.equal(frame.value?.n, 5)
  tick(260); assert.equal(finished.value, true); assert.equal(frame.value?.n, 5)
  tick(500); assert.equal(advances, 6)
  assert.deepEqual(disposed, [0,1,2,3,4])
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  assert.match(material, /<SkiaImage image=\{artwork\}/)
  assert.match(material, /<Specular \{\.\.\.props\} image=\{artwork\}/)
  assert.match(material, /props.mode === 'viewer' && props.owned && props.motionUri/)
})
test('profile avatar frame uses exact UID keyed server result, real geometry and no inferred asset', () => {
  const frame = { frameId: 'f1', name: 'animated', imageUrl: 'https://media.example.test/frame.gif', avatarScale: .5, frameScale: 1, avatarOffsetX: 10, avatarOffsetY: -5 }
  const response = { frames: { '27': frame } }
  assert.equal(readEquippedFrame(response, 74), null)
  assert.equal(readEquippedFrame(response, 27), frame)
  assert.deepEqual(equippedFrameGeometry(50, frame), { size: 100, left: -35, top: -20 })
  assert.equal(readEquippedFrame({ frames: { '27': { ...frame, avatarScale: 0 } } }, 27), null)
  const profile = source('src/components/FullProfileView.tsx')
  const avatar = source('src/components/FramedAvatar.tsx')
  assert.match(profile, /<FramedAvatar uid=\{profile.uid\}/)
  assert.match(avatar, /\/api\/avatar-frames\/equipped\?uids=/)
  assert.match(avatar, /record\?\.key === key/)
  assert.match(avatar, /resizeMode="contain"/)
})

test('Android prebuild plugin enables Fresco full animated GIF and WebP codecs idempotently', () => {
  const module = { exports: null as null | ((config: unknown) => unknown) }
  const properties = [{ type: 'property', key: 'expo.webp.animated', value: 'false' }]
  const config = { modResults: properties }
  runInNewContext(source('plugins/withAnimatedWebp.js'), { module, require: () => ({ withGradleProperties: (value: unknown, mod: (value: unknown) => unknown) => mod(value) }) })
  module.exports!(config); module.exports!(config)
  for (const key of ['expo.gif.enabled', 'expo.webp.enabled', 'expo.webp.animated']) {
    assert.equal(properties.filter(row => row.key === key).length, 1)
    assert.equal(properties.find(row => row.key === key)?.value, 'true')
  }
  assert.match(source('app.json'), /withAnimatedWebp/)
})
test('authorization is network/lifecycle state, never scheduled by the renderer', () => {
  const material = source('src/components/angel-gift/BadgeMaterial.tsx')
  const authorization = source('src/components/angel-gift/useAuthorizedBadgeMotion.ts')
  assert.doesNotMatch(material, /setState|setMotion/)
  assert.match(material, /useAuthorizedBadgeMotion\(badge, detailsVisible\)/)
  assert.match(authorization, /useFocusEffect/)
  assert.match(authorization, /!badge.isOwned \|\| badge.isHidden \|\| detailsVisible/)
  assert.match(authorization, /generation !== apiClient.getSessionGeneration\(\)/)
  assert.match(authorization, /active && uri && generation === apiClient.getSessionGeneration\(\)/)
  assert.doesNotMatch(authorization, /useFrameCallback|requestAnimationFrame|setInterval/)
  assert.match(source('src/components/angel-gift/useOriginalBadgeFrames.ts'), /advanceOriginalBadgeFrame\(decoder, info.timestamp, frame, deadline, finished\)/)
})
test('actual authorized motion hook discards a stale account detail and an unfocused motion response', async () => {
  type Visible = import('../src/types/angel-gift').AngelGiftVisibleBadge
  type Result = { badge: Badge }
  const pendingDetails: ((value: Result) => void)[] = []
  const pendingMotion: ((value: string | null) => void)[] = []
  let generation = 10
  let state: { key: string; uri: string } | null = null
  let focus: (() => (() => void) | undefined) | undefined
  const modules: Record<string, unknown> = {
    react: { useCallback: (callback: unknown) => callback, useState: () => [state, (value: typeof state) => { state = value }] },
    'expo-router': { useFocusEffect: (callback: typeof focus) => { focus = callback } },
    '@/src/auth/AuthProvider': { useAuth: () => ({ sessionGeneration: generation }) },
    '@/src/api/client': { apiClient: { getSessionGeneration: () => generation } },
    '@/src/api/badges': { badgesApi: {
      detail: () => new Promise<Result>(resolve => pendingDetails.push(resolve)),
      motion: () => new Promise<string | null>(resolve => pendingMotion.push(resolve)),
    } },
  }
  const module = { exports: {} as typeof import('../src/components/angel-gift/useAuthorizedBadgeMotion') }
  const js = ts.transpileModule(source('src/components/angel-gift/useAuthorizedBadgeMotion.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => modules[name] })
  const visible = { id: 'badge/1', name: 'badge', isOwned: true, isHidden: false, imageUrl: null, rarity: 'COMMON', obtainedAt: null } as Visible
  const render = () => module.exports.useAuthorizedBadgeMotion(visible, false)
  const flush = () => new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(render(), null)
  const oldCleanup = focus!()!
  generation++
  pendingDetails.shift()!({ badge })
  await flush()
  assert.equal(pendingMotion.length, 0)
  oldCleanup()
  render()
  const blur = focus!()!
  pendingDetails.shift()!({ badge })
  await flush()
  assert.equal(pendingMotion.length, 1)
  blur()
  pendingMotion.shift()!('https://media.example.test/old.gif')
  await flush()
  assert.equal(render(), null)
  const cleanup = focus!()!
  pendingDetails.shift()!({ badge })
  await flush()
  pendingMotion.shift()!('https://media.example.test/new.gif')
  await flush()
  assert.equal(render(), 'https://media.example.test/new.gif')
  generation++
  assert.equal(render(), null)
  cleanup()
})