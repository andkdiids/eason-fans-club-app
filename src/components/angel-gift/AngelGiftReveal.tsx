/* eslint-disable react-hooks/immutability -- Reanimated SharedValue mutations run in UI-thread worklets and effects. */
import { useEffect } from 'react'
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { angelGiftRevealHeading } from '@/src/lib/angel-gift-reveal'
import { BadgeArtwork } from './BadgeMaterial'
import { CollectorCardSurface } from './CollectorCardSurface'

type Props = Readonly<{
  draw: AngelGiftDraw
  visible: boolean
  reduced: boolean
  clock: SharedValue<number>
  onComplete: () => void
  onDismiss: () => void
}>

const BURST_PARTICLES = [
  { x: -92, y: -78, size: 4, delay: 0.1 }, { x: 88, y: -92, size: 3, delay: 0.14 },
  { x: -116, y: 2, size: 2.5, delay: 0.18 }, { x: 112, y: 16, size: 3.5, delay: 0.12 },
  { x: -70, y: 92, size: 3, delay: 0.2 }, { x: 76, y: 86, size: 2.5, delay: 0.16 },
]

export function AngelGiftReveal({ draw, visible, reduced, clock, onComplete, onDismiss }: Props) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const progress = useSharedValue(0)
  const cardWidth = Math.max(260, Math.min(400, screenWidth - 40, (screenHeight - 60) / 1.52))
  const cardHeight = Math.min(cardWidth * 1.52, screenHeight - 52)
  const artworkSize = Math.min(cardWidth * 0.62, cardHeight * 0.43)
  const cardStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.12, 1], [0, 1, 1]),
    transform: [
      { translateY: interpolate(progress.value, [0, 0.55, 1], [-cardHeight * 0.43, 18, 0]) },
      { scale: interpolate(progress.value, [0, 0.44, 0.72, 1], [0.62, 0.84, draw.isNewBadge ? 1.045 : draw.isDuplicate ? 1.015 : 1.03, 1]) },
    ],
  }))
  const artworkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.18, 0.32, 0.55], [0.45, 0.82, 1]),
    transform: [{ scale: interpolate(progress.value, [0.16, 0.58], [0.72, 1]) }],
  }))
  const copyStyle = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0.58, 0.8], [0, 1], Extrapolation.CLAMP) }))
  const backdropStyle = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0, 0.18, 1], [0, 0.78, 0.78]) }))

  useEffect(() => {
    if (!visible) { progress.value = 0; return }
    if (reduced) {
      progress.value = 1
      scheduleOnRN(onComplete)
      return
    }
    progress.value = 0
    const duration = draw.isNewBadge ? 2550 : draw.isDuplicate ? 2050 : 2300
    progress.value = withTiming(1, { duration, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished) scheduleOnRN(onComplete)
    })
    return () => { progress.value = 0 }
  }, [draw.isDuplicate, draw.isNewBadge, onComplete, progress, reduced, visible])

  return <Modal visible={visible} transparent animationType="none" onRequestClose={onDismiss} statusBarTranslucent>
    <View style={styles.root}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(239, 237, 229, 0.86)' }, backdropStyle]} />
      <View pointerEvents="none" style={styles.burst}>
        {BURST_PARTICLES.map((particle, index) => <BurstParticle key={index} progress={progress} particle={particle} />)}
      </View>
      <Animated.View style={[{ width: cardWidth, height: cardHeight }, styles.cardShadow, cardStyle]}>
        <CollectorCardSurface id={draw.badge?.id || draw.id} rarity={draw.badge?.rarity || 'RARE'} owned variant="reveal" width={cardWidth} height={cardHeight} active={!reduced} reduced={reduced} clock={clock}>
          <View style={styles.cardContent}>
            <View style={[styles.badgeSpotlight, { width: artworkSize * 1.28, height: artworkSize * 1.28 }]} />
            <Animated.View style={[styles.badge, { width: artworkSize, height: artworkSize }, artworkStyle]}>
              {draw.badge?.imageUrl
                ? <BadgeArtwork id={draw.badge.id} imageUrl={draw.badge.imageUrl} rarity={draw.badge.rarity || ''} size={artworkSize} mode="reveal" reduced={reduced} revealProgress={progress} />
                : <Text style={styles.fallbackGlyph}>✦</Text>}
            </Animated.View>
            <Animated.View style={[styles.copy, copyStyle]}>
              <Text accessibilityRole="header" style={styles.heading}>{angelGiftRevealHeading(draw.isNewBadge, draw.isDuplicate)}</Text>
              <Text style={styles.name} numberOfLines={2}>{draw.badge?.name || draw.prizeName}</Text>
              {draw.badge?.rarity ? <Text style={styles.meta}>{draw.badge.rarity}</Text> : null}
              {draw.isDuplicate ? <Text style={styles.status}>已收入余药架</Text> : draw.isNewBadge ? <Text style={styles.status}>新收藏</Text> : null}
              {draw.rewardAmount ? <Text style={styles.meta}>服务器记账 +{draw.rewardAmount} 挂号费</Text> : null}
            </Animated.View>
            <Pressable accessibilityRole="button" accessibilityLabel="收下本次结果" onPress={onDismiss} style={styles.accept}>
              <Text style={styles.acceptText}>收下</Text>
            </Pressable>
          </View>
        </CollectorCardSurface>
      </Animated.View>
    </View>
  </Modal>
}

function BurstParticle({ progress, particle }: { progress: SharedValue<number>; particle: { x: number; y: number; size: number; delay: number } }) {
  const style = useAnimatedStyle(() => {
    const local = Math.max(0, Math.min(1, (progress.value - particle.delay) / 0.42))
    return {
      opacity: (1 - local) * (progress.value > particle.delay ? 0.8 : 0),
      transform: [{ translateX: particle.x * local }, { translateY: particle.y * local }, { scale: 0.3 + local * 1.1 }],
    }
  })
  return <Animated.View style={[styles.particle, { width: particle.size, height: particle.size, marginLeft: -particle.size / 2, marginTop: -particle.size / 2 }, style]} />
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  burst: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  particle: { position: 'absolute', left: '50%', top: '50%', borderRadius: 50, backgroundColor: '#F2D98F' },
  cardShadow: { borderRadius: 20, shadowColor: '#76684A', shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 9 },
  cardContent: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingTop: 32, paddingBottom: 20 },
  badgeSpotlight: { position: 'absolute', top: '15%', borderRadius: 999, backgroundColor: '#F4E2AC55' },
  badge: { alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  fallbackGlyph: { color: '#B39755', fontSize: 72 },
  copy: { alignItems: 'center', width: '100%', gap: 6 },
  heading: { color: '#252721', fontSize: 20, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  name: { color: '#272820', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  meta: { color: '#737169', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  status: { color: '#8B7440', fontSize: 12, fontWeight: '600' },
  accept: { width: '100%', minHeight: 48, marginTop: 18, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D8BE70' },
  acceptText: { color: '#2C2B24', fontSize: 15, fontWeight: '700' },
})
