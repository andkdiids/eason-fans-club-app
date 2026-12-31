import { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'
import { usePublicCachedImage } from '@/src/lib/use-public-cached-image'
import { avatarFrameStore } from '@/src/lib/avatar-frame-runtime'
import type { FrameArt } from '@/src/api/avatar-frames'
import { AvatarFrameArtLayer } from '@/src/components/AvatarFrameArtLayer'
import { apiClient } from '@/src/api/client'
import { wornAvatarEffectPriority } from '@/src/lib/avatar-frame-built-in-effects'

type AvatarProps = {
  uid?: number | null
  uri?: string | null
  label?: string | null
  size?: number
  onImageReady?: () => void
  frameCanvasSize?: number
}

export function Avatar({ uid, frameCanvasSize, ...props }: AvatarProps) {
  const size=props.size??42,generation=apiClient.getSessionGeneration()
  const [entry,setEntry]=useState<{uid:number;generation:number;frame:FrameArt|null}|null>(null)
  useEffect(()=>{if(!uid||!Number.isSafeInteger(uid)||uid<1)return;return avatarFrameStore.subscribe(uid,frame=>setEntry({uid,generation,frame}))},[uid,generation])
  const frame=entry&&entry.uid===uid&&entry.generation===generation?entry.frame:null
  const source=resolveMediaUrl(frame?.imageUrl)
  if(!uid)return <AvatarBase {...props}/>
  // Keep the original circle and fit the decorative layer into a bounded outset.
  const canvas=frameCanvasSize===undefined?size+Math.min(16,size*.45):Math.max(size,frameCanvasSize),extent=frame?Math.min(canvas,size/frame.avatarScale*frame.frameScale):size,limit=(canvas-extent)/2
  const fit=(offset:number)=>size/2-extent/2+Math.max(-limit,Math.min(limit,-extent*offset/100))
  return <View style={{width:size,height:size,overflow:'visible'}}><AvatarBase {...props}/>{frame&&source?<AvatarFrameArtLayer frame={frame} size={extent} left={fit(frame.avatarOffsetX)} top={fit(frame.avatarOffsetY)} animate priority={wornAvatarEffectPriority(size)}/>:null}</View>
}

function AvatarBase({ uri, label, size = 42, onImageReady }: AvatarProps) {
  const theme = useAppTheme()
  const [failed, setFailed] = useState<string | null>(null)
  const resolvedUri = resolveMediaUrl(uri)
  const cached = usePublicCachedImage('avatar', resolvedUri)
  const imageUri = failed === resolvedUri ? null : cached.displayUri
  const initial = label?.trim().slice(0, 1).toUpperCase() || 'E'

  useEffect(() => {
    if (!resolvedUri || failed === resolvedUri) onImageReady?.()
  }, [resolvedUri, failed, onImageReady])

  if (imageUri) {
    return (
      <Image
        accessibilityLabel={`${label || '用户'}头像`}
        onError={() => { if (!cached.failCached()) setFailed(resolvedUri) }}
        onLoad={onImageReady}
        source={{ uri: imageUri }}
        style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
      />
    )
  }

  return (
    <View style={[styles.avatar, styles.fallback, { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.colors.accentSoft }]}>
      <Text style={[styles.initial, { color: theme.colors.accent, fontSize: Math.max(14, size * 0.38) }]}>{initial}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: { overflow: 'hidden' },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontWeight: '700' },
})
