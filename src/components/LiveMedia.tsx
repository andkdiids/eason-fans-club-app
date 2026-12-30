import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { AppState, Image, Pressable, StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native'
import { VideoView, useVideoPlayer } from 'expo-video'
import { apiClient } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { livePhotoId, livePhotoUrl } from '@/src/lib/live-media'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { ordinaryPostVideoUrl, scopedPostCoverSource } from '@/src/lib/post-cover'

const listeners = new Set<() => void>()

export function stopLiveMedia() {
  for (const close of listeners) close()
}

function Clip({ uri, headers, muted, ordinary, onEnd, onError }: {
  uri: string
  headers?: Record<string, string>
  muted: boolean
  ordinary: boolean
  onEnd: () => void
  onError: () => void
}) {
  const [firstFrame, setFirstFrame] = useState(false)
  const player = useVideoPlayer({ uri, headers }, instance => {
    instance.loop = false
    instance.muted = muted
    instance.audioMixingMode = ordinary?'doNotMix':'mixWithOthers'
    instance.staysActiveInBackground = false
    instance.play()
  })
  useEffect(() => {
    // expo-video exposes mute as a mutable property on its native player.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = muted
  }, [player, muted])
  useEffect(() => {
    const ended = player.addListener('playToEnd', onEnd)
    const status = player.addListener('statusChange', event => { if (event.status === 'error') onError() })
    // useVideoPlayer owns and releases the native player on unmount. Its
    // cleanup can run before this effect, so calling pause here can use an
    // already-released shared object on Android.
    return () => { ended.remove(); status.remove() }
  }, [onEnd, onError, player])
  return <VideoView player={player} nativeControls={ordinary} contentFit="contain" surfaceType="textureView"
    onFirstFrameRender={() => setFirstFrame(true)} style={[StyleSheet.absoluteFill, { opacity: firstFrame ? 1 : 0 }]} />
}

export function LiveMedia({ cover, video, style, imageStyle, onOpen, onLongPress, onPlaybackEnd, onCoverError, onPlaybackChange, onSize, active = true }: {
  cover: string
  video?: string | null
  style?: StyleProp<ViewStyle>
  imageStyle?: StyleProp<ImageStyle>
  onOpen?: () => void
  onPlaybackEnd?: () => void
  onCoverError?: () => void
  onPlaybackChange?: (playing: boolean) => void
  active?: boolean
  onSize?: (width: number, height: number) => void
  onLongPress?: () => void
}) {
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)
  const { sessionGeneration } = useAuth()
  const callbacks = useRef({ onPlaybackChange, onPlaybackEnd })
  useLayoutEffect(() => { callbacks.current = { onPlaybackChange, onPlaybackEnd } }, [onPlaybackChange, onPlaybackEnd])
  // The displayed cover is authoritative: never substitute a different
  // asset merely because a response included an unrelated video URL.
  const id = livePhotoId(cover)
  const imageUri = id ? livePhotoUrl(id, 'cover') : resolveMediaUrl(cover)
  const ordinaryUri=ordinaryPostVideoUrl(cover)
  const ordinary=Boolean(ordinaryUri)
  const videoUri = id ? livePhotoUrl(id, 'video') : ordinaryUri
  const protectedMedia=Boolean(id||ordinaryUri)
  const token = protectedMedia ? apiClient.getAccessToken() : null
  const mediaHeaders=protectedMedia?apiClient.getProtectedMediaHeaders():{}
  const headers = protectedMedia ? { ...mediaHeaders, ...(token ? { Authorization: `Bearer ${token}` } : {}) } : undefined
  const coverSource = scopedPostCoverSource(imageUri, sessionGeneration, token, mediaHeaders)
  const stop = useCallback(() => { setPlaying(false); callbacks.current.onPlaybackChange?.(false) }, [])
  const mutedRef = useRef(muted)
  useLayoutEffect(() => { mutedRef.current = muted }, [muted])
  const end = useCallback(() => {
    stop()
    if (!mutedRef.current) callbacks.current.onPlaybackEnd?.()
  }, [stop])
  const fail = useCallback(() => { stop(); setVideoFailed(true) }, [stop])

  useEffect(() => {
    listeners.add(stop)
    return () => { listeners.delete(stop) }
  }, [stop])
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') stop() })
    return () => subscription.remove()
  }, [stop])
  useFocusEffect(useCallback(() => () => stop(), [stop]))
  useEffect(() => { if (!active) stop() }, [active, stop])
  useEffect(() => { stop() }, [sessionGeneration, stop])
  useEffect(() => { stop(); setImageFailed(false); setVideoFailed(false) }, [cover, video, sessionGeneration, stop])

  const play = () => {
    if (!videoUri || !active) return
    stopLiveMedia()
    setVideoFailed(false)
    setPlaying(true)
    onPlaybackChange?.(true)
  }

  return <View style={[styles.frame, style]}>
    {/* Android's native Image forwards request headers from an array source. */}
    {coverSource && !imageFailed ? <Image key={sessionGeneration + ':' + coverSource.uri} source={[coverSource]} resizeMode="contain"
      accessibilityLabel="帖子图片" onError={() => { setImageFailed(true); onCoverError?.() }}
      onLoad={({ nativeEvent: { source } }) => { if (source.width > 0 && source.height > 0) onSize?.(source.width, source.height) }}
      style={[StyleSheet.absoluteFill, imageStyle]} /> :
      <View style={styles.fallback}><Text style={styles.message}>图片加载失败</Text></View>}
    {playing && videoUri ? <Clip uri={videoUri} headers={headers} muted={muted} ordinary={ordinary} onEnd={end} onError={fail} /> : null}
    {!(ordinary&&playing)?<Pressable accessibilityRole={onOpen ? 'button' : undefined} accessibilityLabel={onOpen ? '查看帖子原图' : '播放动态照片'}
      onPress={onOpen||(ordinary?play:undefined)} onLongPress={onLongPress || (videoUri ? play : undefined)} delayLongPress={350} style={StyleSheet.absoluteFill} />:null}
    {videoUri&&(!ordinary||!playing) ? <Pressable accessibilityRole="button" accessibilityLabel={ordinary?"播放视频":"播放动态照片"} onPress={play} style={styles.badge}><Text style={styles.badgeText}>{ordinary?'▶ 视频':'LIVE'}</Text></Pressable> : null}
    {playing&&!ordinary ? <Pressable accessibilityRole="button" accessibilityLabel={muted ? '开启声音' : '静音'} onPress={() => setMuted(value => !value)} style={styles.sound}><Text style={styles.badgeText}>{muted ? '开启声音' : '静音'}</Text></Pressable> : null}
    {videoFailed ? <View pointerEvents="none" style={styles.error}><Text style={styles.badgeText}>动态画面加载失败，请重试</Text></View> : null}
  </View>
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: '#0000000d' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  message: { color: '#777' },
  badge: { position: 'absolute', right: 8, top: 8, backgroundColor: '#151515cc', borderRadius: 12, paddingVertical: 5, paddingHorizontal: 9 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  sound: { position: 'absolute', right: 8, bottom: 8, backgroundColor: '#151515cc', borderRadius: 12, padding: 8 },
  error: { position: 'absolute', bottom: 8, alignSelf: 'center', backgroundColor: '#151515cc', borderRadius: 8, padding: 8 },
})
