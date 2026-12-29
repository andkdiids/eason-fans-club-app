import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { ReduceMotion, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { commentParts } from '@/src/lib/comment-media'
import { reviewPhotoLayout, reviewTextCardHeight } from '@/src/lib/post-review-queue'
import { Avatar } from '@/src/components/Avatar'
import { formatPublicUid } from '@/src/lib/user-identity'
import { RichTextRenderer } from '@/src/components/RichTextRenderer'
import { LiveMedia, stopLiveMedia } from '@/src/components/LiveMedia'
import { livePhotoId } from '@/src/lib/live-media'
import type { AdminReviewItem, ReviewDecision } from '@/src/lib/admin-review'
import { useAppTheme } from '@/src/theme'
import { isPrivateReviewMediaCandidate } from '@/src/lib/private-review-media'
import { useProtectedReviewImage } from '@/src/components/useProtectedReviewImage'

export function postReviewSwipe(translation: number, width: number, vertical = 0): ReviewDecision | null {
  'worklet'
  if (Math.abs(translation) <= 1.6 * Math.abs(vertical)) return null
  return Math.abs(translation) < Math.max(80, width * 0.28) ? null : translation < 0 ? 'REJECT' : 'APPROVE'
}

export function postReviewImages(item: AdminReviewItem) {
  return [...new Set([...item.media.map(image => image.src), ...commentParts(item.body).filter(part => part.type === 'image').map(part => part.value)])]
}

export function PostReviewCard({ item, typeLabel, disabled, exit, onDecision, onExited, availableHeight = 0, pagerGesture, reviewable = true, onMediaReviewed }: {
  item: AdminReviewItem
  typeLabel?: string
  disabled: boolean
  exit: ReviewDecision | null
  onDecision: (item: AdminReviewItem, decision: ReviewDecision) => void
  onExited: (item: AdminReviewItem) => void
  availableHeight?: number
  pagerGesture?: ReturnType<typeof Gesture.Pan>
  reviewable?: boolean
  onMediaReviewed?: (item: AdminReviewItem, mediaId: string) => void
}) {
  const { colors } = useAppTheme()
  const { width, height, fontScale } = useWindowDimensions()
  const [photo, setPhoto] = useState(0)
  const [viewer, setViewer] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [zoomLevel, setZoomLevel] = useState(1)
  const [mediaWidth, setMediaWidth] = useState(0)
  const [copyHeight, setCopyHeight] = useState(0)
  const [aspects, setAspects] = useState<Record<string, number>>({})
  const [failed, setFailed] = useState<Record<string, boolean>>({})
  const images = useMemo(() => postReviewImages(item), [item])
  const uri = images[photo]
  const privateCandidate = isPrivateReviewMediaCandidate(uri)
  const privateAsset = item.sourceType === 'CREATION' ? item.media.find(media => media.src === uri && !media.livePhoto) : undefined
  const protectedImage = useProtectedReviewImage(privateCandidate, uri, privateAsset?.id)
  const displayUri = privateCandidate ? protectedImage.uri : uri
  const imageFailed = Boolean(uri && failed[uri]) || protectedImage.failed
  const live = item.media.find(media => media.src === uri && media.livePhoto)
  useEffect(() => {
    let active = true
    for (const candidate of images.slice(Math.max(0, photo - 1), photo + 2)) {
      if (livePhotoId(candidate) || isPrivateReviewMediaCandidate(candidate)) continue
      void Image.getSize(candidate).then(({ width, height }) => {
        if (active && width > 0 && height > 0) {
          const ratio = width / height
          setAspects(previous => previous[candidate] === ratio ? previous : { ...previous, [candidate]: ratio })
        }
      }).catch(() => {})
    }
    return () => { active = false }
  }, [images, photo])
  const copy = useMemo(() => commentParts(item.body), [item.body])
  const hasText = Boolean(item.title || item.richContent || copy.some(part => part.type !== 'image' && part.value.trim()))
  const aspect = aspects[uri]
  const textCardHeight = reviewTextCardHeight(availableHeight || height * 0.58, copyHeight)
  const { split, image } = reviewPhotoLayout({
    width: mediaWidth || width - 46,
    height: availableHeight || height * 0.58,
    aspect,
    hasText,
    hasControls: images.length > 1,
    allowSplit: item.sourceType === 'POST' && width >= 345 && fontScale <= 1.25,
  })
  const changePhoto = (direction: number) => {
    stopLiveMedia()
    setPlaying(false)
    setPhoto(current => Math.max(0, Math.min(images.length - 1, current + direction)))
    setZoomLevel(1)
  }
  const dragX = useSharedValue(0)
  const pinch = Gesture.Pinch().onEnd(event => {
    runOnJS(setZoomLevel)(Math.min(4, Math.max(1, zoomLevel * event.scale)))
  })
  const gallerySwipe = Gesture.Pan().enabled(images.length > 1 && zoomLevel === 1)
    .maxPointers(1).activeOffsetX([-20, 20]).failOffsetY([-14, 14])
    .onEnd(event => {
      if (Math.abs(event.translationX) >= 50) runOnJS(changePhoto)(event.translationX < 0 ? 1 : -1)
    })

  const [gesture, bodyScroll] = useMemo(() => {
    const pan = Gesture.Pan().enabled(!disabled && !exit && !viewer && !playing)
      .activeOffsetX([-20, 20]).failOffsetY([-12, 12]).maxPointers(1)
      .onUpdate(event => { if (reviewable) dragX.set(event.translationX) })
      .onEnd((event, completed) => {
        const decision = completed && reviewable ? postReviewSwipe(event.translationX, width, event.translationY) : null
        if (decision) runOnJS(onDecision)(item, decision)
      })
      .onFinalize(() => {
        dragX.set(withSpring(0, { reduceMotion: ReduceMotion.System }))
      })
    const scroll = Gesture.Native().requireExternalGestureToFail(pan)
    if (pagerGesture) {
      pan.blocksExternalGesture(pagerGesture)
      scroll.blocksExternalGesture(pagerGesture)
    }
    return [pan, scroll]
  }, [disabled, dragX, exit, item, onDecision, pagerGesture, playing, reviewable, viewer, width])

  useEffect(() => {
    if (!exit) return
    dragX.set(withTiming(exit === 'APPROVE' ? width * 1.35 : -width * 1.35, { duration: 220, reduceMotion: ReduceMotion.System }, finished => {
      if (finished) runOnJS(onExited)(item)
    }))
  }, [dragX, exit, item, onExited, width])

  const movement = useAnimatedStyle(() => {
    const position = dragX.value
    return { transform: [
      { translateX: position },
      { rotate: interpolate(position, [-width, 0, width], [-17, 0, 17], 'clamp') + 'deg' },
    ] }
  })
  const reject = useAnimatedStyle(() => ({ opacity: interpolate(dragX.value, [-90, -18], [1, 0], 'clamp') }))
  const approve = useAnimatedStyle(() => ({ opacity: interpolate(dragX.value, [18, 90], [0, 1], 'clamp') }))

  const controls = (full: boolean) => images.length > 1 ? <View style={styles.photoControls}>
    <Pressable accessibilityRole="button" disabled={photo === 0} onPress={() => changePhoto(-1)} style={styles.control}><Text style={{ color: full ? '#fff' : colors.accent }}>上一张</Text></Pressable>
    <Text style={{ color: full ? '#fff' : colors.textMuted }}>{photo + 1} / {images.length}</Text>
    <Pressable accessibilityRole="button" disabled={photo === images.length - 1} onPress={() => changePhoto(1)} style={styles.control}><Text style={{ color: full ? '#fff' : colors.accent }}>下一张</Text></Pressable>
  </View> : null

  return <>
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={[styles.gestureSurface, !uri && { flex: 0, height: textCardHeight }]}>
      <Animated.View style={[styles.card, movement, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.content, split && styles.split]} onLayout={event => setMediaWidth(event.nativeEvent.layout.width - 20)}>
          {uri ? <View style={split ? { width: Math.max(image.width, images.length > 1 ? 132 : 0) } : undefined}>
              {live ? <LiveMedia cover={live.src} video={live.videoUrl} active={!viewer && !exit}
                onOpen={() => { setZoomLevel(1); setViewer(true) }}
                onPlaybackChange={setPlaying} onPlaybackEnd={() => onMediaReviewed?.(item, live.id)}
                onSize={(width, height) => setAspects(previous => previous[uri] === width / height ? previous : { ...previous, [uri]: width / height })}
                style={[styles.image, image]} /> : <Pressable accessibilityRole="button" accessibilityLabel={imageFailed ? '重新加载图片' : '查看帖子原图'} disabled={disabled} onPress={() => {
                if (imageFailed) { setFailed(previous => ({ ...previous, [uri]: false })); if (privateCandidate) protectedImage.retry() }
                else if (displayUri) { setZoomLevel(1); setViewer(true) }
              }}>
                <View style={[styles.image, image, { backgroundColor: colors.surfaceMuted }]}>
                  {imageFailed ? <Text style={{ color: colors.textMuted }}>图片加载失败，点击重试</Text> : !displayUri ? <ActivityIndicator color={colors.accent} /> :
                    <Image key={displayUri} source={{ uri: displayUri }} resizeMode="contain" accessibilityLabel={'帖子图片 ' + (photo + 1) + '/' + images.length} style={image}
                      onLoad={({ nativeEvent: { source } }) => {
                        if (source.width > 0 && source.height > 0) setAspects(previous => ({ ...previous, [uri]: source.width / source.height }))
                      }}
                      onError={() => setFailed(previous => ({ ...previous, [uri]: true }))} />}
                </View>
              </Pressable>}
            {controls(false)}
          </View> : null}
          <GestureDetector gesture={bodyScroll}>
            <ScrollView style={styles.copy} contentContainerStyle={styles.copyContent} nestedScrollEnabled
              onContentSizeChange={uri ? undefined : (_width, height) => setCopyHeight(height)}>
              <View style={styles.author}>
                <Avatar uid={item.author.uid} label={item.author.name} size={38} uri={item.author.avatarUrl} />
                <View style={styles.authorCopy}>
                  <View style={styles.identity}>
                    <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>{item.author.name}</Text>
                    {item.author.uid && Number.isSafeInteger(item.author.uid) && item.author.uid > 0 ? <Text style={{ color: colors.textMuted }}>· UID: {formatPublicUid(item.author.uid)}</Text> : null}
                  </View>
                  <Text style={{ color: colors.textMuted }}>{[new Date(item.createdAt).toLocaleString('zh-CN', { hour12: false }), item.category || typeLabel || '帖子'].filter(Boolean).join(' · ')}</Text>
                </View>
              </View>
              {item.title ? <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text> : null}
              {item.richContent ? <RichTextRenderer content={item.richContent} fallbackText={item.body} /> :
                copy.map((part, index) => part.type === 'text' ? <Text key={index} style={{ color: colors.text, lineHeight: 23 }}>{part.value}</Text> :
                  isPrivateReviewMediaCandidate(part.value) ? null : <Image key={index} source={{ uri: part.value }} resizeMode="contain" style={part.type === 'image' ? styles.inlineImage : styles.sticker} />)}
            </ScrollView>
          </GestureDetector>
        </View>
        <Animated.View pointerEvents="none" style={[styles.feedback, reject, { borderColor: colors.danger, backgroundColor: colors.surface }]}><Text style={[styles.name, { color: colors.danger }]}>拒绝</Text></Animated.View>
        <Animated.View pointerEvents="none" style={[styles.feedback, approve, { borderColor: colors.success, backgroundColor: colors.surface }]}><Text style={[styles.name, { color: colors.success }]}>通过</Text></Animated.View>
      </Animated.View>
      </View>
    </GestureDetector>
    {viewer && uri ? <Modal visible animationType="fade" onRequestClose={() => setViewer(false)}>
      <GestureHandlerRootView style={styles.viewer}>
        <Pressable style={styles.control} accessibilityRole="button" onPress={() => setViewer(false)}><Text style={styles.viewerText}>关闭原图</Text></Pressable>
        <GestureDetector gesture={Gesture.Simultaneous(pinch, gallerySwipe)}>
          <View style={styles.viewerBody} collapsable={false}>
            <ScrollView contentContainerStyle={styles.fullScroll} nestedScrollEnabled>
              <ScrollView horizontal scrollEnabled={zoomLevel > 1} nestedScrollEnabled>
                {live ? <LiveMedia cover={live.src} video={live.videoUrl} onPlaybackEnd={() => onMediaReviewed?.(item, live.id)}
                  style={{ width: width * zoomLevel, height: width * zoomLevel / (aspects[uri] ?? 1.25) }} /> :
                  displayUri && !imageFailed ? <Image key={displayUri} source={{ uri: displayUri }} resizeMode="contain" style={{ width: width * zoomLevel, height: width * zoomLevel / (aspects[uri] ?? 1.25) }} accessibilityLabel="帖子原图" /> :
                  imageFailed ? <Pressable accessibilityRole="button" onPress={() => { setFailed(previous => ({ ...previous, [uri]: false })); if (privateCandidate) protectedImage.retry() }}><Text style={styles.viewerText}>图片加载失败，点击重试</Text></Pressable> : <ActivityIndicator color="#fff" />}
              </ScrollView>
            </ScrollView>
          </View>
        </GestureDetector>
        {controls(true)}
      </GestureHandlerRootView>
    </Modal> : null}
  </>
}

const styles = StyleSheet.create({
  gestureSurface: { flex: 1, minHeight: 0, marginHorizontal: 12, marginVertical: 4 },
  card: { flex: 1, minHeight: 0, borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  content: { flex: 1, minHeight: 0, paddingHorizontal: 10, gap: 10 },
  split: { flexDirection: 'row' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  authorCopy: { flex: 1, minWidth: 0 },
  inlineImage: { width: '100%', height: 120 },
  sticker: { width: 56, height: 56 },
  image: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  photoControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  control: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  copy: { flex: 1, minWidth: 0, minHeight: 0 },
  copyContent: { gap: 8, paddingBottom: 12 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  name: { flexShrink: 1, fontSize: 16, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '700' },
  viewer: { flex: 1, backgroundColor: '#121212', paddingVertical: 20 },
  viewerBody: { flex: 1 },
  viewerText: { color: '#fff', textAlign: 'center' },
  fullScroll: { flexGrow: 1, justifyContent: 'center' },
  feedback: { position: 'absolute', top: 14, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 8, borderWidth: 2, borderRadius: 8 },
})
