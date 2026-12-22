import { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { resolveMediaUrl } from '@/src/lib/media-url'
import type { Badge } from '@/src/types/badges'
import { useAppTheme } from '@/src/theme'

export function BadgeImage({ badge, size = 64, motionUri }: { badge: Pick<Badge, 'imageUrl' | 'name'>; size?: number; motionUri?: string | null }) {
  const theme = useAppTheme()
  const poster = resolveMediaUrl(badge.imageUrl)
  const [failedMotion, setFailedMotion] = useState<string | null>(null)
  const uri = motionUri && motionUri !== failedMotion ? motionUri : poster
  const [failed, setFailed] = useState(false)

  useEffect(() => setFailed(false), [uri])

  if (!uri || failed) {
    return (
      <View accessibilityLabel={`${badge.name}图片不可用`} style={[styles.fallback, { width: size, height: size, backgroundColor: theme.colors.accentSoft }]}>
        <Text style={{ color: theme.colors.accent, fontSize: Math.max(18, size * 0.34) }}>◆</Text>
      </View>
    )
  }

  return <Image accessibilityLabel={badge.name} onError={() => { if (uri === motionUri) setFailedMotion(uri); else setFailed(true) }} resizeMode="contain" source={{ uri }} style={{ width: size, height: size }} />
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
})
