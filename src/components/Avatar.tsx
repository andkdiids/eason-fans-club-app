import { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { useAppTheme } from '@/src/theme'

type AvatarProps = {
  uri?: string | null
  label?: string | null
  size?: number
  onImageReady?: () => void
}

export function Avatar({ uri, label, size = 42, onImageReady }: AvatarProps) {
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
