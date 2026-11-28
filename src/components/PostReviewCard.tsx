import { useEffect, useMemo, useState } from 'react'
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { FadeIn, LinearTransition, ReduceMotion, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { commentParts } from '@/src/lib/comment-media'
import { reviewImageSize } from '@/src/lib/post-review-queue'
import { Avatar } from '@/src/components/Avatar'
import type { AdminReviewItem, ReviewDecision } from '@/src/lib/admin-review'
import { useAppTheme } from '@/src/theme'

export function postReviewSwipe(translation: number, width: number): ReviewDecision | null {
  'worklet'
  return Math.abs(translation) < Math.max(80, width * 0.28) ? null : translation < 0 ? 'REJECT' : 'APPROVE'
}

export function postReviewImages(item: AdminReviewItem) {
  return [...new Set([...item.media.map(image => image.src), ...commentParts(item.body).filter(part => part.type === 'image').map(part => part.value)])]
}

export function PostReviewCard({ item, disabled, exit, onDecision, onExited, availableHeight = 0, pagerGesture }: {
  item: AdminReviewItem
  disabled: boolean
  exit: ReviewDecision | null
  onDecision: (decision: ReviewDecision) => void
  onExited: (id: string) => void
  availableHeight?: number
  pagerGesture?: ReturnType<typeof Gesture.Native>
}) {
  const { colors } = useAppTheme()
  const { width, height } = useWindowDimensions()
  const [photo, setPhoto] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [viewer, setViewer] = useState(false)
  const [mediaWidth, setMediaWidth] = useState(0)
  const [aspects, setAspects] = useState<Record<string, number>>({})
  const [failed, setFailed] = useState<Record<string, boolean>>({})
  const images = useMemo(() => postReviewImages(item), [item])
  const uri = images[photo]
  const copy = commentParts(expanded ? item.body : item.summary || item.body)
  const image = reviewImageSize(mediaWidth || width - 24, Math.max(100, (availableHeight || height * 0.58) - (images.length > 1 ? 120 : 86)), aspects[uri] ?? 1.25)
  const changePhoto = (direction: number) => setPhoto(current => Math.max(0, Math.min(images.length - 1, current + direction)))
  const x = useSharedValue(0)

  const gesture = Gesture.Pan().enabled(!disabled && !exit && !viewer)
    .activeOffsetX([-18, 18]).failOffsetY([-14, 14])
    .onUpdate(event => { x.set(event.translationX) })
    .onFinalize((event, success) => {
      const decision = success ? postReviewSwipe(event.translationX, width) : null
      if (decision) runOnJS(onDecision)(decision)
      if (decision !== 'APPROVE') x.set(withSpring(0, { reduceMotion: ReduceMotion.System }))
    })
  if (pagerGesture) gesture.blocksExternalGesture(pagerGesture)
  const photos = Gesture.Pan().enabled(images.length > 1 && !disabled && !exit)
    .activeOffsetX([-12, 12]).failOffsetY([-11, 11]).blocksExternalGesture(gesture)
    .onEnd(event => { if (Math.abs(event.translationX) >= 26) runOnJS(changePhoto)(event.translationX < 0 ? 1 : -1) })
  if (pagerGesture) photos.blocksExternalGesture(pagerGesture)

  useEffect(() => {
    if (!exit) return
    x.set(withTiming(exit === 'APPROVE' ? width * 1.35 : -width * 1.35, { duration: 220, reduceMotion: ReduceMotion.System }, finished => {
      if (finished) runOnJS(onExited)(item.id)
    }))
  }, [exit, item.id, onExited, width, x])

  const movement = useAnimatedStyle(() => ({ transform: [
    { translateX: x.value },
    { rotate: interpolate(x.value, [-width, 0, width], [-17, 0, 17], 'clamp') + 'deg' },
  ] }))
  const reject = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-90, -18], [1, 0], 'clamp') }))
  const approve = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [18, 90], [0, 1], 'clamp') }))

  const controls = (full: boolean) => images.length > 1 ? <View style={styles.photoControls}>
    <Pressable accessibilityRole="button" disabled={photo === 0} onPress={() => changePhoto(-1)} style={styles.control}><Text style={{ color: full ? '#fff' : colors.accent }}>上一张</Text></Pressable>
    <Text style={{ color: full ? '#fff' : colors.textMuted }}>{photo + 1} / {images.length}</Text>
    <Pressable accessibilityRole="button" disabled={photo === images.length - 1} onPress={() => changePhoto(1)} style={styles.control}><Text style={{ color: full ? '#fff' : colors.accent }}>下一张</Text></Pressable>
  </View> : null

  return <>
    <GestureDetector gesture={gesture}>
      <Animated.View entering={FadeIn.duration(130).reduceMotion(ReduceMotion.System)} style={[styles.card, movement, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <ScrollView contentContainerStyle={styles.scroll} nestedScrollEnabled>
          {uri ? <View onLayout={event => setMediaWidth(event.nativeEvent.layout.width)}>
            <GestureDetector gesture={photos}>
              <Pressable accessibilityRole="button" accessibilityLabel="查看帖子原图" disabled={disabled || failed[uri]} onPress={() => setViewer(true)}>
                <Animated.View layout={LinearTransition.duration(160).reduceMotion(ReduceMotion.System)} style={[styles.image, { height: image.height, backgroundColor: colors.surfaceMuted }]}>
                  {failed[uri] ? <Text style={{ color: colors.textMuted }}>图片加载失败</Text> :
                    <Image key={uri} source={{ uri }} resizeMode="contain" accessibilityLabel={'帖子图片 ' + (photo + 1) + '/' + images.length} style={image}
                      onLoad={({ nativeEvent: { source } }) => {
                        if (source.width > 0 && source.height > 0) setAspects(previous => ({ ...previous, [uri]: source.width / source.height }))
                      }}
                      onError={() => setFailed(previous => ({ ...previous, [uri]: true }))} />}
                </Animated.View>
              </Pressable>
            </GestureDetector>
            {controls(false)}
          </View> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={expanded ? '收起帖子正文' : '展开完整帖子'}
            accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={[styles.copy, !uri && styles.textOnly]}>
            <View style={styles.author}>
              <Avatar label={item.author.name} size={40} uri={item.author.avatarUrl} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.text }]}>{item.author.name}</Text>
                <Text style={{ color: colors.textMuted }}>{new Date(item.publishedAt || item.createdAt).toLocaleString('zh-CN', { hour12: false })}</Text>
              </View>
            </View>
            {item.title ? <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text> : null}
            <Text numberOfLines={expanded ? undefined : 3} ellipsizeMode="tail" style={{ color: colors.text, lineHeight: 23 }}>{copy.filter(part => part.type === 'text').map(part => part.value).join('') || '暂无正文'}</Text>
          </Pressable>
        </ScrollView>
        <Animated.View pointerEvents="none" style={[styles.feedback, reject, { borderColor: colors.danger, backgroundColor: colors.surface }]}><Text style={[styles.name, { color: colors.danger }]}>拒绝</Text></Animated.View>
        <Animated.View pointerEvents="none" style={[styles.feedback, approve, { borderColor: colors.success, backgroundColor: colors.surface }]}><Text style={[styles.name, { color: colors.success }]}>通过</Text></Animated.View>
      </Animated.View>
    </GestureDetector>
    {viewer && uri ? <Modal visible animationType="fade" onRequestClose={() => setViewer(false)}>
      <View style={styles.viewer}>
        <Pressable style={styles.control} accessibilityRole="button" onPress={() => setViewer(false)}><Text style={styles.viewerText}>关闭原图</Text></Pressable>
        <ScrollView contentContainerStyle={styles.fullScroll}><Image source={{ uri }} resizeMode="contain" style={{ width, height: width / (aspects[uri] ?? 1.25) }} accessibilityLabel="帖子原图" /></ScrollView>
        {controls(true)}
      </View>
    </Modal> : null}
  </>
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, borderWidth: 1, borderRadius: 20, marginHorizontal: 12, marginVertical: 4, overflow: 'hidden' },
  scroll: { flexGrow: 0 },
  image: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  photoControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  control: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  copy: { gap: 12, padding: 16 },
  textOnly: { minHeight: 230, justifyContent: 'center' },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 16, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '700' },
  viewer: { flex: 1, backgroundColor: '#121212', paddingVertical: 20 },
  viewerText: { color: '#fff', textAlign: 'center' },
  fullScroll: { flexGrow: 1, justifyContent: 'center' },
  feedback: { position: 'absolute', top: 14, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 8, borderWidth: 2, borderRadius: 8 },
})
