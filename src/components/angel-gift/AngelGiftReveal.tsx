import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { angelGiftRevealHeading } from '@/src/lib/angel-gift-reveal'
import { CollectorCardSurface } from './CollectorCardSurface'

type Props = Readonly<{
  draw: AngelGiftDraw
  width: number
  height: number
  panelProgress: SharedValue<number>
  clock: SharedValue<number>
  reduced: boolean
  canInteract: boolean
  onDismiss: () => void
}>

export function AngelGiftReveal({ draw, width, height, panelProgress, clock, reduced, canInteract, onDismiss }: Props) {
  const panelStyle = useAnimatedStyle(() => ({
    height: Math.max(0, height * panelProgress.value),
    opacity: interpolate(panelProgress.value, [0, 0.15, 0.5, 1], [0, 0.22, 0.8, 1], Extrapolation.CLAMP),
  }))

  return <Animated.View pointerEvents={canInteract ? 'auto' : 'none'} style={[styles.panelClip, { width, height }, panelStyle]}>
    <CollectorCardSurface id={draw.badge?.id || draw.id} rarity={draw.badge?.rarity || 'RARE'} owned variant="reveal" width={width} height={height} active={!reduced} reduced={reduced} clock={clock}>
      <View style={styles.cardContent}>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={styles.heading}>{angelGiftRevealHeading(draw.isNewBadge, draw.isDuplicate)}</Text>
          <Text style={styles.name} numberOfLines={2}>{draw.badge?.name || draw.prizeName}</Text>
          {draw.badge?.rarity ? <Text style={styles.meta}>{draw.badge.rarity}</Text> : null}
          {draw.isDuplicate ? <Text style={styles.status}>已收入余药架</Text> : draw.isNewBadge ? <Text style={styles.status}>新收藏</Text> : null}
          {draw.rewardAmount ? <Text style={styles.meta}>服务器记账 +{draw.rewardAmount} 挂号费</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="收下本次结果" onPress={onDismiss} style={styles.accept}>
          <Text style={styles.acceptText}>收下</Text>
        </Pressable>
      </View>
    </CollectorCardSurface>
  </Animated.View>
}

const styles = StyleSheet.create({
  panelClip: { position: 'absolute', top: 8, left: 8, overflow: 'hidden', borderRadius: 20 },
  cardContent: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 18, paddingTop: 208, paddingBottom: 24 },
  copy: { alignItems: 'center', width: '100%', gap: 6, marginBottom: 12 },
  heading: { color: '#252721', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  name: { color: '#272820', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  meta: { color: '#737169', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  status: { color: '#8B7440', fontSize: 12, fontWeight: '600' },
  accept: { width: '100%', minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D8BE70' },
  acceptText: { color: '#2C2B24', fontSize: 15, fontWeight: '700' },
})
