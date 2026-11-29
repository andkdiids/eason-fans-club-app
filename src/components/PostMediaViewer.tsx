import { useRef, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { LiveMedia, stopLiveMedia } from './LiveMedia'

export type PostViewerMedia = { id: string; url: string; videoUrl?: string | null }

export function PostMediaViewer({ items, initialIndex, onClose }: {
  items: PostViewerMedia[]
  initialIndex: number
  onClose: () => void
}) {
  const { width } = useWindowDimensions()
  const [index, setIndex] = useState(initialIndex)
  const scroll = useRef<ScrollView>(null)
  const move = (next: number) => {
    if (next < 0 || next >= items.length) return
    setIndex(next)
    scroll.current?.scrollTo({ x: next * width, animated: true })
  }
  return <Modal visible animationType="fade" onRequestClose={onClose}>
    <View style={styles.viewer}>
      <Pressable accessibilityRole="button" accessibilityLabel="关闭原图" onPress={onClose} style={styles.control}><Text style={styles.label}>关闭</Text></Pressable>
      <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={stopLiveMedia}
        contentOffset={{ x: initialIndex * width, y: 0 }}
        onMomentumScrollEnd={event => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}>
        {items.map((item, position) => <LiveMedia key={item.id} cover={item.url} video={item.videoUrl}
          active={position === index} style={{ width, height: '100%' }} />)}
      </ScrollView>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={index === 0} onPress={() => move(index - 1)} style={styles.control}><Text style={styles.label}>上一张</Text></Pressable>
        <Text style={styles.label}>{index + 1} / {items.length}</Text>
        <Pressable accessibilityRole="button" disabled={index === items.length - 1} onPress={() => move(index + 1)} style={styles.control}><Text style={styles.label}>下一张</Text></Pressable>
      </View>
    </View>
  </Modal>
}

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: '#111', paddingVertical: 20 },
  control: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, alignItems: 'center' },
  label: { color: '#fff' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
})
