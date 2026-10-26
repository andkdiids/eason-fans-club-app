/* eslint-disable react-hooks/immutability -- Reanimated SharedValue mutations run in UI-thread worklets and effects. */
import { Component, useEffect, useMemo, type ErrorInfo, type ReactNode } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'

type Props = Readonly<{
  uri: string
  width: number
  height: number
  title: string
  onLoadError: () => void
  onRetry: () => void
  onClose: () => void
}>

type BoundaryProps = Readonly<{ children: ReactNode; onRetry: () => void; onClose: () => void; onError: () => void }>

class ArtworkBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    if (__DEV__) console.warn('[PrescriptionDetailViewer] artwork view failed', error.message.slice(0, 240))
    this.props.onError()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <ViewerFallback onRetry={this.props.onRetry} onClose={this.props.onClose} />
  }
}

function ViewerFallback({ onRetry, onClose }: Pick<Props, 'onRetry' | 'onClose'>) {
  return <View style={styles.fallback}>
    <Text style={styles.fallbackTitle}>处方图片暂时无法打开</Text>
    <Pressable accessibilityRole="button" onPress={onRetry} style={styles.fallbackAction}><Text>重试</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={onClose} style={styles.fallbackAction}><Text>关闭</Text></Pressable>
  </View>
}

function ArtworkGestureView({ uri, width, height, title, onLoadError }: Pick<Props, 'uri' | 'width' | 'height' | 'title' | 'onLoadError'>) {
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
    return Gesture.Race(doubleTap, Gesture.Simultaneous(pinch, pan))
  }, [height, scale, startScale, startX, startY, translateX, translateY, width])

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }, { scale: scale.value }],
  }))

  return <View style={[styles.viewport, { width, height }]} accessibilityLabel={`每日处方大图：${title}`}>
    <GestureDetector gesture={gestures}>
      <Animated.View style={[styles.imageFrame, { width, height }, imageStyle]}>
        <Image source={{ uri }} resizeMode="contain" style={{ width, height }} accessibilityLabel={title} onError={onLoadError} />
      </Animated.View>
    </GestureDetector>
  </View>
}

export function PrescriptionArtworkViewer(props: Props) {
  const { uri, width, height, onRetry, onClose, onLoadError } = props
  if (!uri.startsWith('file://') || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return <ViewerFallback onRetry={onRetry} onClose={onClose} />
  }
  return <ArtworkBoundary onRetry={onRetry} onClose={onClose} onError={onLoadError}>
    <ArtworkGestureView {...props} />
  </ArtworkBoundary>
}

const styles = StyleSheet.create({
  viewport: { overflow: 'hidden', alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  imageFrame: { alignItems: 'center', justifyContent: 'center' },
  fallback: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#F2F1EE' },
  fallbackTitle: { color: '#36352F', fontSize: 14, fontWeight: '600' },
  fallbackAction: { minWidth: 72, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})
