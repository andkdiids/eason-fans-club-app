import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View, type ImageResizeMode, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native'
import { useAppTheme } from '@/src/theme'

export function RemoteImage({ uri, label, style, resizeMode = 'cover' }: { uri?: string | null; label: string; style: StyleProp<ViewStyle>; resizeMode?: ImageResizeMode }) {
  const theme = useAppTheme()
  const [failedUri, setFailedUri] = useState<string | null>(null)
  if (!uri || failedUri === uri) {
    return <View accessibilityLabel={`${label}图片暂不可用`} style={[styles.placeholder, style, { backgroundColor: theme.colors.surfaceMuted }]}>
      <Text numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 11 }}>{uri ? '图片加载失败' : '暂无图片'}</Text>
      {uri ? <Pressable accessibilityRole="button" accessibilityLabel={`重新加载${label}图片`} onPress={() => setFailedUri(null)} style={styles.retry}><Text style={{ color: theme.colors.accent, fontSize: 11 }}>重试</Text></Pressable> : null}
    </View>
  }
  return <Image accessibilityLabel={label} resizeMode={resizeMode} source={{ uri }} style={[styles.image, style as StyleProp<ImageStyle>]} onError={() => setFailedUri(uri)} />
}

const styles = StyleSheet.create({
  image: { backgroundColor: '#F3F4F6' },
  placeholder: { alignItems: 'center', justifyContent: 'center', padding: 8, overflow: 'hidden' },
  retry: { minHeight: 36, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
})
