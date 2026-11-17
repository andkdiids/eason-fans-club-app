import { useState } from 'react'
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle, type ImageStyle } from 'react-native'
export function musicArtworkUri(uri?: string | null) {
  if (!uri) return null
  return uri.startsWith('/data/') ? `file://${uri}` : uri
}
/** Device artwork stays on-device; this component performs no upload or metadata request. */
export function MusicArtwork({ uri, label, style }: { uri?: string | null; label: string; style: StyleProp<ViewStyle & ImageStyle> }) {
  const source = musicArtworkUri(uri)
  const [failed, setFailed] = useState<string | null>(null)
  return source && source !== failed ? <Image accessibilityLabel={`${label}封面`} source={{ uri: source }} style={style} onError={() => setFailed(source)} />
    : <View accessibilityLabel="EasMUSIC默认封面" style={[styles.default, style]}><Text style={styles.note}>♪</Text><Text numberOfLines={1} style={styles.label}>EasMUSIC</Text></View>
}
const styles = StyleSheet.create({ default: { backgroundColor: '#12384B', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, note: { color: '#BAE6FD', fontSize: 23 }, label: { color: '#DDF3FF', fontSize: 8, fontWeight: '700' } })
