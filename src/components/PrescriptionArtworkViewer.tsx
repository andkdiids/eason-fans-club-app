/* eslint-disable react-hooks/immutability -- Reanimated SharedValue mutations run in UI-thread worklets and effects. */
import { useEffect, useMemo } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'

type Props = Readonly<{ uri: string; width: number; height: number; title: string }>

export function PrescriptionArtworkViewer({ uri, width, height, title }: Props) {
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
  }, [scale, translateX, translateY, uri])

  const gestures = useMemo(() => {
    const pinch = Gesture.Pinch()
      .onStart(() => { startScale.value = scale.value })
      .onUpdate((event) => { scale.value = Math.max(1, Math.min(3, startScale.value * event.scale)) })
      .onEnd(() => { if (scale.value < 1.02) scale.value = withSpring(1) })
    const pan = Gesture.Pan()
      .onStart(() => { startX.value = translateX.value; startY.value = translateY.value })
      .onUpdate((event) => {
        if (scale.value <= 1.01) return
        const limitX = width * (scale.value - 1) * 0.5
        const limitY = height * (scale.value - 1) * 0.5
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
    return Gesture.Simultaneous(pinch, pan, doubleTap)
  }, [scale, startScale, startX, startY, translateX, translateY, width, height])

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }))

  return (
    <View style={[styles.viewport, { width, height }]} accessibilityLabel={`每日处方大图：${title}`}>
      <GestureDetector gesture={gestures}>
        <Animated.View style={[styles.imageFrame, { width, height }, imageStyle]}>
          <Image source={{ uri }} resizeMode="contain" style={{ width, height }} accessibilityLabel={title} />
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  viewport: { overflow: 'hidden', alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  imageFrame: { alignItems: 'center', justifyContent: 'center' },
})
