import { useState } from 'react'
import { Image, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { commentMediaUrl, commentParts } from '@/src/lib/comment-media'
import { useAppTheme } from '@/src/theme'

function CommentImage({ uri, sticker = false, maxWidth, onOpen }: {
  uri: string; sticker?: boolean; maxWidth: number; onOpen?: () => void
}) {
  const theme = useAppTheme()
  const [sourceSize, setSourceSize] = useState<{ width: number; height: number } | null>(null)
  const scale = sourceSize ? Math.min(1, maxWidth / sourceSize.width, (sticker ? 80 : 280) / sourceSize.height) : 1
  const size = sourceSize ? { width: sourceSize.width * scale, height: sourceSize.height * scale } : { width: maxWidth, height: sticker ? maxWidth : 140 }
  const [failed, setFailed] = useState(false)
  return <Pressable accessibilityRole={onOpen ? 'button' : undefined}
    accessibilityLabel={failed ? '图片加载失败' : sticker ? '表情包' : '查看评论图片'}
    disabled={!onOpen || failed} onPress={onOpen}
    style={[styles.image, size, { backgroundColor: theme.colors.surfaceMuted }]}>
    {failed ? <Text style={{ color: theme.colors.textMuted }}>图片加载失败</Text> :
      <Image accessibilityIgnoresInvertColors source={{ uri }} resizeMode="contain" style={StyleSheet.absoluteFill}
        onError={() => setFailed(true)} onLoad={({ nativeEvent: { source } }) => {
          if (source.width <= 0 || source.height <= 0) return
          setSourceSize({ width: source.width, height: source.height })
        }} />}
  </Pressable>
}

export function CommentContent({ content, stickerUrl }: { content: string; stickerUrl?: string | null }) {
  const theme = useAppTheme()
  const { width } = useWindowDimensions()
  const [limit, setLimit] = useState(240)
  const [selected, setSelected] = useState<number | null>(null)
  const [failedPreview, setFailedPreview] = useState<string | null>(null)
  const parts = commentParts(content)
  const images = parts.filter(part => part.type === 'image').map(part => part.value)
  const sticker = commentMediaUrl(stickerUrl)
  let photo = 0
  return <View style={styles.content} onLayout={event => setLimit(Math.min(320, event.nativeEvent.layout.width))}>
    {parts.map((part, index) => {
      if (part.type === 'text') return <Text key={index} style={[styles.text, { color: theme.colors.text }]}>{part.value}</Text>
      const position = photo++
      return <CommentImage key={index + part.value} uri={part.value} maxWidth={limit} onOpen={() => { setFailedPreview(null); setSelected(position) }} />
    })}
    {sticker ? <CommentImage key={sticker} uri={sticker} sticker maxWidth={Math.min(80, limit)} /> : null}
    {selected !== null && images[selected] ? <Modal visible animationType="fade" onRequestClose={() => setSelected(null)}>
      <View style={styles.viewer}>
        <Pressable accessibilityRole="button" onPress={() => setSelected(null)} style={styles.control}><Text style={styles.controlText}>关闭</Text></Pressable>
        {failedPreview === images[selected] ? <View style={styles.previewFallback}><Text style={styles.controlText}>图片加载失败</Text></View> :
          <Image key={images[selected]} accessibilityLabel="评论原图" source={{ uri: images[selected] }} resizeMode="contain" style={{ flex: 1, width }} onError={() => setFailedPreview(images[selected])} />}
        <View style={styles.controls}>
          <Pressable accessibilityRole="button" disabled={selected === 0} onPress={() => setSelected(selected - 1)} style={styles.control}><Text style={styles.controlText}>上一张</Text></Pressable>
          <Text style={styles.controlText}>{selected + 1} / {images.length}</Text>
          <Pressable accessibilityRole="button" disabled={selected === images.length - 1} onPress={() => setSelected(selected + 1)} style={styles.control}><Text style={styles.controlText}>下一张</Text></Pressable>
        </View>
      </View>
    </Modal> : null}
  </View>
}

const styles = StyleSheet.create({
  content: { marginTop: 8, gap: 4 },
  text: { fontSize: 14, lineHeight: 22 },
  image: { maxWidth: '100%', borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  viewer: { flex: 1, backgroundColor: '#111', alignItems: 'center', paddingVertical: 20 },
  previewFallback: { flex: 1, justifyContent: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  control: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  controlText: { color: '#fff' },
})
