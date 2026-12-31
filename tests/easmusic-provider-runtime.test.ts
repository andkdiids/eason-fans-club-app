import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import {createVoiceAudioCoordinator} from '../src/lib/voice-audio-coordinator'

// Actual provider/hooks with a native boundary double. This is not a device/service test.
function harness() {
  const require = createRequire(import.meta.url)
  const React = require('react'); const renderer = require('react-test-renderer')
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  let auth: any = { status: 'authenticated', user: { id: 'owner-a' } }
  let state: any = { trackId: null, queue: [], index: 0, playing: false, buffering: false, position: 0, duration: 100, error: null, repeatMode: 'OFF', shuffle: false }
  const commands: any[] = []; const queues: any[] = []; const owners: any[] = []; const timers: (() => void)[] = []
  let appListener: (value: string) => void = () => undefined
  let resolveRequest: ((value: any) => void) | null = null
  let waitForMetadata = false
  let failMetadata = false
  let previewOnly = false
  const native = {
    setIdentity: async (owner: string | null) => { owners.push(owner); if (state.ownerId !== owner) state = { ...state, ownerId: owner, trackId: null, queue: [], playing: false } },
    playQueue: async (tracks: any[], index: number) => { queues.push(tracks); state = { ...state, queue: tracks, index, trackId: tracks[index].id, playing: true } },
    updateQueue: async (tracks: any[], index: number) => { state = { ...state, queue: tracks, index } },
    command: async (command: any) => { commands.push(command); if (command.name === 'pause' || command.name === 'stop') state.playing = false; if(command.name==='stop')state={...state,trackId:null,queue:[],index:-1,buffering:false}; if (command.name === 'resume') state.playing = true; if (command.name === 'seek') state.position = command.value; if (command.name === 'repeat') state.repeatMode = command.value; if (command.name === 'shuffle') state.shuffle = command.value },
    getState: async () => ({ ...state }), getPendingEvents: async () => [], ackEvents: async () => undefined,
  }
  const apiClient = { getAccessToken: () => 'account-token', getProtectedMediaHeaders: () => ({ 'X-ECFC-Client': 'android' }), get: async (url: string) => {
    if (url === '/api/music/listening') return { ok: true, stats: { todaySeconds: 0, totalSeconds: 0, localSeconds: 0, onlineSeconds: 0 } }
    if (failMetadata) throw new Error('网络暂时不可用')
    if (waitForMetadata) return new Promise(resolve => { resolveRequest = resolve })
    if (previewOnly) return {ok:true,url:'https://media.ecfc.fans/fixture-preview.mp3',isFullPlayback:false}
    const id = url.split('/')[4]; return { ok: true, url: `/api/music/songs/${id}/playback/audio`, isFullPlayback: true }
  } }
  const coordinator=createVoiceAudioCoordinator()
  const cache = new Map<string, any>()
  const load = (filename: string): any => {
    if (cache.has(filename)) return cache.get(filename)
    const module = { exports: {} }; cache.set(filename, module.exports)
    const mockedRequire = (id: string): any => {
      if (id === 'react' || id.startsWith('react/')) return require(id)
      if (id === 'react-native') return { Platform: { OS: 'android' }, AppState: { addEventListener: (_: string, fn: typeof appListener) => { appListener = fn; return { remove() {} } } }, View: 'View', Text: 'Text', Pressable: 'Pressable', StyleSheet: { create: (s: any) => s, hairlineWidth: 1 } }
      if (id === './MusicArtwork') return { MusicArtwork: 'MusicArtwork' }
      if (id === './PlaybackQueueSheet') return { PlaybackQueueSheet: 'PlaybackQueueSheet' }
      if (id === './native') return { musicNative: native, requireMusicNative: () => native }
      if (id === './EasMusicExpoPlayer') return { EasMusicPlayerProvider: 'UnusedExpoProvider', useEasMusicPlayer: () => { throw Error('Android must not create another player') } }
      if (id === '@/src/api/client') return { apiClient, getUserFacingErrorMessage: (e: Error) => e.message }
      if (id === '@/src/config/env') return { env: { apiBaseUrl: 'https://ecfc.fans' } }
      if (id === '@/src/auth/AuthProvider') return { useAuth: () => auth }
      if (id === '@/src/lib/voice-audio-coordinator') return {voiceAudioCoordinator:coordinator}
      if (id === '@/src/theme') return { useAppTheme: () => ({ colors: {} }) }
      if (id === '@/src/components/RemoteImage') return { RemoteImage: 'RemoteImage' }
      if (id === 'expo-router') return { useRouter: () => ({ push() {} }) }
      if (id.startsWith('.')) return load(path.resolve(path.dirname(filename), id) + '.ts')
      throw Error('Unexpected dependency ' + id)
    }
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    runInNewContext(code, { require: mockedRequire, module, exports: module.exports, URL, console, setInterval: (fn: () => void) => { timers.push(fn); return timers.length }, clearInterval() {} })
    return module.exports
  }
  const module = load(path.join(process.cwd(), 'src/features/easmusic/EasMusicPlayer.tsx'))
  let player: any; let tree: any
  const Probe = () => { player = module.useEasMusicPlayer(); return null }
  const element = () => React.createElement(module.EasMusicPlayerProvider, null, React.createElement(Probe))
  return {
    renderer, native, commands, queues, owners, coordinator,
    get player() { return player },
    mount: async () => { await renderer.act(async () => { tree = renderer.create(element()); await Promise.resolve() }) },
    unmount: async () => { await renderer.act(async () => tree.unmount()) },
    background: () => appListener('background'),
    switchOwner: async (id: string) => { auth = { ...auth, user: { id } }; await renderer.act(async () => { tree.update(element()); await Promise.resolve() }) },
    delayMetadata: () => { waitForMetadata = true },
    failMetadata: (value: boolean) => { failMetadata = value },
    previewOnly: (value: boolean) => { previewOnly = value },
    metadataReady: () => { assert.ok(resolveRequest); resolveRequest({ ok: true, url: '/api/music/songs/one/playback/audio', isFullPlayback: true }) },
  }
}
const song = { id: 'one', title: '授权音源', artist: '歌手', coverUrl: null }
test('actual Android provider uses one native queue, keeps background playback and routes seek/repeat/shuffle controls to the same engine', async () => {
  const h = harness(); await h.mount()
  await h.renderer.act(async () => { await h.player.play(song) })
  assert.equal(h.queues.length, 1); assert.equal(h.player.isPlaying, true)
  assert.equal(h.queues[0][0].uri, 'https://ecfc.fans/api/music/songs/one/playback/audio')
  assert.equal(h.queues[0][0].headers.Authorization, 'Bearer account-token')
  assert.equal(h.queues[0][0].maxDuration,undefined)
  assert.equal(h.player.current.playbackMode,'FULL')
  const before = h.commands.length; h.background(); assert.equal(h.commands.length, before)
  await h.renderer.act(async () => { await h.player.seek(40); await h.player.setRepeat('ONE'); await h.player.setShuffle(true) })
  assert.equal(h.player.currentTime, 40); assert.equal(h.player.repeatMode, 'ONE'); assert.equal(h.player.shuffle, true)
  await h.renderer.act(async () => { h.player.stop(); await Promise.resolve() })
  assert.equal(h.player.isPlaying, false)
  await h.unmount()
})
test('preview is capped, full intent refuses a silent downgrade and switching owner clears the old retry', async () => {
  const h=harness(); await h.mount(); h.previewOnly(true)
  await h.renderer.act(async()=>{await h.player.play(song)})
  assert.equal(h.queues[0][0].maxDuration,60)
  assert.equal(h.queues[0][0].headers,undefined)
  assert.equal(h.player.current.playbackMode,'PREVIEW')
  await h.renderer.act(async()=>{await h.player.play({...song,fullPlaybackAvailable:true})})
  assert.equal(h.queues.length,1)
  assert.match(h.player.error,/完整音频暂时不可用/)
  await h.switchOwner('owner-b')
  assert.equal(h.player.current,null)
  await h.renderer.act(async()=>{h.player.toggle();await Promise.resolve()})
  assert.equal(h.queues.length,1)
  await h.unmount()
})
test('an in-flight old-account online response cannot start playback after switching accounts', async () => {
  const h = harness(); await h.mount(); h.delayMetadata()
  let playing: Promise<void> | undefined
  await h.renderer.act(async () => { playing = h.player.play(song); await Promise.resolve() })
  await h.switchOwner('owner-b')
  await h.renderer.act(async () => { h.metadataReady(); await playing })
  assert.equal(h.queues.length, 0); assert.equal(h.owners.at(-1), 'owner-b')
  await h.unmount()
})
test('local playback submits only the device library source to the existing service without resolving an online URL', async () => {
  const h = harness(); await h.mount(); h.delayMetadata()
  const local = { ...song, id: 'local', source: 'LOCAL', uri: 'content://authorized/song', duration: 100, importedAt: 1 }
  await h.renderer.act(async () => { await h.player.playLocal(local) })
  assert.equal(h.queues[0][0].source, 'LOCAL'); assert.equal(h.player.current.source, 'LOCAL'); assert.equal(h.player.isPlaying, true)
  assert.equal(h.queues[0][0].headers, undefined)
  await h.unmount()
})

test('failed online resolution shows an error without false playing and a subsequent user retry recovers', async () => {
  const h = harness(); await h.mount(); h.failMetadata(true)
  await h.renderer.act(async () => { await h.player.play(song) })
  assert.equal(h.queues.length, 0); assert.equal(h.player.isPlaying, false); assert.match(h.player.error, /网络暂时不可用/)
  h.failMetadata(false)
  await h.renderer.act(async () => { await h.player.play(song) })
  assert.equal(h.queues.length, 1); assert.equal(h.player.isPlaying, true); assert.equal(h.player.error, null)
  await h.unmount()
})
test('switching from a pending online song to local music fences the stale online response', async () => {
  const h = harness(); await h.mount(); h.delayMetadata()
  let request: Promise<void> | undefined
  await h.renderer.act(async () => { request = h.player.play(song); await Promise.resolve() })
  await h.renderer.act(async () => { await h.player.playLocal({ ...song, id: 'local-only', source: 'LOCAL', uri: 'content://chosen/local', duration: 42, importedAt: 1 }) })
  await h.renderer.act(async () => { h.metadataReady(); await request })
  assert.equal(h.queues.length, 1); assert.equal(h.queues[0][0].source, 'LOCAL'); assert.equal(h.player.current.id, 'local-only')
  await h.unmount()
})


test('real Android provider and voice coordinator pause and resume only the same music session', async () => {
  const h=harness();await h.mount()
  await h.renderer.act(async()=>{await h.player.play(song)})
  const before=h.commands.length
  let lease=0
  await h.renderer.act(async()=>{lease=await h.coordinator.claim(()=>{})})
  assert.equal(h.commands.at(-1).name,'pause')
  await h.renderer.act(async()=>{await h.coordinator.release(lease)})
  assert.equal(h.commands.at(-1).name,'resume')
  assert.equal(h.commands.length,before+2)
  await h.renderer.act(async()=>{lease=await h.coordinator.claim(()=>{})})
  await h.switchOwner('owner-b')
  const afterSwitch=h.commands.length
  await h.renderer.act(async()=>{await h.coordinator.release(lease)})
  assert.equal(h.commands.length,afterSwitch,'old voice preview cannot resume the previous account')
  await h.unmount()
})

test('closing music while metadata is pending cancels the old play and repeated clear leaves the mini-player empty', async () => {
  const h=harness();await h.mount();h.delayMetadata()
  let pending:Promise<void>|undefined
  await h.renderer.act(async()=>{pending=h.player.play(song);await Promise.resolve()})
  await h.renderer.act(async()=>{h.player.stop();h.player.stop();await Promise.resolve()})
  await h.renderer.act(async()=>{h.metadataReady();await pending})
  assert.equal(h.queues.length,0);assert.equal(h.player.current,null);assert.equal(h.player.isPlaying,false)
  await h.unmount()
})

test('selecting an online queue entry resolves only that song through the active playback API', async () => {
  const h = harness(); await h.mount()
  const second={...song,id:'two',title:'Synthetic second'}
  await h.renderer.act(async()=>{await h.player.play(song,[song,second])})
  assert.equal(h.player.queue.length,2)
  await h.renderer.act(async()=>{await h.player.selectQueueItem(1)})
  assert.equal(h.player.current.id,'two')
  assert.equal(h.queues.at(-1)[0].uri,'https://ecfc.fans/api/music/songs/two/playback/audio')
  assert.equal(h.queues.at(-1)[0].headers.Authorization,'Bearer account-token')
  await h.switchOwner('owner-b')
  const count=h.queues.length
  await h.renderer.act(async()=>{await h.player.selectQueueItem(1)})
  assert.equal(h.queues.length,count)
  await h.unmount()
})
