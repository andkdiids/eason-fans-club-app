import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, Text, View, useWindowDimensions } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { getCurrentVideoCacheSize, useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video'
import { useAppTheme } from '@/src/theme'
import { env } from '@/src/config/env'
import { doorMediaUrl, type DoorMedia as Media } from '@/src/lib/anywhere-door'
import { DoorIcon } from './DoorIcons'
import { useDoorPlayback } from './DoorPlayback'

function toggleMute(instance: VideoPlayer) { instance.muted = !instance.muted }
function startPlayer(instance: VideoPlayer) {
  if (instance.duration > 0 && instance.currentTime >= instance.duration - 0.15) instance.currentTime = 0
  instance.play()
}
function Video({ uri, poster, mediaKey, visible, onError, onRatio }: { uri: string; poster: string | null; mediaKey: string; visible: boolean; onError: () => void; onRatio: (ratio: number) => void }) {
  const pool = useDoorPlayback(), { colors } = useAppTheme()
  const { caching, constrain, subscribeScroll, deactivate, activate, register } = pool
  const source = useMemo(() => ({ uri, useCaching: caching }), [uri, caching])
  const player = useVideoPlayer(source, instance => {
    instance.staysActiveInBackground = false; instance.audioMixingMode = 'mixWithOthers'; instance.muted = true
    instance.bufferOptions = { preferredForwardBufferDuration: 5, minBufferForPlayback: 1, maxBufferBytes: 4 * 1024 ** 2, prioritizeTimeOverSizeThreshold: false }
  })
  const [frame, setFrame] = useState(false), [playing, setPlaying] = useState(false), [loading, setLoading] = useState(true), [muted, setMuted] = useState(true)
  const bounds = useRef<View>(null), window = useWindowDimensions(), [onScreen, setOnScreen] = useState(visible)
  const measure = useCallback(() => bounds.current?.measureInWindow((_x,y,_width,height) => { setOnScreen(visible && Math.min(y + height, window.height) - Math.max(y, 0) > Math.min(height * 0.25, 80)) }), [visible, window.height])
  useEffect(() => { measure(); return subscribeScroll(measure) }, [measure, subscribeScroll])
  const requested = pool.active === mediaKey && visible && onScreen && pool.foreground
  useEffect(() => register(mediaKey, () => player.pause()), [register, mediaKey, player])
  useEffect(() => { if (requested) startPlayer(player); else player.pause() }, [player, requested])
  useEffect(() => {
    const began = Date.now()
    let timeout: ReturnType<typeof setTimeout> | undefined
    const update = (state: typeof player.status) => {
      if (timeout) clearTimeout(timeout)
      setLoading(state === 'loading' || state === 'idle')
      if (state === 'error') { constrain(); onError() }
      if (state === 'loading' || state === 'idle') timeout = setTimeout(() => { constrain(); onError() }, 20000)
      if (state === 'readyToPlay' && Date.now() - began > 5000) constrain()
      if (state === 'readyToPlay') { const size = player.videoTrack?.size; if (size?.width && size.height) onRatio(size.width / size.height) }
      if (__DEV__) console.debug('[door-video]', JSON.stringify({ status: state, bufferedSeconds: player.bufferedPosition, cacheBytes: getCurrentVideoCacheSize() }))
    }
    const status = player.addListener('statusChange', event => update(event.status))
    update(player.status)
    const play = player.addListener('playingChange', e => setPlaying(e.isPlaying)), volume = player.addListener('mutedChange', e => setMuted(e.muted))
    const track = player.addListener('videoTrackChange', e => { const size = e.videoTrack?.size; if (size?.width && size.height) onRatio(size.width / size.height) })
    // useVideoPlayer owns release; never call a released native object in cleanup.
    return () => { if (timeout) clearTimeout(timeout); status.remove(); play.remove(); volume.remove(); track.remove() }
  }, [player, onError, onRatio, constrain])
  useEffect(() => { if (!visible || !onScreen) deactivate(mediaKey) }, [visible, onScreen, deactivate, mediaKey])
  return <View ref={bounds} onLayout={measure} style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
    <VideoView player={player} nativeControls={requested || playing} contentFit="contain" surfaceType="textureView" useExoShutter={false} onFirstFrameRender={() => setFrame(true)} style={{ backgroundColor: colors.surfaceMuted, width: '100%', height: '100%' }} />
    {!frame ? <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted }}>{poster ? <Image source={{ uri: poster }} resizeMode="contain" style={{ position: 'absolute', width: '100%', height: '100%' }} /> : null}<ActivityIndicator color={colors.accent} /><Text style={{ color: colors.textMuted, marginTop: 8 }}>正在准备视频首帧…</Text></View> : null}
    {!playing ? <Pressable accessibilityRole="button" accessibilityLabel="播放视频" onPress={() => { activate(mediaKey); if (requested) startPlayer(player) }} style={{ position: 'absolute', width: 60, height: 60, borderRadius: 30, backgroundColor: '#0009', alignItems: 'center', justifyContent: 'center' }}>{requested && loading ? <ActivityIndicator color="#fff" /> : <DoorIcon name="play" color="#fff" size={30} />}</Pressable> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={muted ? '开启视频声音' : '静音视频'} onPress={() => toggleMute(player)} style={{ position: 'absolute', right: 10, top: 10, padding: 10, borderRadius: 22, backgroundColor: '#0009' }}><DoorIcon name={muted ? 'muted' : 'volume'} color="#fff" size={20} /></Pressable>
  </View>
}
export function DoorMedia({ media, preload = true, visible = true }: { media: Media[]; preload?: boolean; visible?: boolean }) {
  const { colors } = useAppTheme(), dimensions = useWindowDimensions(), pool = useDoorPlayback()
  const { deactivate, activate, reportVisibility, subscribeScroll, foreground } = pool
  const [index, setIndex] = useState(0), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0), [focused, setFocused] = useState(true)
  const [width, setWidth] = useState(dimensions.width), [intrinsic, setIntrinsic] = useState(0)
  const current = media[index] || media[0], uri = doorMediaUrl(current?.url, env.apiBaseUrl), poster = doorMediaUrl(current?.thumbnailUrl, env.apiBaseUrl), mediaKey = current?.id + ':' + retry
  useFocusEffect(useCallback(() => { setFocused(true); return () => { setFocused(false); deactivate(mediaKey) } }, [deactivate, mediaKey]))
  const mediaFrame = useRef<View>(null)
  const measureFrame = useCallback(() => {
    if (current?.type === 'VIDEO') mediaFrame.current?.measureInWindow((_x,y,_w,h) => reportVisibility(mediaKey, visible && h > 0 ? Math.max(0, Math.min(y+h, dimensions.height)-Math.max(y,0))/h : 0))
  }, [current?.type, mediaKey, visible, dimensions.height, reportVisibility])
  useEffect(() => { measureFrame(); const unsubscribe = subscribeScroll(measureFrame); return () => { unsubscribe(); reportVisibility(mediaKey, null) } }, [measureFrame, subscribeScroll, mediaKey, reportVisibility])
  useEffect(() => {
    if (!foreground) { reportVisibility(mediaKey, 0); return }
    measureFrame()
    // Android resumes before the window necessarily has its final coordinates.
    const layoutSettled = setTimeout(measureFrame, 250)
    return () => clearTimeout(layoutSettled)
  }, [foreground, measureFrame, mediaKey, reportVisibility])
  const ratio = intrinsic || (current?.width && current?.height ? current.width / current.height : 1), height = Math.max(120, Math.min(width / Math.max(0.05, ratio), dimensions.height * 0.68))
  const fail = useCallback(() => setFailed(true), []), measured = useCallback((r: number) => setIntrinsic(r), [])
  if (!current || !uri) return <Text style={{ color: colors.textMuted, padding: 20 }}>媒体暂不可用</Text>
  const move = (offset: number) => { activate(null); setIndex(i => i + offset); setFailed(false); setIntrinsic(0) }
  return <View onLayout={e => { if (e.nativeEvent.layout.width > 0) setWidth(e.nativeEvent.layout.width) }} style={{ width: '100%', alignItems: 'center' }}>
    <View ref={mediaFrame} onLayout={measureFrame} style={{ width: '100%', height, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted }}>
      {failed ? <Pressable accessibilityRole="button" accessibilityLabel="重新加载媒体" onPress={() => { if (pool.active === mediaKey) activate(current.id + ':' + (retry + 1)); setFailed(false); setRetry(retry + 1) }} style={{ flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.accent }}>媒体加载失败，点击重试</Text></Pressable>
        : current.type === 'VIDEO' ? focused && pool.foreground && (preload || pool.active === mediaKey) ? <Video key={mediaKey + ':' + uri} uri={uri} poster={poster} mediaKey={mediaKey} visible={visible} onError={fail} onRatio={measured} /> : <Pressable accessibilityRole="button" accessibilityLabel="播放视频" onPress={() => activate(mediaKey)} style={{ flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' }}>{poster ? <Image source={{ uri: poster }} resizeMode="contain" style={{ position: 'absolute', width: '100%', height: '100%' }} /> : null}<DoorIcon name="play" color={colors.textMuted} size={36} /></Pressable>
          : <Image key={mediaKey} accessibilityLabel={'动态图片 ' + (index + 1)} source={{ uri }} resizeMode="contain" style={{ width: '100%', height: '100%', alignSelf: 'center' }} onLoad={e => { const s = e.nativeEvent.source; if (s.width && s.height) measured(s.width / s.height) }} onError={fail} />}
    </View>
    {media.length > 1 ? <View style={{ flexDirection: 'row', width: '100%', alignItems: 'center', justifyContent: 'space-between' }}><Pressable accessibilityRole="button" accessibilityLabel="上一项媒体" disabled={index === 0} onPress={() => move(-1)} style={{ padding: 12, opacity: index === 0 ? 0.3 : 1 }}><DoorIcon name="left" color={colors.text} size={20} /></Pressable><Text style={{ color: colors.textMuted }}>{index + 1} / {media.length}</Text><Pressable accessibilityRole="button" accessibilityLabel="下一项媒体" disabled={index >= media.length - 1} onPress={() => move(1)} style={{ padding: 12, opacity: index >= media.length - 1 ? 0.3 : 1 }}><DoorIcon name="right" color={colors.text} size={20} /></Pressable></View> : null}
  </View>
}
