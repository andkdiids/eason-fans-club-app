import { useCallback, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import Animated, { cancelAnimation, Easing, interpolate, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import type { ThemeRevealGeometry } from '@/src/theme/theme-transition'

export type ThemeAccentTransition = ThemeRevealGeometry & {
  id: number
  color: string
  reducedMotion: boolean
}

const REVEAL_FEATHER_DP = 26
const REVEAL_DURATION_MS = 520
const REVEAL_COMMIT_PROGRESS = 0.84
const TEXTURE_RADIUS_DP = 256

/** One static, feathered color surface; only its GPU transform changes per frame.
 * The app, text, and icons stay live and unscaled. This is not a screenshot mask.
 */
export function ThemeTransitionLayer({ transition, onCommit, onFinish }: { transition: ThemeAccentTransition; onCommit: (id: number) => void; onFinish: (id: number) => void }) {
  const progress = useSharedValue(0)
  const radius = Math.ceil(transition.maxRadius + REVEAL_FEATHER_DP)
  const diameter = TEXTURE_RADIUS_DP * 2
  const featherStart = Math.max(0, 1 - REVEAL_FEATHER_DP / radius)
  const commit = useCallback(() => onCommit(transition.id), [onCommit, transition.id])
  const finish = useCallback(() => onFinish(transition.id), [onFinish, transition.id])
  const accentStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(progress.value, [0, 1], [18 / TEXTURE_RADIUS_DP, radius / TEXTURE_RADIUS_DP]) }],
  }), [radius])

  useAnimatedReaction(
    () => progress.value >= REVEAL_COMMIT_PROGRESS,
    (reached, previous) => {
      if (reached && !previous) runOnJS(commit)()
    },
    [commit],
  )

  useEffect(() => {
    if (transition.reducedMotion) {
      onFinish(transition.id)
      return
    }
    // Reanimated SharedValue writes intentionally start the UI-thread animation.
    // eslint-disable-next-line react-hooks/immutability
    progress.value = 0
    progress.value = withTiming(1, { duration: REVEAL_DURATION_MS, easing: Easing.bezier(0.18, 0.22, 0.58, 1) }, (finished) => {
      if (finished) runOnJS(finish)()
    })
    return () => cancelAnimation(progress)
  }, [finish, onFinish, progress, transition.id, transition.reducedMotion])

  if (transition.reducedMotion) return null
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={StyleSheet.absoluteFill} testID="theme-live-accent-overlay">
      <Animated.View
        pointerEvents="none"
        style={[styles.reveal, {
          left: transition.originX - TEXTURE_RADIUS_DP,
          top: transition.originY - TEXTURE_RADIUS_DP,
          width: diameter,
          height: diameter,
        }, accentStyle]}
        testID="theme-live-radial-accent"
      >
        <Svg width={diameter} height={diameter} viewBox={`0 0 ${diameter} ${diameter}`}>
          <Defs>
            <RadialGradient id="theme-reveal-feather" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset={featherStart} stopColor={transition.color} stopOpacity={1} />
              <Stop offset={1} stopColor={transition.color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={TEXTURE_RADIUS_DP} cy={TEXTURE_RADIUS_DP} r={TEXTURE_RADIUS_DP} fill="url(#theme-reveal-feather)" />
        </Svg>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  reveal: { position: 'absolute' },
})
