import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { Canvas, LinearGradient, Points, RoundedRect, vec } from '@shopify/react-native-skia'
import { useDerivedValue, type SharedValue } from 'react-native-reanimated'
import { badgeFoilStyle, shouldAnimateCollectorFoil } from '@/src/lib/angel-gift-material'

export type CollectorCardVariant = 'compact' | 'reveal' | 'viewer'

type Props = Readonly<{
  id: string
  rarity: string
  owned: boolean
  variant: CollectorCardVariant
  width: number
  height: number
  active: boolean
  reduced: boolean
  clock?: SharedValue<number>
  tiltX?: SharedValue<number>
  tiltY?: SharedValue<number>
  children: React.ReactNode
}>

const FOIL_POSITIONS = [0, 0.22, 0.42, 0.62, 0.82, 1]
const FOIL_COLORS = ['#6DC8F000', '#74C8F326', '#E5B8F350', '#F4E2A755', '#94DFE930', '#F7F3E900']

type MovingFoilProps = Pick<Props, 'width' | 'height' | 'clock' | 'tiltX' | 'tiltY'> & {
  seed: number; radius: number; opacity: number
}

// Only visible, owned cards subscribe to the animated clock or device tilt.
function MovingFoil({ width, height, clock, tiltX, tiltY, seed, radius, opacity }: MovingFoilProps) {
  const reflection = useDerivedValue(() => {
    const time = clock?.value ?? 0
    const phase = seed % 97 / 97 * Math.PI * 2
    const xTilt = Math.max(-15, Math.min(15, tiltX?.value ?? 0))
    const yTilt = Math.max(-15, Math.min(15, tiltY?.value ?? 0))
    const sweepX = Math.sin(time * 0.19 + phase) * 0.2
    const sweepY = Math.cos(time * 0.13 + phase) * 0.12
    return {
      x: width * (0.5 + sweepX - yTilt * 0.026),
      y: height * (0.34 + sweepY + xTilt * 0.024),
    }
  })
  const pearlescentEnd = useDerivedValue(() => {
    const xTilt = Math.max(-15, Math.min(15, tiltX?.value ?? 0))
    const yTilt = Math.max(-15, Math.min(15, tiltY?.value ?? 0))
    return { x: width * (0.82 + xTilt * 0.018), y: height * (0.88 - yTilt * 0.018) }
  })
  return <RoundedRect x={1.5} y={1.5} width={width - 3} height={height - 3} r={radius - 1.5} opacity={opacity}>
    <LinearGradient start={reflection} end={pearlescentEnd} positions={FOIL_POSITIONS} colors={FOIL_COLORS} />
  </RoundedRect>
}

export function CollectorCardSurface({ id, rarity, owned, variant, width, height, active, reduced, clock, tiltX, tiltY, children }: Props) {
  const material = useMemo(() => badgeFoilStyle(id, rarity, owned), [id, owned, rarity])
  const radius = variant === 'compact' ? 10 : variant === 'reveal' ? 20 : 22
  const staticReflection = useMemo(() => {
    const phase = material.seed % 97 / 97 * Math.PI * 2
    return vec(width * (0.5 + Math.sin(phase) * 0.2), height * (0.34 + Math.cos(phase) * 0.12))
  }, [height, material.seed, width])
  const staticEnd = useMemo(() => vec(width * 0.82, height * 0.88), [height, width])
  const grain = useMemo(() => Array.from({ length: variant === 'compact' ? 14 : 28 }, (_, index) => ({
    x: 9 + ((material.grainSeed >>> (index % 20)) + index * 31) % Math.max(1, width - 18),
    y: 10 + (index * 47 + material.seed % 53) % Math.max(1, height - 20),
  })), [height, material.grainSeed, material.seed, variant, width])
  const foilOpacity = variant === 'compact' ? 0.14 : variant === 'reveal' ? 0.24 : 0.2
  const movingFoilOpacity = active && owned ? (reduced ? 0.14 : variant === 'compact' ? 0.12 : 0.29) : variant === 'compact' ? 0.025 : 0.045
  const animateFoil = shouldAnimateCollectorFoil(active, owned, reduced, variant)

  return (
    <View style={{ width, height, borderRadius: radius, overflow: 'hidden' }}>
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        <RoundedRect x={0} y={0} width={width} height={height} r={radius} color={material.paper} />
        {owned ? <RoundedRect x={1.5} y={1.5} width={width - 3} height={height - 3} r={radius - 1.5} opacity={foilOpacity}>
          <LinearGradient start={vec(0, height * material.highlightX)} end={vec(width, height * (0.5 + Math.sin(material.angle * Math.PI / 180) * 0.32))} colors={material.foil} />
        </RoundedRect> : null}
        {owned && (animateFoil ? <MovingFoil width={width} height={height} radius={radius} opacity={movingFoilOpacity} seed={material.seed} clock={clock} tiltX={tiltX} tiltY={tiltY} /> :
          <RoundedRect x={1.5} y={1.5} width={width - 3} height={height - 3} r={radius - 1.5} opacity={movingFoilOpacity}>
            <LinearGradient start={staticReflection} end={staticEnd} positions={FOIL_POSITIONS} colors={FOIL_COLORS} />
          </RoundedRect>)}
        <Points points={grain} mode="points" strokeWidth={0.7} color="#7E776A" opacity={0.045} />
        <RoundedRect x={1} y={1} width={width - 2} height={height - 2} r={radius - 1} style="stroke" strokeWidth={variant === 'compact' ? 1.7 : 2.6}>
          <LinearGradient start={vec(0, 0)} end={vec(width, height)} colors={material.metal} />
        </RoundedRect>
        <RoundedRect x={4} y={4} width={width - 8} height={height - 8} r={radius - 4} style="stroke" strokeWidth={0.65} color="#FFFFFF" opacity={0.72} />
      </Canvas>
      <View style={styles.content}>{children}</View>
    </View>
  )
}

const styles = StyleSheet.create({ content: { ...StyleSheet.absoluteFill, alignItems: 'center' } })
