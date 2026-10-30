/* eslint-disable react-hooks/immutability -- Reanimated SharedValue mutations run in UI-thread worklets and effects. */
import { useEffect, useMemo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { PrescriptionArtwork } from '@/src/components/PrescriptionSleeve'
import { useAppTheme } from '@/src/theme'
import type { PrescriptionDraw } from '@/src/types/phase5'

type Props = Readonly<{
  draw: PrescriptionDraw
  width: number
  height: number
  title: string
  uid?: number | null
  nickname?: string | null
  avatarUrl?: string | null
  onOpen?: () => void
  onClose: () => void
}>

function ArtworkGestureView({ draw, width, height, title, uid, nickname, avatarUrl, onOpen }: Omit<Props, 'onClose'>) {
  const scale = useSharedValue(1)
  const startScale = useSharedValue(1)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const startX = useSharedValue(0)
  const startY = useSharedValue(0)

  useEffect(() => {
    scale.value = withTiming(1, { duration: 0 })
    translateX.value = withTiming(0, { duration: 0 })
    translateY.value = withTiming(0, { duration: 0 })
  }, [scale, translateX, translateY, draw.id])

  const gestures = useMemo(() => {
    const pinch = Gesture.Pinch()
      .onStart(() => { startScale.value = scale.value })
      .onUpdate((event) => {
        const next = startScale.value * event.scale
        if (Number.isFinite(next)) scale.value = Math.max(1, Math.min(3, next))
      })
      .onEnd(() => { if (scale.value < 1.02) scale.value = withSpring(1) })
    const pan = Gesture.Pan()
      .onStart(() => { startX.value = translateX.value; startY.value = translateY.value })
      .onUpdate((event) => {
        if (scale.value <= 1.01 || !Number.isFinite(width) || !Number.isFinite(height)) return
        const limitX = Math.max(0, width * (scale.value - 1) * 0.5)
        const limitY = Math.max(0, height * (scale.value - 1) * 0.5)
        translateX.value = Math.max(-limitX, Math.min(limitX, startX.value + event.translationX))
        translateY.value = Math.max(-limitY, Math.min(limitY, startY.value + event.translationY))
      })
      .onEnd(() => {
        if (scale.value <= 1.01) {
          translateX.value = withSpring(0)
          translateY.value = withSpring(0)
        }
      })
    const doubleTap = Gesture.Tap().numberOfTaps(2).onEnd(() => {
      if (scale.value > 1.05) {
        scale.value = withSpring(1)
        translateX.value = withSpring(0)
        translateY.value = withSpring(0)
      } else {
        scale.value = withSpring(2)
      }
    })
    const singleTap = Gesture.Tap().maxDuration(240).onEnd((_event, success) => {
      if (success && onOpen) runOnJS(onOpen)()
    })
    return Gesture.Simultaneous(Gesture.Exclusive(doubleTap, singleTap), Gesture.Simultaneous(pinch, pan))
  }, [height, onOpen, scale, startScale, startX, startY, translateX, translateY, width])

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }, { scale: scale.value }],
  }))

  return <View style={[styles.viewport, { width, height }]} accessibilityLabel={`每日处方大图：${title}`}>
    <GestureDetector gesture={gestures}>
      <Animated.View style={[styles.imageFrame, { width, height }, imageStyle]}>
        <PrescriptionArtwork draw={draw} width={width} height={height} uid={uid} nickname={nickname} avatarUrl={avatarUrl} />
      </Animated.View>
    </GestureDetector>
  </View>
}

export function PrescriptionArtworkViewer(props: Props) {
  const theme = useAppTheme()
  const { width, height, onClose, ...artworkProps } = props
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return <View style={[styles.fallback, { backgroundColor: theme.colors.surfaceMuted }]}><Text style={[styles.fallbackTitle, { color: theme.colors.text }]}>处方预览暂不可用</Text><Pressable accessibilityRole="button" onPress={onClose} style={styles.fallbackAction}><Text style={{ color: theme.colors.accent }}>关闭</Text></Pressable></View>
  }
  return <ArtworkGestureView {...artworkProps} width={width} height={height} />
}

const styles = StyleSheet.create({
  viewport: { overflow: 'hidden', alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  imageFrame: { alignItems: 'center', justifyContent: 'center' },
  fallback: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 8 },
  fallbackTitle: { fontSize: 14, fontWeight: '600' },
  fallbackAction: { minWidth: 72, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})
