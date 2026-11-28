import { useEffect, useState } from 'react'
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { FadeIn, ReduceMotion, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { commentParts } from '@/src/lib/comment-media'
import { Avatar } from '@/src/components/Avatar'
import type { AdminReviewItem, ReviewDecision } from '@/src/lib/admin-review'
import { useAppTheme } from '@/src/theme'

export function postReviewSwipe(translation: number, width: number): ReviewDecision | null {
  'worklet'
  return Math.abs(translation) < Math.max(80, width * 0.28) ? null : translation < 0 ? 'REJECT' : 'APPROVE'
}

export function PostReviewCard({ item, disabled, exit, onDecision, onExited }: {
  item: AdminReviewItem; disabled: boolean; exit: ReviewDecision | null
  onDecision: (decision: ReviewDecision) => void; onExited: () => void
}) {
  const theme = useAppTheme()
  const { width } = useWindowDimensions()
  const [photo, setPhoto] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const body = commentParts(item.body)
  const images = [...new Set([...item.media.map(image => image.src), ...body.filter(part => part.type === 'image').map(part => part.value)])]
  const copy = expanded ? body : commentParts(item.summary || item.body)
  const x = useSharedValue(0)

  useEffect(() => {
    if (!exit) return
    x.set(withTiming(exit === 'APPROVE' ? width * 1.4 : -width * 1.4, { duration: 240, reduceMotion: ReduceMotion.System }, finished => {
      if (finished) runOnJS(onExited)()
    }))
  }, [exit, onExited, width, x])

  const gesture = Gesture.Pan().enabled(!disabled && !exit)
    .activeOffsetX([-18, 18]).failOffsetY([-16, 16])
    .onUpdate(event => { x.set(event.translationX) })
    .onFinalize((event, success) => {
      x.set(withSpring(0, { reduceMotion: ReduceMotion.System }))
      const decision = success ? postReviewSwipe(event.translationX, width) : null
      if (decision) runOnJS(onDecision)(decision)
    })

  const movement = useAnimatedStyle(() => ({ transform: [
    { translateX: x.value },
    { rotate: interpolate(x.value, [-width, 0, width], [-22, 0, 22], 'clamp') + 'deg' },
  ] }))
  const reject = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-90, -18], [1, 0], 'clamp') }))
  const approve = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [18, 90], [0, 1], 'clamp') }))

  return <GestureDetector gesture={gesture}>
    <Animated.View entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)} style={[styles.card, movement, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {images[photo] ? <View>
          <Image source={{ uri: images[photo] }} resizeMode="contain"
            accessibilityLabel={`帖子图片 ${photo + 1}/${images.length}`}
            style={[styles.image, { backgroundColor: theme.colors.surfaceMuted }]} />
          {images.length > 1 ? <View style={styles.photoControls}>
            <Pressable accessibilityRole="button" disabled={disabled || photo === 0} onPress={() => setPhoto(photo - 1)} style={styles.control}><Text style={{ color: theme.colors.accent }}>上一张</Text></Pressable>
            <Text style={{ color: theme.colors.textMuted }}>{photo + 1} / {images.length}</Text>
            <Pressable accessibilityRole="button" disabled={disabled || photo === images.length - 1} onPress={() => setPhoto(photo + 1)} style={styles.control}><Text style={{ color: theme.colors.accent }}>下一张</Text></Pressable>
          </View> : null}
        </View> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={expanded ? '收起帖子正文' : '展开完整帖子'}
          accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.copy}>
          <View style={styles.author}>
            <Avatar label={item.author.name} size={40} uri={item.author.avatarUrl} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: theme.colors.text }]}>{item.author.name}</Text>
              <Text style={{ color: theme.colors.textMuted }}>{new Date(item.publishedAt || item.createdAt).toLocaleString('zh-CN', { hour12: false })}</Text>
            </View>
          </View>
          {item.title ? <Text style={[styles.title, { color: theme.colors.text }]}>{item.title}</Text> : null}
          <Text numberOfLines={expanded ? undefined : 3} ellipsizeMode="tail" style={{ color: theme.colors.text, lineHeight: 23 }}>{copy.filter(part => part.type === 'text').map(part => part.value).join('') || '暂无正文'}</Text>
        </Pressable>
      </ScrollView>
      <Animated.View pointerEvents="none" style={[styles.feedback, reject, { borderColor: theme.colors.danger, backgroundColor: theme.colors.surface }]}><Text style={[styles.name, { color: theme.colors.danger }]}>拒绝</Text></Animated.View>
      <Animated.View pointerEvents="none" style={[styles.feedback, approve, { borderColor: theme.colors.success, backgroundColor: theme.colors.surface }]}><Text style={[styles.name, { color: theme.colors.success }]}>通过</Text></Animated.View>
    </Animated.View>
  </GestureDetector>
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, borderWidth: 1, borderRadius: 20, margin: 16, overflow: 'hidden' },
  scroll: { flexGrow: 0 },
  image: { height: 235, width: '100%' },
  photoControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  control: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  copy: { gap: 12, padding: 16 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 16, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '700' },
  feedback: { position: 'absolute', top: 14, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 8, borderWidth: 2, borderRadius: 8 },
})
