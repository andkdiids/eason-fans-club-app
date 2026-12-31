import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import {voiceAudioCoordinator} from '@/src/lib/voice-audio-coordinator'
import { env } from '@/src/config/env'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { MusicArtwork } from './MusicArtwork'
import { PlaybackQueueSheet } from './PlaybackQueueSheet'
import type { EasMusicSong } from '@/src/api/easmusic'
import { requireRequestedMusicPlayback, resolveEasMusicAudioSource } from './playback-source'
import { musicNative, requireMusicNative, type ListeningStats, type LocalMusicTrack, type MusicNativeState, type NativeMusicTrack } from './native'
import { syncListeningQueue } from './listening-sync'
import { musicPlaybackError } from './music-library'
import { EasMusicPlayerProvider as ExpoPlayerProvider, useEasMusicPlayer as useExpoPlayer } from './EasMusicExpoPlayer'

export type PlayerState = {
  current: (EasMusicSong & { source?: 'ONLINE' | 'LOCAL' }) | null
  queue: EasMusicSong[]; index: number; isPlaying: boolean; isBuffering: boolean; currentTime: number; duration: number; error: string | null
  repeatMode: string; shuffle: boolean; stats: ListeningStats | null; syncError: string | null
  play(song: EasMusicSong, queue?: EasMusicSong[]): Promise<void>
  playLocal(song: LocalMusicTrack, queue?: LocalMusicTrack[]): Promise<void>
  selectQueueItem(index: number): Promise<void>
  toggle(): void; next(): Promise<void>; previous(): Promise<void>; stop(): void
  seek(seconds: number): Promise<void>; setRepeat(mode: string): Promise<void>; setShuffle(value: boolean): Promise<void>
  refreshStats(): Promise<void>
}
const PlayerContext = createContext<PlayerState | null>(null)
const EMPTY: MusicNativeState = { trackId: null, index: 0, playing: false, buffering: false, position: 0, duration: 0, error: null, repeatMode: 'OFF', shuffle: false, queue: [] }
let identityOperations = Promise.resolve<unknown>(undefined)
function bindIdentity(owner: string | null) {
  identityOperations = identityOperations.catch(() => undefined).then(() => requireMusicNative().setIdentity(owner))
  return identityOperations
}
function songFromNative(track: NativeMusicTrack): EasMusicSong & { source: 'ONLINE' | 'LOCAL' } {
  return { id: track.id, title: track.title, artist: track.artist, coverUrl: track.artwork || null, source: track.source, playbackMode: track.source === 'ONLINE' ? (track.maxDuration == null ? 'FULL' : 'PREVIEW') : undefined }
}

function NativePlayerProvider({ children }: PropsWithChildren) {
  const { user, status: authStatus } = useAuth()
  const owner = authStatus === 'authenticated' ? user?.id || null : null
  const ownerRef = useRef(owner)
  const [state, setState] = useState<MusicNativeState>(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [stats, setStats] = useState<ListeningStats | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const generation = useRef(0)
  const mounted = useRef(true)
  const ready = useRef<Promise<unknown>>(Promise.resolve())
  const syncing = useRef(false)
  const onlineSongs = useRef<EasMusicSong[]>([])
  const retryOnline = useRef<{ song: EasMusicSong; queue: EasMusicSong[] } | null>(null)
  useLayoutEffect(() => {
    if (authStatus !== 'authenticated' && authStatus !== 'unauthenticated') return
    if (ownerRef.current === owner) return
    ownerRef.current = owner
    generation.current += 1
    onlineSongs.current = []
    retryOnline.current = null
    setState(EMPTY); setPreparing(false); setError(null)
  }, [owner, authStatus])
  useEffect(()=>voiceAudioCoordinator.registerMusic({suspend:async()=>{
    const native=musicNative;if(!native)return null
    generation.current+=1;setPreparing(false)
    const before=await native.getState(),identity=ownerRef.current
    if((!before.playing&&!before.buffering)||!before.trackId)return null
    await native.command({name:'pause'},before.ownerId??identity)
    return async()=>{const now=await native.getState();if(ownerRef.current===identity&&now.ownerId===before.ownerId&&now.trackId===before.trackId&&!now.playing)await native.command({name:'resume'},now.ownerId??identity)}
  }}),[])
  const refresh = useCallback(async () => {
    if (!musicNative) return
    const serial = generation.current; const identity = ownerRef.current
    const next = await musicNative.getState()
    if ((next.ownerId === undefined || next.ownerId === identity) && mounted.current && serial === generation.current && identity === ownerRef.current) setState({ ...next, error: musicPlaybackError(next.error) })
  }, [])
  const refreshStats = useCallback(async () => {
    const identity = ownerRef.current
    if (!identity || syncing.current || !musicNative) return
    syncing.current = true
    try {
      await ready.current
      const synced = await syncListeningQueue({
        owner: identity,
        currentOwner: () => mounted.current ? ownerRef.current : null,
        pending: id => requireMusicNative().getPendingEvents(id),
        upload: events => apiClient.post<{ ok: true; acknowledgedEventIds: string[]; rejectedEventIds?: string[]; stats: ListeningStats }>('/api/music/listening', { events }, { authenticated: true, headers: { "X-ECFC-Listening-Owner": identity } }),
        ack: (id, ids) => requireMusicNative().ackEvents(id, ids),
        reject: (id, ids) => requireMusicNative().rejectEvents(id, ids),
      })
      if (identity !== ownerRef.current || !mounted.current) return
      if (synced) setStats(synced)
      else {
        const response = await apiClient.get<{ ok: true; stats: ListeningStats }>('/api/music/listening', { authenticated: true })
        if (identity === ownerRef.current && mounted.current) setStats(response.stats)
      }
      if (mounted.current) setSyncError(null)
    } catch {
      if (mounted.current && identity === ownerRef.current) setSyncError('听歌记录已保存在本机，联网后会继续同步。')
    } finally { syncing.current = false }
  }, [])
  useEffect(() => {
    mounted.current = true
    let alive = true; let polling = false
    const poll = async () => {
      if (!alive || polling) return
      polling = true
      try { await refresh() } catch { /* Absence/error is presented when the user invokes playback. */ }
      finally { polling = false }
    }
    void poll()
    const timer = setInterval(() => void poll(), 500)
    return () => { alive = false; mounted.current = false; generation.current += 1; clearInterval(timer) }
  }, [refresh])
  useEffect(() => {
    generation.current += 1
    setStats(null); setSyncError(null); setError(null)
    // A transient offline restore is not logout. The service retains its last explicit owner.
    if (authStatus === 'authenticated' || authStatus === 'unauthenticated') {
      ready.current = bindIdentity(owner)
      void ready.current.then(() => refresh()).then(() => refreshStats()).catch(cause => setError(getUserFacingErrorMessage(cause, '播放服务暂时不可用。')))
    }
  }, [authStatus, owner, refresh, refreshStats])
  useEffect(() => {
    const timer = setInterval(() => void refreshStats(), 60_000)
    const subscription = AppState.addEventListener('change', value => { if (value === 'active') { void refresh(); void refreshStats() } })
    return () => { clearInterval(timer); subscription.remove() }
  }, [refresh, refreshStats])
  const command = useCallback(async (name: string, value?: number | boolean | string) => {
    const serial = generation.current; const identity = ownerRef.current
    try { await ready.current; if (!mounted.current || serial !== generation.current || identity !== ownerRef.current) return; const nativeOwner = identity ?? (await requireMusicNative().getState()).ownerId ?? null; if (!mounted.current || serial !== generation.current || identity !== ownerRef.current) return; await requireMusicNative().command({ name, value }, nativeOwner); await refresh() }
    catch (cause) { if (mounted.current) setError(getUserFacingErrorMessage(cause, '播放操作失败，请重试。')) }
  }, [refresh])
  const resolveOnline = useCallback(async (song: EasMusicSong): Promise<NativeMusicTrack> => {
    const response = await apiClient.get<{ ok: true; url: string; isFullPlayback: boolean }>(`/api/music/songs/${encodeURIComponent(song.id)}/playback`, { authenticated: Boolean(ownerRef.current) })
    requireRequestedMusicPlayback(song, response)
    const source = resolveEasMusicAudioSource({ response, apiBaseUrl: env.apiBaseUrl, accessToken: apiClient.getAccessToken(), songId: song.id })
    if (!source) throw new Error('音频地址或播放权限无效，请重新登录后重试。')
    return { id: song.id, source: 'ONLINE', uri: source.uri, headers: source.headers ? { ...apiClient.getProtectedMediaHeaders(), ...source.headers } : undefined, title: song.title, artist: song.artist, album: song.album?.name, artwork: song.coverUrl, maxDuration: response.isFullPlayback ? undefined : 60 }
  }, [])
  const play = useCallback(async (song: EasMusicSong, queue?: EasMusicSong[]) => {
    const serial = ++generation.current
    const identity = ownerRef.current
    await voiceAudioCoordinator.startMusic('easmusic')
    if (serial !== generation.current || identity !== ownerRef.current || !mounted.current) return
    const items = queue?.length ? queue : [song]
    onlineSongs.current = items
    retryOnline.current = { song, queue: items }
    setPreparing(true); setError(null)
    try {
      await ready.current
      if (serial !== generation.current || identity !== ownerRef.current || !mounted.current) return
      await requireMusicNative().command({ name: 'pause' }, identity)
      const selected = await resolveOnline(song)
      if (serial !== generation.current || identity !== ownerRef.current || !mounted.current) return
      await requireMusicNative().playQueue([selected], 0, identity)
      retryOnline.current = null
      await refresh()
      setPreparing(false)
      // Prepare remaining sources without delaying the selected song. Native service owns subsequent transitions.
      const resolved = new Map<string, NativeMusicTrack>([[song.id, selected]])
      let failures = 0
      const selectedIndex = items.findIndex(item => item.id === song.id)
      const work = [...items.slice(selectedIndex + 1), ...items.slice(0, Math.max(0, selectedIndex))].filter(item => item.id !== song.id)
      for (let start = 0; start < work.length; start += 6) {
        if (serial !== generation.current || identity !== ownerRef.current) return
        await Promise.all(work.slice(start, start + 6).map(async item => {
          if (resolved.has(item.id)) return
          try { resolved.set(item.id, await resolveOnline(item)) } catch { failures += 1 }
        }))
        if (start === 0 && serial === generation.current && identity === ownerRef.current && mounted.current) {
          const upcoming = items.flatMap(item => resolved.has(item.id) ? [resolved.get(item.id)!] : [])
          if (!upcoming.some(track => track.id === song.id)) upcoming.unshift(selected)
          await requireMusicNative().updateQueue(upcoming, upcoming.findIndex(track => track.id === song.id), identity)
          await refresh()
        }
      }
      if (serial !== generation.current || identity !== ownerRef.current || !mounted.current) return
      const tracks = items.flatMap(item => resolved.has(item.id) ? [resolved.get(item.id)!] : [])
      if (!tracks.some(track => track.id === song.id)) tracks.unshift(selected)
      await requireMusicNative().updateQueue(tracks, tracks.findIndex(track => track.id === song.id), identity)
      if (failures) setError(`队列中有 ${failures} 首暂不可播放，已保留可用歌曲。`)
      await refresh()
    } catch (cause) {
      if (serial === generation.current && mounted.current) setError(getUserFacingErrorMessage(cause, '音频加载失败，请检查网络后重试。'))
    } finally { if (serial === generation.current && mounted.current) setPreparing(false) }
  }, [refresh, resolveOnline])
  const playLocal = useCallback(async (song: LocalMusicTrack, queue?: LocalMusicTrack[]) => {
    const serial = ++generation.current; const identity = ownerRef.current
    await voiceAudioCoordinator.startMusic('easmusic')
    if (serial !== generation.current || identity !== ownerRef.current || !mounted.current) return
    onlineSongs.current = []; retryOnline.current = null; setPreparing(false); setError(null)
    try { await ready.current; if (!mounted.current || serial !== generation.current || identity !== ownerRef.current) return; const tracks = queue?.length ? queue : [song]; const nativeOwner = identity ?? (await requireMusicNative().getState()).ownerId ?? null; if (!mounted.current || serial !== generation.current || identity !== ownerRef.current) return; await requireMusicNative().playQueue(tracks, Math.max(0, tracks.findIndex(item => item.id === song.id)), nativeOwner); await refresh() }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '本地文件不可用，请重新选择文件授权。')) }
  }, [refresh])
  const selectQueueItem = useCallback(async (index: number) => {
    if (!Number.isInteger(index)) return
    const target=state.queue?.[index]
    if (!target) return
    const serial=generation.current, identity=ownerRef.current
    const current=()=>mounted.current&&serial===generation.current&&identity===ownerRef.current
    if (target.source==='ONLINE') {
      const resolved=state.queue.filter(track=>track.source==='ONLINE').map(track=>onlineSongs.current.find(song=>song.id===track.id) || songFromNative(track))
      const song=resolved.find(item=>item.id===target.id)
      if (song&&current()) await play(song,resolved)
      return
    }
    try {
      const library=await requireMusicNative().getLibrary()
      if (!current()) return
      const byId=new Map(library.map(track=>[track.id,track]))
      const queue=state.queue.filter(track=>track.source==='LOCAL').flatMap(track=>{const row=byId.get(track.id);return row?[row]:[]})
      const song=byId.get(target.id)
      if (song&&current()) await playLocal(song,queue)
    } catch(cause) { if(current())setError(getUserFacingErrorMessage(cause,'本地音乐暂时不可用')) }
  },[state.queue,play,playLocal])
  const active = state.queue?.[state.index] || state.queue?.find(item => item.id === state.trackId)
  const current = active ? songFromNative(active) : null
  const value = useMemo<PlayerState>(() => ({
    current, queue: (state.queue || []).map(songFromNative), index: state.index, isPlaying: state.playing, isBuffering: state.buffering || preparing,
    currentTime: state.position, duration: state.duration, error: error || state.error, stats, syncError: state.rejectedEventCount ? `有 ${state.rejectedEventCount} 条与其他设备重叠的记录未重复计入，原记录已保留在本机。` : syncError, repeatMode: state.repeatMode, shuffle: state.shuffle,
    play, playLocal, selectQueueItem, toggle: () => { if (error && retryOnline.current) { void play(retryOnline.current.song, retryOnline.current.queue); return } if ((state.error || error) && active?.source === 'ONLINE') { const song = onlineSongs.current.find(item => item.id === active.id); if (song) { void play(song, onlineSongs.current); return } } void (state.playing?voiceAudioCoordinator.userMusicAction():voiceAudioCoordinator.startMusic('easmusic')).then(()=>command(state.playing ? 'pause' : 'resume')).then(() => refreshStats()) },
    next: () => voiceAudioCoordinator.startMusic('easmusic').then(()=>command('next')), previous: () => voiceAudioCoordinator.startMusic('easmusic').then(()=>command('previous')), stop: () => {
      const serial = ++generation.current; const identity = ownerRef.current
      onlineSongs.current = []; retryOnline.current = null; setPreparing(false); setError(null)
      voiceAudioCoordinator.cancelMusicResume('easmusic')
      const stillCurrent = () => mounted.current && serial === generation.current && identity === ownerRef.current
      void voiceAudioCoordinator.userMusicAction().catch(() => undefined)
        .then(async () => { if (stillCurrent()) { await command('stop'); if (stillCurrent()) await refreshStats() } })
    },
    seek: seconds => voiceAudioCoordinator.userMusicAction().then(()=>command('seek', Math.max(0, Math.min(state.duration, seconds)))), setRepeat: mode => command('repeat', mode), setShuffle: flag => command('shuffle', flag), refreshStats,
  }), [current, state, preparing, error, stats, syncError, play, playLocal, selectQueueItem, active, command, refreshStats])
  return <PlayerContext.Provider value={value}>{children}{error || state.error ? <View accessibilityLiveRegion="polite" style={{ position: 'absolute', bottom: 90, left: 12, right: 12, padding: 12, backgroundColor: '#153A51', borderWidth: 1, borderColor: '#93C5FD', zIndex: 100 }}><Text style={{ color: '#FFFFFF' }}>{error || state.error}</Text><Pressable accessibilityRole="button" onPress={() => { setError(null); void command('pause') }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: '#BAE6FD' }}>暂停播放</Text></Pressable></View> : null}</PlayerContext.Provider>
}
function ExpoCompatibility({ children }: PropsWithChildren) {
  const legacy = useExpoPlayer()
  return <PlayerContext.Provider value={{ ...legacy, repeatMode: 'OFF', shuffle: false, stats: null, syncError: null, refreshStats: async () => undefined,
    playLocal: async () => undefined, selectQueueItem: async (index) => {const song=legacy.queue[index];if(song)await legacy.play(song,legacy.queue)}, seek: async () => undefined, setRepeat: async () => undefined, setShuffle: async () => undefined }}>{children}</PlayerContext.Provider>
}
export function EasMusicPlayerProvider({ children }: PropsWithChildren) {
  return Platform.OS === 'android' ? <NativePlayerProvider>{children}</NativePlayerProvider>
    : <ExpoPlayerProvider><ExpoCompatibility>{children}</ExpoCompatibility></ExpoPlayerProvider>
}
export function useEasMusicPlayer() {
  const context = useContext(PlayerContext)
  if (!context) throw new Error('EasMusic player is unavailable')
  return context
}
export function EasMusicMiniPlayer() {
  const player = useEasMusicPlayer(); const theme = useAppTheme(); const router = useRouter()
  const {sessionGeneration}=useAuth()
  const [queueSession,setQueueSession]=useState<number|null>(null)
  if (!player.current) return null
  return <View style={[styles.mini, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" accessibilityLabel="打开正在播放" onPress={() => router.push('/easmusic/player' as never)} style={styles.song}>
      <MusicArtwork uri={player.current.coverUrl} label={player.current.title} style={styles.cover} />
      <View style={styles.songText}><Text numberOfLines={1} style={{ color: theme.colors.text, fontWeight: '700' }}>{player.current.title}</Text><Text numberOfLines={1} style={{ color: theme.colors.textMuted }}>{player.isBuffering ? '正在加载…' : player.current.artist}</Text></View>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={player.isPlaying ? '暂停音乐' : '继续音乐'} onPress={player.toggle} style={styles.control}><Text style={{ color: theme.colors.accent }}>{player.isPlaying ? 'Ⅱ' : '▶'}</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="下一首" onPress={() => void player.next()} style={styles.control}><Text style={{ color: theme.colors.accent }}>›|</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="播放列表" onPress={()=>setQueueSession(sessionGeneration)} style={styles.control}><Text style={{color:theme.colors.accent,fontSize:22}}>≡</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="停止音乐" onPress={player.stop} style={styles.control}><Text style={{ color: theme.colors.textMuted }}>×</Text></Pressable>
    <PlaybackQueueSheet visible={queueSession===sessionGeneration} onClose={()=>setQueueSession(null)} player={player} />
  </View>
}
const styles = StyleSheet.create({ mini: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, minHeight: 58 }, song: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 }, cover: { width: 40, height: 40 }, songText: { flex: 1, minWidth: 0 }, control: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' } })
