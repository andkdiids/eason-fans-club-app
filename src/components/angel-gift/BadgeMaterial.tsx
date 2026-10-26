import { memo, useEffect, useMemo } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { Canvas, Circle, ColorMatrix, Image as SkiaImage, LinearGradient, Mask, Points, RadialGradient, Rect, RoundedRect, useImage, vec } from '@shopify/react-native-skia'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { DeviceMotion } from 'expo-sensors'
import { badgeFoilStyle, filterBadgeMotion, INITIAL_BADGE_MOTION } from '@/src/lib/angel-gift-material'
import type { AngelGiftVisibleBadge } from '@/src/types/angel-gift'
import { useAppTheme } from '@/src/theme'

type ArtworkProps = {
  id: string; imageUrl: string | null; rarity: string; size: number; owned?: boolean
  mode: 'gallery' | 'viewer' | 'reveal'; reduced: boolean; active?: boolean
  clock?: SharedValue<number>; rotateX?: SharedValue<number>; rotateY?: SharedValue<number>
}

function Specular({ image, size, id, rarity, mode, clock, rotateX, rotateY }: Omit<ArtworkProps, 'imageUrl' | 'reduced'> & { image: NonNullable<ReturnType<typeof useImage>> }) {
  const travel = useSharedValue(-1.5)
  const material = badgeFoilStyle(id, rarity, true)
  useEffect(() => {
    if (mode === 'reveal') travel.value = withTiming(1.5, { duration: 1100, easing: Easing.inOut(Easing.quad) })
    return () => cancelAnimation(travel)
  }, [mode, travel])
  const start = useDerivedValue(() => {
    let sweep = 0
    if (mode === 'gallery') {
      const period = material.delay + 6.25
      const phase = (((clock?.value ?? 0) - material.delay) % period + period) % period
      sweep = phase < 1.25 ? -1.35 + phase * 2.7 / 1.25 : -2
    } else if (mode === 'reveal') sweep = travel.value
    const x = size * (0.5 + sweep) - (rotateY?.value ?? 0) * size * 0.035
    const y = size * 0.5 + (rotateX?.value ?? 0) * size * 0.03
    return { x: x - size * 0.7, y: y - size * 0.45 }
  })
  const end = useDerivedValue(() => ({ x: start.value.x + size * 1.4, y: start.value.y + size * 0.9 }))
  return <Mask mode="alpha" mask={<SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain" />}>
    <Rect x={0} y={0} width={size} height={size} opacity={material.specularOpacity}>
      <LinearGradient start={start} end={end} positions={[0, 0.28, 0.45, 0.5, 0.55, 0.72, 1]} colors={[material.specular + '00', material.specular + '08', material.specular + '60', material.specular, material.specular + '60', material.specular + '08', material.specular + '00']} />
    </Rect>
  </Mask>
}

export function BadgeArtwork({ imageUrl, owned = true, active = true, reduced, ...props }: ArtworkProps) {
  const image = useImage(imageUrl)
  return <View style={{ width: props.size, height: props.size }}>
    {image ? <Canvas style={StyleSheet.absoluteFill}>
      <SkiaImage image={image} x={0} y={0} width={props.size} height={props.size} fit="contain">
        {!owned ? <ColorMatrix matrix={[0, 0, 0, 0, 0.36, 0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0.42, 0, 0, 0, 0.38, 0]} /> : null}
      </SkiaImage>
      {owned && active && !reduced ? <Specular {...props} image={image} /> : null}
    </Canvas> : <View style={styles.placeholder}><Text style={styles.placeholderGlyph}>✧</Text></View>}
  </View>
}

function FoilReflection({ width, height, clock, seed }: { width: number; height: number; clock: SharedValue<number>; seed: number }) {
  const center = useDerivedValue(() => ({ x: width * (0.48 + Math.sin(clock.value * 0.13 + seed % 7) * 0.3), y: height * 0.38 }))
  return <Circle c={center} r={width * 0.85} opacity={0.065}><RadialGradient c={center} r={width * 0.85} colors={['#D7C7AD', '#98ACBE22', '#98ACBE00']} /></Circle>
}

export const BadgeGalleryCard = memo(function BadgeGalleryCard({ badge, width, active, quality, clock, reduced, onPress }: { badge: AngelGiftVisibleBadge; width: number; active: boolean; quality: number; clock: SharedValue<number>; reduced: boolean; onPress: () => void }) {
  const theme = useAppTheme()
  const material = useMemo(() => badgeFoilStyle(badge.id, badge.rarity, badge.isOwned, theme.isDark), [badge.id, badge.isOwned, badge.rarity, theme.isDark])
  const height = width * 1.27
  const artworkSize = width * 0.78
  const hiddenUnowned = badge.isHidden && !badge.isOwned
  const label = hiddenUnowned ? '未揭晓收藏款' : badge.name
  const grain = useMemo(() => Array.from({ length: 18 }, (_, index) => ({ x: 8 + ((material.grainSeed >>> (index % 20)) + index * 31) % Math.max(1, width - 16), y: 10 + (index * 47 + material.seed % 51) % (height - 20) })), [height, material.grainSeed, material.seed, width])
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !badge.isOwned }} accessibilityLabel={`${badge.isOwned ? '已拥有' : '尚未收集'} ${label}，${badge.rarity}`} disabled={!badge.isOwned} onPress={onPress} style={{ width, height, borderRadius: 10, overflow: 'hidden', alignItems: 'center', paddingTop: 10 }}>
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <RoundedRect x={1} y={1} width={width - 2} height={height - 2} r={10} color={material.paper} />
      <RoundedRect x={2} y={2} width={width - 4} height={height - 4} r={9} opacity={material.intensity}>
        <LinearGradient start={vec(0, material.highlightX * height)} end={vec(width, height * (0.5 + Math.sin(material.angle * Math.PI / 180) * 0.35))} colors={[material.foil[0]!, material.foil[1]!, material.foil[2]!]} />
      </RoundedRect>
      <RoundedRect x={1} y={1} width={width - 2} height={height - 2} r={10} style="stroke" strokeWidth={1.6}>
        <LinearGradient start={vec(0, 0)} end={vec(width, height)} colors={material.metal} />
      </RoundedRect>
      <RoundedRect x={4} y={4} width={width - 8} height={height - 8} r={7} style="stroke" strokeWidth={0.5} color={material.metal[0]} opacity={0.45} />
      <Points points={grain} mode="points" strokeWidth={0.7} color={theme.colors.text} opacity={0.055} />
      {active && badge.isOwned && !reduced && quality < 2 ? <FoilReflection width={width} height={height} clock={clock} seed={material.seed} /> : null}
    </Canvas>
    <BadgeArtwork id={badge.id} imageUrl={hiddenUnowned ? null : badge.imageUrl} rarity={badge.rarity} size={artworkSize} owned={badge.isOwned} mode="gallery" clock={clock} active={active && quality < 2} reduced={reduced} />
    <Text style={[styles.cardName, { color: badge.isOwned ? theme.colors.text : theme.colors.textMuted }]} numberOfLines={1}>{label}</Text>
    <Text style={[styles.cardRarity, { color: theme.colors.textMuted }]}>{badge.rarity}</Text>
  </Pressable>
})

function MotionBadge({ badge, size, enabled, reduced }: { badge: AngelGiftVisibleBadge; size: number; enabled: boolean; reduced: boolean }) {
  const rotateX = useSharedValue(0)
  const rotateY = useSharedValue(0)
  useEffect(() => {
    let mounted = true
    let subscription: ReturnType<typeof DeviceMotion.addListener> | undefined
    let state = { ...INITIAL_BADGE_MOTION }
    let lastTimestamp = 0
    rotateX.value = 0
    rotateY.value = 0
    if (enabled && !reduced) void (async () => {
      if (!(await DeviceMotion.isAvailableAsync()) || !mounted) return
      let permission = await DeviceMotion.getPermissionsAsync()
      if (permission.status !== 'granted' && permission.canAskAgain && mounted) permission = await DeviceMotion.requestPermissionsAsync()
      if (permission.status !== 'granted' || !mounted) return
      // Sensor sampling is separate from frame presentation. Springs render on
      // the UI thread at display cadence; no React state is set per sample.
      DeviceMotion.setUpdateInterval(16)
      subscription = DeviceMotion.addListener(({ rotation, orientation }) => {
        if (!mounted) return
        const now = Date.now()
        const next = filterBadgeMotion(state, rotation.beta * 180 / Math.PI, rotation.gamma * 180 / Math.PI, orientation, lastTimestamp ? now - lastTimestamp : 16)
        state = next.state
        lastTimestamp = now
        rotateX.value = withSpring(next.x, { damping: 25, stiffness: 165, mass: 0.65 })
        rotateY.value = withSpring(next.y, { damping: 25, stiffness: 165, mass: 0.65 })
      })
    })().catch(() => { /* Keep a static artwork when motion is unavailable or denied. */ })
    return () => { mounted = false; subscription?.remove(); cancelAnimation(rotateX); cancelAnimation(rotateY) }
  }, [enabled, reduced, rotateX, rotateY])
  const tilt = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateX: `${rotateX.value}deg` }, { rotateY: `${rotateY.value}deg` }] }))
  return <Animated.View style={tilt}><BadgeArtwork id={badge.id} imageUrl={badge.imageUrl} rarity={badge.rarity} size={size} mode="viewer" rotateX={rotateX} rotateY={rotateY} active={enabled} reduced={reduced} /></Animated.View>
}

export function OwnedBadgeViewer({ badge, reduced, enabled, onClose }: { badge: AngelGiftVisibleBadge; reduced: boolean; enabled: boolean; onClose: () => void }) {
  const theme = useAppTheme()
  return <Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose}>
    <Pressable accessibilityLabel="关闭勋章详情" onPress={onClose} style={styles.backdrop}>
      <Pressable onPress={() => undefined} style={[styles.viewer, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <View style={styles.viewerArtwork}><MotionBadge badge={badge} size={260} enabled={enabled} reduced={reduced} /></View>
        <Text style={[styles.viewerTitle, { color: theme.colors.text }]}>{badge.name}</Text>
        <Text style={[styles.viewerMeta, { color: theme.colors.textMuted }]}>{badge.rarity} · 已拥有</Text>
        {badge.obtainedAt ? <Text style={[styles.viewerMeta, { color: theme.colors.textMuted }]}>获得时间：{new Date(badge.obtainedAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}</Text> : null}
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}><Text style={{ color: theme.colors.accent, fontWeight: '700' }}>关闭</Text></Pressable>
      </Pressable>
    </Pressable>
  </Modal>
}

const styles = StyleSheet.create({
  placeholder: { flex: 1, justifyContent: 'center', alignItems: 'center' }, placeholderGlyph: { color: '#879190', fontSize: 30 },
  cardName: { fontSize: 13, fontWeight: '600', marginTop: 5, paddingHorizontal: 9, textAlign: 'center' },
  cardRarity: { fontSize: 10, letterSpacing: 0.7, marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(198, 211, 227, 0.34)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  viewer: { width: '100%', maxWidth: 400, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 20, alignItems: 'center', gap: 9 },
  viewerArtwork: { height: 285, justifyContent: 'center', alignItems: 'center' },
  viewerTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' }, viewerMeta: { fontSize: 13, textAlign: 'center' },
  close: { minHeight: 48, minWidth: 88, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
})
