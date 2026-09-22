import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { BRAND_COPY, canFinishLaunch, launchDurationMs, LAUNCH_TIMINGS, shouldShowLaunchLoading } from '@/src/lib/branded-launch'
import { LaunchParticles } from '@/src/components/LaunchParticles'

const BRAND_BLUE = '#1B6B89'
const BRAND_GRAY = '#817E78'

type BrandedLaunchScreenProps = {
  bootstrapReady: boolean
  onAnimationComplete?: () => void
  onHidden: () => void
}

export function BrandedLaunchScreen({ bootstrapReady, onAnimationComplete, onHidden }: BrandedLaunchScreenProps) {
  const insets = useSafeAreaInsets()
  const [reduceMotion, setReduceMotion] = useState(false)
  const [animationComplete, setAnimationComplete] = useState(false)
  const hasStartedFade = useRef(false)
  const hasReportedAnimationComplete = useRef(false)
  const animationProgress = useSharedValue(0)
  const opacity = useSharedValue(1)

  useEffect(() => {
    let mounted = true
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled)
    }).catch(() => undefined)
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion)
    return () => {
      mounted = false
      subscription.remove()
    }
  }, [])

  const reportAnimationComplete = useCallback(() => {
    if (hasReportedAnimationComplete.current) return
    hasReportedAnimationComplete.current = true
    setAnimationComplete(true)
    onAnimationComplete?.()
  }, [onAnimationComplete])

  useEffect(() => {
    animationProgress.value = 0
    animationProgress.value = withTiming(1, { duration: launchDurationMs(reduceMotion) }, (finished) => {
      if (finished) scheduleOnRN(reportAnimationComplete)
    })
    return () => cancelAnimation(animationProgress)
  }, [animationProgress, reduceMotion, reportAnimationComplete])

  const finish = useCallback(() => {
    onHidden()
  }, [onHidden])

  useEffect(() => {
    if (!canFinishLaunch({ bootstrapReady, animationComplete }) || hasStartedFade.current) return
    hasStartedFade.current = true
    opacity.value = withTiming(0, { duration: reduceMotion ? LAUNCH_TIMINGS.reducedMotionFadeMs : LAUNCH_TIMINGS.fadeDurationMs }, (finished) => {
      if (finished) scheduleOnRN(finish)
    })
  }, [animationComplete, bootstrapReady, finish, opacity, reduceMotion])

  const overlayStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))
  const titleStyle = useAnimatedStyle(() => {
    const value = animationProgress.value
    const reveal = Math.max(0, Math.min(1, value / 0.36))
    return { opacity: reveal, transform: [{ translateY: 8 * (1 - reveal) }, { scale: 0.97 + reveal * 0.03 }] }
  })
  const acronymStyle = useAnimatedStyle(() => {
    const reveal = Math.max(0, Math.min(1, (animationProgress.value - 0.28) / 0.26))
    return { opacity: reveal, transform: [{ translateY: 6 * (1 - reveal) }] }
  })
  const sloganStyle = useAnimatedStyle(() => {
    const reveal = Math.max(0, Math.min(1, (animationProgress.value - 0.48) / 0.24))
    return { opacity: reveal, transform: [{ translateY: 5 * (1 - reveal) }] }
  })

  const showLoading = shouldShowLaunchLoading({ bootstrapReady, animationComplete })

  return (
    <Animated.View accessible accessibilityLabel={[BRAND_COPY.title, BRAND_COPY.acronym, BRAND_COPY.slogan].join('，')} style={[styles.overlay, overlayStyle]}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'bottom']} style={[styles.safeArea, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.content}>
          <LaunchParticles reduceMotion={reduceMotion} />
          <View accessible={false} style={styles.brandGroup}>
            <Animated.Text accessible={false} style={[styles.title, titleStyle]}>{BRAND_COPY.title}</Animated.Text>
            <Animated.Text accessible={false} style={[styles.acronym, acronymStyle]}>{BRAND_COPY.acronym}</Animated.Text>
            {!showLoading ? <Animated.Text accessible={false} style={[styles.slogan, sloganStyle]}>{BRAND_COPY.slogan}</Animated.Text> : null}
            {showLoading ? <View style={styles.loading}><ActivityIndicator color={BRAND_BLUE} size="small" /><Text style={styles.loadingLabel}>正在准备</Text></View> : null}
          </View>
        </View>
      </SafeAreaView>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: '#FFFFFF',
    elevation: 1000,
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 1000,
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  brandGroup: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 220,
  },
  title: {
    color: '#25221E',
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: 1.1,
    lineHeight: 46,
  },
  acronym: {
    color: BRAND_BLUE,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 7,
    lineHeight: 26,
    marginLeft: 7,
    marginTop: 7,
  },
  slogan: {
    color: BRAND_GRAY,
    fontSize: 13,
    fontWeight: '400',
    letterSpacing: 1.3,
    lineHeight: 21,
    marginTop: 10,
  },
  loading: {
    alignItems: 'center',
    gap: 8,
    marginTop: 24,
  },
  loadingLabel: {
    color: BRAND_GRAY,
    fontSize: 12,
  },
})
