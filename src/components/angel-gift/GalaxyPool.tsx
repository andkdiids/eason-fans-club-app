import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Canvas, Circle, Group, Oval, Points, RadialGradient, vec } from '@shopify/react-native-skia'
import Animated, { cancelAnimation, useAnimatedStyle, useDerivedValue, useSharedValue, withSequence, withTiming, type SharedValue } from 'react-native-reanimated'
import { GALAXY_QUALITY, GALAXY_STAR_ARMS } from '@/src/lib/angel-gift-material'
import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { BadgeArtwork } from './BadgeMaterial'

type Props = { revealing: boolean; reduced: boolean; active: boolean; quality: number; clock: SharedValue<number>; rotation: SharedValue<number>; charge: SharedValue<number>; revealDraw: AngelGiftDraw | null }
const CENTER = vec(160, 146)

function StarArm({ index, count, clock, rotation, convergence }: { index: number; count: number; clock: SharedValue<number>; rotation: SharedValue<number>; convergence: SharedValue<number> }) {
  const points = useMemo(() => GALAXY_STAR_ARMS[index]!.slice(0, count), [count, index])
  const transform = useDerivedValue(() => [
    { translateX: 160 }, { translateY: 146 }, { rotate: rotation.value * (index % 2 ? -0.66 : 1) },
    { scale: 1 - convergence.value * 0.92 }, { translateX: -160 }, { translateY: -146 },
  ])
  const opacity = useDerivedValue(() => (0.48 + Math.sin(clock.value * 0.7 + index * 1.9) * 0.18) * (1 - convergence.value * 0.75))
  return <Group transform={transform} opacity={opacity}><Points points={points} mode="points" strokeWidth={index === 0 ? 2.3 : 1.8} strokeCap="round" color={index === 1 ? '#B3BCCF' : '#E4D2A2'} /></Group>
}

function MovingField({ clock, rotation, charge, convergence, quality }: Pick<Props, 'clock' | 'rotation' | 'charge' | 'quality'> & { convergence: SharedValue<number> }) {
  const settings = GALAXY_QUALITY[quality] || GALAXY_QUALITY[2]
  const orbit = useDerivedValue(() => [{ rotate: rotation.value * 0.55 }])
  const counter = useDerivedValue(() => [{ rotate: -rotation.value * 0.37 + 0.8 }])
  const coreRadius = useDerivedValue(() => 27 + (Math.sin(clock.value * 1.15) + 1) * 1.1 + charge.value * 5)
  const glowOpacity = useDerivedValue(() => 0.18 + (Math.sin(clock.value * 0.42) + 1) * 0.035 + charge.value * 0.22)
  return <>
    {settings.nebula ? <Circle c={CENTER} r={138} opacity={glowOpacity}><RadialGradient c={CENTER} r={138} colors={['#8479AD88', '#47647C35', '#18233200']} /></Circle> : null}
    {Array.from({ length: settings.arms }, (_, index) => <StarArm key={index} index={index} count={Math.floor(settings.stars / settings.arms)} clock={clock} rotation={rotation} convergence={convergence} />)}
    <Group origin={CENTER} transform={orbit}><Oval x={45} y={76} width={230} height={140} style="stroke" strokeWidth={0.8} color="#A5B9C7" opacity={0.35} /><Circle cx={45} cy={146} r={2.4} color="#D9C48F" /></Group>
    <Group origin={CENTER} transform={counter}><Oval x={65} y={88} width={190} height={116} style="stroke" strokeWidth={0.6} color="#C7B18C" opacity={0.3} /><Circle cx={255} cy={146} r={1.9} color="#BDC9DB" /></Group>
    <Circle c={CENTER} r={coreRadius} opacity={0.95}><RadialGradient c={CENTER} r={48} colors={['#CAB47D', '#877B6655', '#343E4C00']} /></Circle>
    <Circle c={CENTER} r={coreRadius} style="stroke" strokeWidth={0.8} color="#CFBD8C" opacity={0.45} />
  </>
}

export function GalaxyPool({ revealing, reduced, active, quality, clock, rotation, charge, revealDraw }: Props) {
  const [width, setWidth] = useState(320)
  const convergence = useSharedValue(0)
  const badgeScale = useSharedValue(0.1)
  const badgeOpacity = useSharedValue(0)
  const badgeRotation = useSharedValue(-55)
  useEffect(() => {
    const showing = Boolean(revealing && revealDraw)
    convergence.value = withTiming(showing ? 1 : 0, { duration: reduced ? 0 : showing ? 470 : 650 })
    badgeOpacity.value = withTiming(showing ? 1 : 0, { duration: reduced ? 0 : 180 })
    badgeRotation.value = withTiming(showing ? 0 : -55, { duration: reduced ? 0 : 560 })
    badgeScale.value = showing && !reduced ? withSequence(withTiming(0.4, { duration: 130 }), withTiming(1.08, { duration: 300 }), withTiming(1, { duration: 180 })) : withTiming(showing ? 1 : 0.1, { duration: 0 })
    return () => { cancelAnimation(convergence); cancelAnimation(badgeScale); cancelAnimation(badgeOpacity); cancelAnimation(badgeRotation) }
  }, [badgeOpacity, badgeRotation, badgeScale, convergence, reduced, revealDraw, revealing])
  const badgeStyle = useAnimatedStyle(() => ({ opacity: badgeOpacity.value, transform: [{ perspective: 680 }, { rotateY: `${badgeRotation.value}deg` }, { scale: badgeScale.value }] }))
  return <View style={styles.pool} accessibilityLabel="天使的礼物银河奖池" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Group transform={[{ scale: width / 320 }]}>
        {active && !reduced ? <MovingField clock={clock} rotation={rotation} charge={charge} convergence={convergence} quality={quality} /> : <>
          <Oval x={45} y={76} width={230} height={140} style="stroke" strokeWidth={0.8} color="#A5B9C7" opacity={0.3} />
          <Points points={GALAXY_STAR_ARMS[0]!} mode="points" strokeWidth={2} color="#C9C3B2" opacity={0.5} />
          <Circle c={CENTER} r={30} color="#C5AE77" opacity={0.3} />
        </>}
      </Group>
    </Canvas>
    <Text style={[styles.core, { top: width / 320 * 146 - 18 }]}>{revealing ? '✧' : '✦'}</Text>
    {revealDraw && revealing ? <Animated.View style={[styles.poolBadgeReveal, { top: width / 320 * 146 - 54 }, badgeStyle]}>
      <BadgeArtwork id={revealDraw.id} imageUrl={revealDraw.badge?.imageUrl || null} rarity={revealDraw.badge?.rarity || ''} size={108} mode="reveal" reduced={reduced} />
    </Animated.View> : null}
    <Text style={styles.caption}>{revealing ? '星光正在汇聚' : '收藏一枚属于你的星光'}</Text>
  </View>
}

const styles = StyleSheet.create({
  pool: { height: 280, width: '100%', backgroundColor: '#0D1824', borderRadius: 12, overflow: 'hidden', alignItems: 'center', marginBottom: 16 },
  core: { position: 'absolute', fontSize: 29, lineHeight: 36, color: '#E5D4A9' },
  poolBadgeReveal: { position: 'absolute', width: 108, height: 108, alignItems: 'center', justifyContent: 'center' },
  caption: { position: 'absolute', bottom: 16, color: '#B7C2CD', fontSize: 12, letterSpacing: 0.3 },
})
