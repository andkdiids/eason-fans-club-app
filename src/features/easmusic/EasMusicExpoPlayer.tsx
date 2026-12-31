import {voiceAudioCoordinator} from '@/src/lib/voice-audio-coordinator'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { env } from '@/src/config/env'
import { replaceAudioSource, pauseAudio } from '@/src/lib/audio-player'
import { RemoteImage } from '@/src/components/RemoteImage'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'
import type { EasMusicSong } from '@/src/api/easmusic'
import { requireRequestedMusicPlayback, resolveEasMusicAudioSource } from '@/src/features/easmusic/playback-source'

type MusicPlayerState = {
  current: EasMusicSong | null
  queue: EasMusicSong[]
  index: number
  isPlaying: boolean
  isBuffering: boolean
  currentTime: number
  duration: number
  error: string | null
  play: (song: EasMusicSong, queue?: EasMusicSong[]) => Promise<void>
  toggle: () => void
  next: () => Promise<void>
  previous: () => Promise<void>
  stop: () => void
}

const PlayerContext = createContext<MusicPlayerState | null>(null)

export function EasMusicPlayerProvider({ children }: PropsWithChildren) {
  const player = useAudioPlayer(null, { updateInterval: 250 })
  const status = useAudioPlayerStatus(player)
  const { status: authStatus, user, sessionGeneration } = useAuth()
  const [current, setCurrent] = useState<EasMusicSong | null>(null)
  const [queue, setQueue] = useState<EasMusicSong[]>([])
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const play = useCallback(async (song: EasMusicSong, nextQueue?: EasMusicSong[]) => {
    const currentRequest = ++requestId.current
    await voiceAudioCoordinator.startMusic('easmusic')
    if (currentRequest !== requestId.current) return
    const items = nextQueue?.length ? nextQueue : [song]
    const nextIndex = Math.max(0, items.findIndex((item) => item.id === song.id))
    setError(null)
    pauseAudio(player)
    setCurrent(null)
    setQueue(items)
    setIndex(nextIndex)
    try {
      const result = await apiClient.get<{ ok: true; url: string; isFullPlayback: boolean }>(
        `/api/music/songs/${encodeURIComponent(song.id)}/playback`,
        { authenticated: authStatus === 'authenticated' },
      )
      if (currentRequest !== requestId.current) return
      requireRequestedMusicPlayback(song, result)
      const source = resolveEasMusicAudioSource({
        response: result,
        apiBaseUrl: env.apiBaseUrl,
        accessToken: apiClient.getAccessToken(),
        songId: song.id,
      })
      if (!source) {
        setError(result.isFullPlayback && !apiClient.getAccessToken()
          ? '登录状态已失效，请重新登录后重试。'
          : '暂时无法播放这首歌曲，请稍后重试。')
        return
      }
      await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false })
      if (currentRequest !== requestId.current) return
      if (!replaceAudioSource(player, source)) {
        setError('暂时无法播放这首歌曲，请稍后重试。')
        return
      }
      setCurrent({...song, playbackMode: result.isFullPlayback ? 'FULL' : 'PREVIEW'})
      player.play()
    } catch (cause) {
      if (currentRequest !== requestId.current) return
      setError(getUserFacingErrorMessage(cause, '暂时无法播放这首歌曲，请稍后重试。'))
    }
  }, [authStatus, player])

  const move = useCallback(async (step: number) => {
    if (queue.length < 2) return
    const nextIndex = (index + step + queue.length) % queue.length
    setIndex(nextIndex)
    await play(queue[nextIndex], queue)
  }, [index, play, queue])

  const voiceMusicIdentity=(user?.id??'')+':'+sessionGeneration
  useLayoutEffect(()=>{ requestId.current += 1; pauseAudio(player); setCurrent(null); setQueue([]); setIndex(0); setError(null) },[player,voiceMusicIdentity])
  const musicState=useRef({id:current?.id,playing:status.playing,buffering:status.isBuffering,identity:voiceMusicIdentity})
  useLayoutEffect(()=>{musicState.current={id:current?.id,playing:status.playing,buffering:status.isBuffering,identity:voiceMusicIdentity}},[current?.id,status.playing,status.isBuffering,voiceMusicIdentity])
  useEffect(()=>voiceAudioCoordinator.registerMusic({suspend:async()=>{
    const before=musicState.current
    requestId.current+=1
    if((!before.playing&&!before.buffering)||!before.id)return null
    pauseAudio(player)
    return ()=>{if(AppState.currentState==='active'&&musicState.current.identity===before.identity&&musicState.current.id===before.id&&!musicState.current.playing)player.play()}
  }}),[player])
  const toggle = useCallback(() => {
    void (status.playing?voiceAudioCoordinator.userMusicAction():voiceAudioCoordinator.startMusic('easmusic')).then(()=>{if(status.playing)pauseAudio(player);else if(current)player.play()})
  }, [current, player, status.playing])

  const stop = useCallback(() => {
    void voiceAudioCoordinator.userMusicAction().then(()=>pauseAudio(player))
    requestId.current += 1
    setCurrent(null)
    setQueue([])
    setIndex(0)
    setError(null)
  }, [player])

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => undefined)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pauseAudio(player)
    })
    return () => {
      requestId.current += 1
      subscription.remove()
      pauseAudio(player)
    }
  }, [player])

  const value = useMemo<MusicPlayerState>(() => ({
    current, queue, index, isPlaying: status.playing, isBuffering: status.isBuffering,
    currentTime: status.currentTime, duration: status.duration, error,
    play, toggle, next: () => move(1), previous: () => move(-1), stop,
  }), [current, queue, index, status.playing, status.isBuffering, status.currentTime, status.duration, error, play, toggle, move, stop])

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
}

export function useEasMusicPlayer() {
  const context = useContext(PlayerContext)
  if (!context) throw new Error('EasMusic player is unavailable')
  return context
}

export function EasMusicMiniPlayer() {
  const theme = useAppTheme()
  const router = useRouter()
  const { current, isPlaying, isBuffering, toggle, next, previous, stop } = useEasMusicPlayer()
  if (!current) return null
  return <View style={[styles.mini, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
    <Pressable accessibilityRole="button" accessibilityLabel="打开正在试听的歌曲" onPress={() => router.push(`/easmusic/song/${encodeURIComponent(current.id)}`)} style={styles.song}>
      <RemoteImage uri={current.coverUrl} label={current.title} style={styles.cover} />
      <View style={styles.songText}>
        <Text numberOfLines={1} style={[styles.title, { color: theme.colors.text }]}>{current.title}</Text>
        <Text numberOfLines={1} style={[styles.artist, { color: theme.colors.textMuted }]}>{isBuffering ? '正在准备试听…' : current.artist}</Text>
      </View>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="上一首试听" onPress={() => void previous()} style={styles.control}><Text style={{ color: theme.colors.text }}>‹</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={isPlaying ? '暂停试听' : '继续试听'} onPress={toggle} style={styles.control}><Text style={{ color: theme.colors.accent }}>{isPlaying ? 'Ⅱ' : '▶'}</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="下一首试听" onPress={() => void next()} style={styles.control}><Text style={{ color: theme.colors.text }}>›</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="关闭试听栏" onPress={stop} style={styles.close}><Text style={{ color: theme.colors.textMuted }}>×</Text></Pressable>
  </View>
}

const styles = StyleSheet.create({
  mini: { minHeight: 58, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center' },
  song: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 },
  cover: { width: 38, height: 38 },
  songText: { flex: 1, minWidth: 0 },
  title: { fontSize: 13, fontWeight: '700' },
  artist: { fontSize: 11, marginTop: 3 },
  control: { width: 34, height: 42, alignItems: 'center', justifyContent: 'center' },
  close: { width: 28, height: 42, alignItems: 'center', justifyContent: 'center' },
})
