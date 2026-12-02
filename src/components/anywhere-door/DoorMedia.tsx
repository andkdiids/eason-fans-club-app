import { useCallback, useEffect, useState } from 'react'
import { AppState, Image, Pressable, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useVideoPlayer, VideoView } from 'expo-video'
import { useAppTheme } from '@/src/theme'
import { env } from '@/src/config/env'
import { doorMediaUrl, type DoorMedia as Media } from '@/src/lib/anywhere-door'

function Video({ uri, onError }: { uri: string; onError: () => void }) {
  const player = useVideoPlayer(uri, instance => { instance.staysActiveInBackground = false; instance.audioMixingMode = 'mixWithOthers'; instance.play() })
  useEffect(() => {
    const app = AppState.addEventListener('change', state => { if (state !== 'active') player.pause() })
    const error = player.addListener('statusChange', event => { if (event.status === 'error') onError() })
    return () => { app.remove(); error.remove() }
  }, [player, onError])
  return <VideoView player={player} nativeControls contentFit="contain" surfaceType="textureView" style={{ flex: 1 }} />
}

export function DoorMedia({ media, preview = false }: { media: Media[]; preview?: boolean }) {
  const { colors } = useAppTheme()
  const [index, setIndex] = useState(0)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [focused, setFocused] = useState(true)
  const [videoRequested, setVideoRequested] = useState(false)
  // Blur unmounts the player. useVideoPlayer owns release; never call pause
  // from an unmount cleanup after its shared object may have been released.
  useFocusEffect(useCallback(() => { setFocused(true); return () => { setFocused(false); setVideoRequested(false) } }, []))
  const current = media[index] || media[0]
  const uri = doorMediaUrl(current?.url, env.apiBaseUrl)
  const poster = doorMediaUrl(current?.thumbnailUrl, env.apiBaseUrl)
  const ratio = current?.width && current?.height ? Math.max(0.5, Math.min(2, current.width / current.height)) : 1
  const fail = useCallback(() => setFailed(true), [])
  if (!current || !uri) return <Text style={{ color: colors.textMuted, padding: 20 }}>媒体暂不可用</Text>
  return <View>
    <View style={{ width: '100%', aspectRatio: ratio, maxHeight: preview ? 360 : 390, backgroundColor: colors.surface }}>
      {failed ? <Pressable accessibilityRole="button" accessibilityLabel="重新加载媒体" onPress={() => { setFailed(false); setVideoRequested(false); setRetry(v => v + 1) }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.accent }}>媒体加载失败，点击重试</Text></Pressable>
        : current.type === 'VIDEO' && !preview && focused && videoRequested ? <Video key={current.id + ':' + retry} uri={uri} onError={fail} />
          : (current.type === 'IMAGE' || poster) ? <Image key={current.id + ':' + retry} accessibilityLabel={current.type === 'VIDEO' ? '视频预览' : `动态图片 ${index + 1}`} source={{ uri: current.type === 'VIDEO' ? poster! : uri }} resizeMode="contain" style={{ flex: 1, width: '100%' }} onError={fail} />
            : <Text style={{ color: colors.textMuted, padding: 24 }}>视频 · 打开详情播放</Text>}
      {preview && current.type === 'VIDEO' ? <Text style={{ position: 'absolute', bottom: 12, right: 12, color: colors.accent, backgroundColor: colors.surface, padding: 8 }}>▶ 视频</Text> : null}
      {!preview && current.type === 'VIDEO' && !videoRequested && !failed ? <Pressable accessibilityRole="button" accessibilityLabel="播放视频" onPress={() => setVideoRequested(true)} style={{ position: 'absolute', alignSelf: 'center', top: '42%', padding: 16, backgroundColor: colors.surface }}><Text style={{ color: colors.accent }}>▶ 播放视频</Text></Pressable> : null}
    </View>
    {media.length > 1 ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="上一项媒体" disabled={index === 0} onPress={() => { setIndex(i => i - 1); setFailed(false); setVideoRequested(false) }} style={{ padding: 12 }}><Text style={{ color: colors.accent }}>‹ 上一项</Text></Pressable>
      <Text style={{ color: colors.textMuted }}>{index + 1} / {media.length}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="下一项媒体" disabled={index >= media.length - 1} onPress={() => { setIndex(i => i + 1); setFailed(false); setVideoRequested(false) }} style={{ padding: 12 }}><Text style={{ color: colors.accent }}>下一项 ›</Text></Pressable>
    </View> : null}
  </View>
}
