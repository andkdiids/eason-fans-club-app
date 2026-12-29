import { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'
import { avatarFrameStore } from '@/src/lib/avatar-frame-runtime'
import type { FrameArt } from '@/src/api/avatar-frames'
import { AvatarFrameArtLayer } from '@/src/components/AvatarFrameArtLayer'

type AvatarProps = {
  uid?: number | null
  uri?: string | null
  label?: string | null
  size?: number
  onImageReady?: () => void
}

export function Avatar({ uid, ...props }: AvatarProps) {
  const size=props.size??42
  const [entry,setEntry]=useState<{uid:number;frame:FrameArt|null}|null>(null)
  useEffect(()=>{if(!uid||!Number.isSafeInteger(uid)||uid<1)return;return avatarFrameStore.subscribe(uid,frame=>setEntry({uid,frame}))},[uid])
  const frame=entry&&entry.uid===uid?entry.frame:null
  const source=resolveMediaUrl(frame?.imageUrl)
  if(!uid)return <AvatarBase {...props}/>
  // Keep the original circle and fit the decorative layer into a bounded outset.
  const canvas=size+Math.min(16,size*.45),extent=frame?Math.min(canvas,size/frame.avatarScale*frame.frameScale):size,limit=(canvas-extent)/2
  const fit=(offset:number)=>size/2-extent/2+Math.max(-limit,Math.min(limit,-extent*offset/100))
  return <View style={{width:size,height:size,overflow:'visible'}}><AvatarBase {...props}/>{frame&&source?<AvatarFrameArtLayer frame={frame} size={extent} left={fit(frame.avatarOffsetX)} top={fit(frame.avatarOffsetY)} animate={size>=60}/>:null}</View>
}

function AvatarBase({ uri, label, size = 42, onImageReady }: AvatarProps) {
  const theme = useAppTheme()
  const [failed, setFailed] = useState(false)
  const imageUri = failed ? null : resolveMediaUrl(uri)
  const initial = label?.trim().slice(0, 1).toUpperCase() || 'E'

  useEffect(() => {
    if (!imageUri) onImageReady?.()
  }, [imageUri, onImageReady])

  if (imageUri) {
    return (
      <Image
        accessibilityLabel={`${label || '用户'}头像`}
        onError={() => setFailed(true)}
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
