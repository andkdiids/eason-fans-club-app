import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { LAUNCH_PARTICLE_DESCRIPTORS, LAUNCH_TIMINGS } from '@/src/lib/branded-launch'

type ParticleDescriptor = (typeof LAUNCH_PARTICLE_DESCRIPTORS)[number]

function LaunchParticle({ descriptor, reduceMotion }: { descriptor: ParticleDescriptor; reduceMotion: boolean }) {
  const progress = useSharedValue(0)

  useEffect(() => {
    progress.value = 0
    progress.value = withDelay(
      reduceMotion ? 0 : descriptor.delayMs,
      withTiming(1, { duration: reduceMotion ? LAUNCH_TIMINGS.reducedMotionDurationMs : LAUNCH_TIMINGS.particleDurationMs }),
    )
    return () => cancelAnimation(progress)
  }, [descriptor.delayMs, progress, reduceMotion])

  const animatedStyle = useAnimatedStyle(() => {
    const value = progress.value
    const fadeIn = Math.min(value / 0.2, 1)
    const fadeOut = Math.min((1 - value) / 0.42, 1)
    const fade = Math.max(0, Math.min(fadeIn, fadeOut))
    const motionScale = reduceMotion ? 1 : 0.78 + value * 0.22
    return {
      opacity: fade * descriptor.opacity,
      transform: [
        { translateX: reduceMotion ? 0 : descriptor.driftX * value },
        { translateY: reduceMotion ? 0 : descriptor.driftY * value },
        { scale: motionScale },
      ],
    }
  }, [descriptor.driftX, descriptor.driftY, descriptor.opacity, reduceMotion])

  return (
    <Animated.View
      accessible={false}
      style={[
        styles.particle,
        {
          backgroundColor: descriptor.color,
          height: descriptor.size,
          left: 150 + descriptor.x,
          marginLeft: descriptor.size / -2,
          marginTop: descriptor.size / -2,
          top: 135 + descriptor.y,
          width: descriptor.size,
        },
        animatedStyle,
      ]}
    />
  )
}

export function LaunchParticles({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.field}>
      {LAUNCH_PARTICLE_DESCRIPTORS.map((descriptor) => <LaunchParticle descriptor={descriptor} key={descriptor.id} reduceMotion={reduceMotion} />)}
    </View>
  )
}

const styles = StyleSheet.create({
  field: {
    height: 270,
    alignSelf: 'center',
    position: 'absolute',
    top: '50%',
    transform: [{ translateY: -135 }],
    width: 300,
  },
  particle: {
    borderRadius: 99,
    position: 'absolute',
  },
})
