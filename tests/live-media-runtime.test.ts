import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import ts from 'typescript'
import * as liveMedia from '../src/lib/live-media'
import * as postCover from '../src/lib/post-cover'

const source = readFileSync(new URL('../src/components/LiveMedia.tsx', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText

test('native media component preserves cover, controls playback, and releases it on background and errors', async t => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const events = new Map<string, (value?: { status: string }) => void>()
  let appState: ((state: string) => void) | undefined
  let played = 0
  let released = 0
  let playerReleased = false
  let ended = 0
  let sessionGeneration = 1
  let sourceUri = ''
  let sourceHeaders: Record<string, string> | undefined
  const changes: boolean[] = []
  const player = {
    loop: true, muted: false, audioMixingMode: '', staysActiveInBackground: true,
    play() { played++ }, pause() { if (playerReleased) throw new Error('player already released') },
    addListener(name: string, callback: (value?: { status: string }) => void) {
      events.set(name, callback)
      return { remove() { events.delete(name) } }
    },
  }
  const modules: Record<string, unknown> = {
    react: React,
    'react/jsx-runtime': await import('react/jsx-runtime'),
    'expo-router': { useFocusEffect: (effect: React.EffectCallback) => React.useEffect(effect, [effect]) },
    'react-native': {
      AppState: { addEventListener: (_event: string, handler: (state: string) => void) => { appState = handler; return { remove() {} } } },
      Image: 'image', Pressable: 'button', Text: 'text', View: 'view',
      StyleSheet: { create: (value: object) => value, absoluteFill: { position: 'absolute' } },
    },
    'expo-video': { VideoView: 'video', useVideoPlayer: (input: { uri: string; headers?: Record<string, string> }, setup: (value: typeof player) => void) => {
      sourceUri = input.uri
      sourceHeaders = input.headers
      const [instance] = React.useState(() => { playerReleased = false; setup(player); return player })
      // Model useVideoPlayer's own unmount effect, which releases its native
      // shared object before the component's later passive-effect cleanup.
      React.useEffect(() => () => { playerReleased = true; released++ }, [instance])
      return instance
    } },
    '@/src/api/client': { apiClient: { getAccessToken: () => 'test-token', getProtectedMediaHeaders: () => ({ 'X-Test': 'client' }) } },
    '@/src/auth/AuthProvider': { useAuth: () => ({ sessionGeneration }) },
    '@/src/lib/live-media': liveMedia,
    '@/src/lib/post-cover': postCover,
    '@/src/lib/media-url': { resolveMediaUrl: (value: string) => value },
  }
  const module = { exports: {} as { LiveMedia: React.ComponentType<Record<string, unknown>>; stopLiveMedia: () => void } }
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => modules[name] })
  const id = 'asset_12345678'
  const props = {
    cover: `/api/media/live-photo/${id}/cover`, video: '/api/media/live-photo/other_98765432/video',
    onOpen() {}, onPlaybackEnd() { ended++ }, onPlaybackChange(playing: boolean) { changes.push(playing) },
  }
  let tree!: Renderer.ReactTestRenderer
  await act(async () => { tree = Renderer.create(React.createElement(module.exports.LiveMedia, props)) })
  t.after(async () => { await act(async () => tree.unmount()) })
  const button = (label: string) => tree.root.findAllByType('button' as React.ElementType).find(node => node.props.accessibilityLabel === label)!
  const coverSource = tree.root.findByType('image' as React.ElementType).props.source
  assert.ok(Array.isArray(coverSource), 'Android forwards protected image headers only from an array source')
  const coverUrl = new URL(coverSource[0].uri)
  assert.equal(coverUrl.pathname, `/api/media/live-photo/${id}/cover`)
  assert.ok(coverUrl.searchParams.get('ecfcNativeCoverScope'))
  assert.equal(coverUrl.href.includes('test-token'), false)
  assert.equal(coverSource[0].cache, 'reload')
  assert.equal(coverSource[0].headers.Authorization, 'Bearer test-token')
  assert.equal(tree.root.findAllByType('video' as React.ElementType).length, 0)

  await act(async () => button('播放动态照片').props.onPress())
  assert.equal(played, 1)
  assert.ok(sourceUri.endsWith(`/${id}/video`), 'video must belong to the displayed cover')
  assert.equal(sourceHeaders?.Authorization, 'Bearer test-token')
  assert.equal(player.audioMixingMode, 'mixWithOthers')
  assert.equal(player.staysActiveInBackground, false)
  assert.equal(tree.root.findByType('video' as React.ElementType).props.style[1].opacity, 0)
  await act(async () => tree.root.findByType('video' as React.ElementType).props.onFirstFrameRender())
  assert.equal(tree.root.findByType('video' as React.ElementType).props.style[1].opacity, 1)
  await act(async () => button('静音').props.onPress())
  assert.equal(player.muted, true)
  await act(async () => events.get('playToEnd')?.())
  assert.equal(ended, 0, 'muted playback cannot attest that audio was reviewed')
  assert.equal(tree.root.findAllByType('video' as React.ElementType).length, 0)

  await act(async () => button('播放动态照片').props.onPress())
  await act(async () => button('开启声音').props.onPress())
  await act(async () => events.get('playToEnd')?.())
  assert.equal(ended, 1)
  await act(async () => button('播放动态照片').props.onPress())
  await act(async () => events.get('statusChange')?.({ status: 'error' }))
  assert.ok(JSON.stringify(tree.toJSON()).includes('动态画面加载失败'))
  assert.equal(tree.root.findAllByType('image' as React.ElementType).length, 1)
  await act(async () => button('播放动态照片').props.onPress())
  await act(async () => appState?.('background'))
  assert.equal(tree.root.findAllByType('video' as React.ElementType).length, 0)
  await act(async () => button('查看帖子原图').props.onLongPress())
  assert.equal(tree.root.findAllByType('video' as React.ElementType).length, 1)
  sessionGeneration++
  await act(async () => tree.update(React.createElement(module.exports.LiveMedia, props)))
  const nextCover = tree.root.findByType('image' as React.ElementType).props.source[0]
  const nextCoverUrl = new URL(nextCover.uri)
  assert.equal(nextCoverUrl.pathname, coverUrl.pathname)
  assert.notEqual(nextCoverUrl.searchParams.get('ecfcNativeCoverScope'), coverUrl.searchParams.get('ecfcNativeCoverScope'))
  assert.equal(nextCover.headers.Authorization, 'Bearer test-token')
  assert.equal(tree.root.findAllByType('video' as React.ElementType).length, 0)
  assert.equal(changes.at(-1), false)
  assert.ok(released >= 4, 'each stopped player is released by the owning hook')
  const videoId='f60d70fc-46b2-4a43-a609-cf0b347601ea'
  const videoProps={cover:'/api/media/post-video/'+videoId+'/cover',video:'https://attacker.test/evil.mp4'}
  await act(async()=>tree.update(React.createElement(module.exports.LiveMedia,videoProps)))
  const ordinaryCover=tree.root.findByType('image' as React.ElementType).props.source[0]
  assert.equal(ordinaryCover.headers.Authorization,'Bearer test-token')
  assert.equal(tree.root.findAllByType('video' as React.ElementType).length,0)
  await act(async()=>button('播放视频').props.onPress())
  assert.ok(sourceUri.endsWith('/api/media/post-video/'+videoId+'/video'))
  assert.equal(sourceHeaders?.Authorization,'Bearer test-token')
  assert.equal(player.audioMixingMode,'doNotMix')
  assert.equal(tree.root.findByType('video' as React.ElementType).props.nativeControls,true)
  sessionGeneration++
  await act(async()=>tree.update(React.createElement(module.exports.LiveMedia,videoProps)))
  assert.equal(tree.root.findAllByType('video' as React.ElementType).length,0)
  await act(async()=>tree.update(React.createElement(module.exports.LiveMedia,{cover:'https://attacker.test/api/media/post-video/'+videoId+'/cover',video:'/api/media/post-video/'+videoId+'/video'})))
  assert.ok(!button('播放视频'))
})
