import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { Canvas, Circle, Group, Line, Oval, Points, RadialGradient, vec } from '@shopify/react-native-skia'
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { galaxyPoolGeometry, GALAXY_QUALITY, GALAXY_SHOOTING_STARS, GALAXY_STAR_ARMS, GALAXY_STAR_LAYERS } from '@/src/lib/angel-gift-material'
import { isAngelGiftRevealActive, type AngelGiftRevealPhase } from '@/src/lib/angel-gift-reveal'
import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { BadgeArtwork } from './BadgeMaterial'
import { AngelGiftReveal } from './AngelGiftReveal'

type Props = {
  phase: AngelGiftRevealPhase
  draw: AngelGiftDraw | null
  reduced: boolean
  active: boolean
  quality: number
  clock: SharedValue<number>
  rotation: SharedValue<number>
  charge: SharedValue<number>
  onGalaxyAccelerated: () => void
  onMinimumChargeElapsed: () => void
  onBadgeReady: () => void
  onBadgeEmergenceFinished: () => void
  onCardExpanded: () => void
  onDismiss: () => void
}
const CENTER = vec(160, 102)

function StarArm({ index, count, clock, rotation, convergence }: { index: number; count: number; clock: SharedValue<number>; rotation: SharedValue<number>; convergence: SharedValue<number> }) {
  const points = useMemo(() => GALAXY_STAR_ARMS[index]!.slice(0, count), [count, index])
  const transform = useDerivedValue(() => [
    { translateX: 160 }, { translateY: 102 }, { rotate: rotation.value * (index % 2 ? -0.66 : 1) },
    { scale: 1 - convergence.value * 0.92 }, { translateX: -160 }, { translateY: -102 },
  ])
  const opacity = useDerivedValue(() => (0.48 + Math.sin(clock.value * 0.7 + index * 1.9) * 0.18) * (1 - convergence.value * 0.75))
  return <Group transform={transform} opacity={opacity}><Points points={points} mode="points" strokeWidth={index === 0 ? 2.3 : 1.8} strokeCap="round" color={index === 1 ? '#B3BCCF' : '#E4D2A2'} /></Group>
}

function BackgroundLayer({ index, count, clock, rotation, convergence }: { index: number; count: number; clock: SharedValue<number>; rotation: SharedValue<number>; convergence: SharedValue<number> }) {
  const points = useMemo(() => GALAXY_STAR_LAYERS[index]!.slice(0, count).map(({ x, y }) => ({ x, y })), [count, index])
  const transform = useDerivedValue(() => [
    { translateX: 160 }, { translateY: 102 },
    { rotate: rotation.value * (index === 0 ? -0.035 : index === 1 ? 0.07 : -0.12) },
    { scale: 1 - convergence.value * 0.28 },
    { translateX: -160 }, { translateY: -102 },
  ])
  const opacity = useDerivedValue(() => {
    const depth = index === 0 ? 0.26 : index === 1 ? 0.42 : 0.58
    const rate = index === 0 ? 0.17 : index === 1 ? 0.31 : 0.53
    return (depth + (Math.sin(clock.value * rate + index * 1.73) + 1) * (index === 2 ? 0.105 : 0.07)) * (1 - convergence.value * 0.6)
  })
  return <Group transform={transform} opacity={opacity}>
    <Points points={points} mode="points" strokeWidth={index === 0 ? 1.15 : index === 1 ? 1.65 : 2.2} strokeCap="round" color={index === 0 ? '#AAB7C7' : index === 1 ? '#D4C49A' : '#E8D9B7'} />
  </Group>
}

function OrbitParticle({ clock, charge, orbit, direction, phase, radiusX, radiusY, size, color }: { clock: SharedValue<number>; charge: SharedValue<number>; orbit: number; direction: number; phase: number; radiusX: number; radiusY: number; size: number; color: string }) {
  const position = useDerivedValue(() => {
    const angle = clock.value * orbit * (1 + charge.value * 1.6) * direction + phase
    return vec(CENTER.x + Math.cos(angle) * radiusX, CENTER.y + Math.sin(angle) * radiusY)
  })
  const opacity = useDerivedValue(() => 0.45 + (Math.sin(clock.value * 1.3 + phase) + 1) * 0.2)
  return <Circle c={position} r={size} color={color} opacity={opacity} />
}

function MovingField({ clock, rotation, charge, convergence, quality }: Pick<Props, 'clock' | 'rotation' | 'charge' | 'quality'> & { convergence: SharedValue<number> }) {
  const settings = GALAXY_QUALITY[quality] || GALAXY_QUALITY[2]
  const orbit = useDerivedValue(() => [{ rotate: rotation.value * 0.55 }])
  const counter = useDerivedValue(() => [{ rotate: -rotation.value * 0.37 + 0.8 }])
  const halo = useDerivedValue(() => [{ rotate: rotation.value * 9 }])
  const coreRadius = useDerivedValue(() => 27 + (Math.sin(clock.value * 1.15) + 1) * 1.1 + charge.value * 5)
  const glowOpacity = useDerivedValue(() => 0.18 + (Math.sin(clock.value * 0.42) + 1) * 0.035 + charge.value * 0.22)
  const nebulaOpacityA = useDerivedValue(() => 0.12 * (1 - convergence.value * 0.22))
  const nebulaOpacityB = useDerivedValue(() => 0.1 * (1 - convergence.value * 0.22))
  const layerCounts = [Math.ceil(settings.stars * 0.34), Math.ceil(settings.stars * 0.36), Math.floor(settings.stars * 0.3)]
  const shooting = useDerivedValue(() => {
    let low = 0
    let high = GALAXY_SHOOTING_STARS.length - 1
    let candidate = -1
    while (low <= high) {
      const middle = (low + high) >> 1
      if (GALAXY_SHOOTING_STARS[middle]!.at <= clock.value) { candidate = middle; low = middle + 1 }
      else high = middle - 1
    }
    if (candidate >= 0) {
      const event = GALAXY_SHOOTING_STARS[candidate]!
      const progress = (clock.value - event.at) / event.duration
      if (progress >= 0 && progress <= 1) {
        const travel = 54 * progress
        const dx = Math.cos(event.angle) * travel
        const dy = Math.sin(event.angle) * travel
        return { x: event.x + dx, y: event.y + dy, opacity: Math.sin(progress * Math.PI) * 0.8 }
      }
    }
    return { x: -100, y: -100, opacity: 0 }
  })
  const shootingHead = useDerivedValue(() => vec(shooting.value.x, shooting.value.y))
  const shootingTail = useDerivedValue(() => vec(shooting.value.x - 22, shooting.value.y - 10))
  const shootingOpacity = useDerivedValue(() => shooting.value.opacity)
  return <>
    {settings.nebula ? <>
      <Circle c={vec(112, 91)} r={102} opacity={nebulaOpacityA}><RadialGradient c={vec(112, 91)} r={102} colors={['#776B9E55', '#536C7A24', '#18233200']} /></Circle>
      <Circle c={vec(220, 113)} r={91} opacity={nebulaOpacityB}><RadialGradient c={vec(220, 113)} r={91} colors={['#637A8A3D', '#665C8940', '#18233200']} /></Circle>
    </> : null}
    {layerCounts.map((count, index) => <BackgroundLayer key={`depth-${index}`} index={index} count={count} clock={clock} rotation={rotation} convergence={convergence} />)}
    {Array.from({ length: settings.arms }, (_, index) => <StarArm key={index} index={index} count={Math.floor(settings.stars / settings.arms)} clock={clock} rotation={rotation} convergence={convergence} />)}
    <Group origin={CENTER} transform={orbit}><Oval x={30} y={45} width={260} height={118} style="stroke" strokeWidth={0.8} color="#A5B9C7" opacity={0.35} /></Group>
    <Group origin={CENTER} transform={counter}><Oval x={49} y={54} width={222} height={98} style="stroke" strokeWidth={0.65} color="#C7B18C" opacity={0.32} /></Group>
    <OrbitParticle clock={clock} charge={charge} orbit={0.25} direction={1} phase={0.2} radiusX={130} radiusY={59} size={2.6} color="#D9C48F" />
    <OrbitParticle clock={clock} charge={charge} orbit={0.2} direction={-1} phase={1.9} radiusX={111} radiusY={49} size={2.1} color="#BDC9DB" />
    <OrbitParticle clock={clock} charge={charge} orbit={0.31} direction={1} phase={3.4} radiusX={130} radiusY={59} size={1.7} color="#ECD9AE" />
    <OrbitParticle clock={clock} charge={charge} orbit={0.18} direction={-1} phase={4.7} radiusX={111} radiusY={49} size={1.9} color="#AFC5D0" />
    <OrbitParticle clock={clock} charge={charge} orbit={0.22} direction={1} phase={5.4} radiusX={130} radiusY={59} size={1.5} color="#D9C48F" />
    <Circle c={CENTER} r={coreRadius} opacity={0.95}><RadialGradient c={CENTER} r={48} colors={['#CAB47D', '#877B6655', '#343E4C00']} /></Circle>
    <Circle c={CENTER} r={coreRadius} style="stroke" strokeWidth={0.8} color="#CFBD8C" opacity={0.45} />
    <Group origin={CENTER} transform={halo}><Oval x={CENTER.x - 35} y={CENTER.y - 13} width={70} height={26} style="stroke" strokeWidth={0.9} color="#E8D59E" opacity={glowOpacity} /></Group>
    {settings.nebula ? <Line p1={shootingHead} p2={shootingTail} color="#F6E6B8" strokeWidth={1.2} strokeCap="round" opacity={shootingOpacity} /> : null}
  </>
}

export function GalaxyPool({ phase, draw, reduced, active, quality, clock, rotation, charge, onGalaxyAccelerated, onMinimumChargeElapsed, onBadgeReady, onBadgeEmergenceFinished, onCardExpanded, onDismiss }: Props) {
  const [width, setWidth] = useState(320)
  const geometry = galaxyPoolGeometry(width)
  const { height, scale, offsetX, offsetY, centerY, captionBottom } = geometry
  const convergence = useSharedValue(0)
  const coreProgress = useSharedValue(0)
  const revealProgress = useSharedValue(0)
  const panelProgress = useSharedValue(0)
  const readyDrawId = useRef<string | null>(null)
  const activeDraw = draw && isAngelGiftRevealActive(phase) ? draw : null
  const panelWidth = Math.max(1, width - 16)
  const panelHeight = Math.max(460, Math.min(520, panelWidth * 1.45))
  const targetHeight = panelHeight + 16
  const badgeSize = Math.min(170, width * 0.48)
  const badgeTop = 30

  const reportBadgeReady = useCallback(() => {
    if (!activeDraw || readyDrawId.current === activeDraw.id) return
    readyDrawId.current = activeDraw.id
    onBadgeReady()
  }, [activeDraw, onBadgeReady])

  useEffect(() => {
    const target = phase === 'CORE_CHARGE' ? 0.82 : phase === 'BADGE_EMERGE' || phase === 'BADGE_REVEAL' || phase === 'RESULT' ? 1 : phase === 'GALAXY_ACCELERATE' ? 0.36 : 0
    convergence.value = withTiming(target, { duration: reduced ? 160 : 520 })
    return () => cancelAnimation(convergence)
  }, [convergence, phase, reduced])

  useEffect(() => {
    if (phase === 'GALAXY_ACCELERATE') {
      coreProgress.value = 0
      revealProgress.value = 0
      panelProgress.value = 0
      coreProgress.value = withTiming(1, { duration: reduced ? 120 : 400 }, (finished) => {
        if (finished) scheduleOnRN(onGalaxyAccelerated)
      })
    } else if (phase === 'CORE_CHARGE') {
      coreProgress.value = 0
      coreProgress.value = withTiming(1, { duration: reduced ? 180 : 1120 }, (finished) => {
        if (finished) scheduleOnRN(onMinimumChargeElapsed)
      })
    } else if (phase === 'BADGE_EMERGE') {
      revealProgress.value = 0
      revealProgress.value = withTiming(1, { duration: reduced ? 180 : 820 }, (finished) => {
        if (finished) scheduleOnRN(onBadgeEmergenceFinished)
      })
      panelProgress.value = withTiming(reduced ? 1 : 0.42, { duration: reduced ? 180 : 820 })
    } else if (phase === 'BADGE_REVEAL') {
      panelProgress.value = withTiming(1, { duration: reduced ? 180 : 620 }, (finished) => {
        if (finished) scheduleOnRN(onCardExpanded)
      })
    } else if (phase === 'RESULT') {
      revealProgress.value = 1
      panelProgress.value = 1
    } else if (phase === 'IDLE' || phase === 'DISMISSED' || phase === 'ERROR') {
      coreProgress.value = 0
      revealProgress.value = withTiming(0, { duration: reduced ? 0 : 180 })
      panelProgress.value = withTiming(0, { duration: reduced ? 0 : 220 })
    }
    return () => { cancelAnimation(coreProgress); cancelAnimation(revealProgress); cancelAnimation(panelProgress) }
  }, [coreProgress, onBadgeEmergenceFinished, onCardExpanded, onGalaxyAccelerated, onMinimumChargeElapsed, panelProgress, phase, reduced, revealProgress])

  useEffect(() => { readyDrawId.current = null }, [draw?.id])

  const badgeStyle = useAnimatedStyle(() => {
    const progress = Math.max(0, Math.min(1, revealProgress.value))
    const coreCenter = centerY
    const targetCenter = badgeTop + badgeSize / 2
    return {
      opacity: interpolate(progress, [0, 0.12, 0.72, 1], [0, 0.36, 1, 1]),
      transform: [
        { perspective: 720 },
        { rotateY: `${interpolate(progress, [0, 0.65, 1], [-36, 7, 0])}deg` },
        { translateY: (coreCenter - targetCenter) * (1 - progress) },
        { scale: 0.16 + progress * 0.84 },
      ],
    }
  })
  const containerStyle = useAnimatedStyle(() => ({ height: height + (targetHeight - height) * panelProgress.value }))
  const chargeStyle = useDerivedValue(() => 0.9 + Math.sin(coreProgress.value * Math.PI) * 0.1 + charge.value * 0.08)
  const isDrawing = phase !== 'IDLE' && phase !== 'DISMISSED' && phase !== 'ERROR'
  return <Animated.View style={[styles.pool, containerStyle]} accessibilityLabel="天使的礼物银河奖池" onLayout={(event) => { const nextWidth = event.nativeEvent.layout.width; if (Math.abs(nextWidth - width) > 0.5) setWidth(nextWidth) }}>
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Group transform={[{ translateX: offsetX }, { translateY: offsetY }, { scale }]}>
        {active && !reduced ? <MovingField clock={clock} rotation={rotation} charge={chargeStyle} convergence={convergence} quality={quality} /> : <>
          <Circle c={vec(112, 91)} r={94} opacity={0.1}><RadialGradient c={vec(112, 91)} r={94} colors={['#776B9E55', '#536C7A24', '#18233200']} /></Circle>
          {GALAXY_STAR_LAYERS.map((layer, index) => {
            const visible = Math.ceil(layer.length * (quality === 0 ? 1 : quality === 1 ? 0.7 : 0.4))
            return <Points key={`static-${index}`} points={layer.slice(0, visible).map(({ x, y }) => ({ x, y }))} mode="points" strokeWidth={index === 0 ? 1.15 : index === 1 ? 1.65 : 2.2} color={index === 0 ? '#AAB7C7' : index === 1 ? '#D4C49A' : '#E8D9B7'} opacity={index === 0 ? 0.28 : 0.42} />
          })}
          <Oval x={30} y={45} width={260} height={118} style="stroke" strokeWidth={0.8} color="#A5B9C7" opacity={0.32} />
          <Oval x={49} y={54} width={222} height={98} style="stroke" strokeWidth={0.65} color="#C7B18C" opacity={0.28} />
          <Circle c={CENTER} r={30} color="#C5AE77" opacity={0.32} />
          <Circle c={CENTER} r={20} opacity={0.7}><RadialGradient c={CENTER} r={24} colors={['#E0D09B', '#877B6655', '#343E4C00']} /></Circle>
        </>}
      </Group>
    </Canvas>
    <Text pointerEvents="none" style={[styles.core, { left: width / 2 - 18 * scale, top: centerY - 18 * scale, fontSize: 29 * scale, lineHeight: 36 * scale }]}>{isDrawing ? '✧' : '✦'}</Text>
    {activeDraw ? <Animated.View pointerEvents="none" style={[styles.poolBadgeReveal, { left: (width - badgeSize) / 2, top: badgeTop, width: badgeSize, height: badgeSize }, badgeStyle]}>
      <BadgeArtwork id={activeDraw.badge?.id || activeDraw.id} imageUrl={activeDraw.badge?.imageUrl || null} rarity={activeDraw.badge?.rarity || ''} size={badgeSize} mode="reveal" reduced={reduced} revealProgress={revealProgress} onReady={reportBadgeReady} onLoadError={reportBadgeReady} />
    </Animated.View> : null}
    {activeDraw ? <AngelGiftReveal draw={activeDraw} width={panelWidth} height={panelHeight} panelProgress={panelProgress} clock={clock} reduced={reduced} canInteract={phase === 'RESULT'} onDismiss={onDismiss} /> : null}
    <Text pointerEvents="none" style={[styles.caption, { bottom: captionBottom }]}>{isDrawing ? '星光正在汇聚' : '收藏一枚属于你的星光'}</Text>
  </Animated.View>
}

const styles = StyleSheet.create({
  pool: { width: '100%', backgroundColor: '#0D1824', borderRadius: 12, overflow: 'hidden', alignItems: 'center', marginBottom: 16 },
  core: { position: 'absolute', fontSize: 29, lineHeight: 36, color: '#E5D4A9' },
  poolBadgeReveal: { position: 'absolute', zIndex: 2, alignItems: 'center', justifyContent: 'center' },
  caption: { position: 'absolute', color: '#B7C2CD', fontSize: 12, letterSpacing: 0.3 },
})
