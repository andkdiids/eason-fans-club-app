/* eslint-disable react-hooks/immutability -- Reanimated shared values are updated by the UI-thread timeline. */
import { useCallback, useEffect, useState } from 'react'
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { angelGiftRevealStyle, getBadgeRarityLabel } from '@/src/lib/angel-gift-material'
import { useAppTheme } from '@/src/theme'
import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { BadgeArtwork } from './BadgeMaterial'

function EnergyPoint({ index, count, color, progress }: { index: number; count: number; color: string; progress: SharedValue<number> }) {
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2
  const animation = useAnimatedStyle(() => {
    const radius = interpolate(progress.value, [0, 0.36, 0.62, 0.88, 1], [95, 6, 14, count === 10 ? 110 : 85, 120])
    return {
      opacity: interpolate(progress.value, [0, 0.15, 0.35, 0.55, 0.86, 1], [0, 0.7, 1, 0.35, 1, 0]),
      transform: [{ translateX: Math.cos(angle) * radius }, { translateY: Math.sin(angle) * radius }, { scale: interpolate(progress.value, [0, 0.4, 0.7, 1], [0.5, 1.1, 0.8, 0.3]) }],
    }
  })
  return <Animated.View style={[styles.point, { backgroundColor: color }, animation]} />
}

/** A single UI-thread timeline presents the actual server results without replaying single draws. */
export function AngelGiftBatchReveal({ draws, reduced, onClose }: { draws: readonly AngelGiftDraw[]; reduced: boolean; onClose: () => void }) {
  const theme = useAppTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const [shown, setShown] = useState(false)
  const progress = useSharedValue(0)
  const showResults = useCallback(() => setShown(true), [])
  useEffect(() => {
    progress.value = 0
    progress.value = withTiming(1, { duration: reduced ? 320 : draws.length === 10 ? 1900 : 1500 }, (finished) => {
      if (finished) scheduleOnRN(showResults)
    })
    return () => cancelAnimation(progress)
  }, [draws.length, progress, reduced, showResults])
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') { cancelAnimation(progress); setShown(true) }
    })
    return () => subscription.remove()
  }, [progress])
  const glow = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.25, 0.47, 0.7, 1], [0.2, 0.65, 1, 0.45, 0]),
    transform: [{ scale: reduced ? 1 : interpolate(progress.value, [0, 0.35, 0.5, 1], [1, 0.66, draws.length === 10 ? 2.6 : 2.1, 1.1]) }],
  }))
  const flash = useAnimatedStyle(() => ({ opacity: reduced ? 0 : interpolate(progress.value, [0, 0.44, 0.52, 0.65, 0.91, 0.96, 1], [0, 0, 0.6, 0, 0, 0.5, 0]) }))
  const skip = useCallback(() => { cancelAnimation(progress); progress.value = 1; setShown(true) }, [progress])
  const cardWidth = Math.min(180, Math.max(112, (width - 72) / 2))
  return <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={shown ? onClose : skip}>
    <View style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: Math.max(insets.top, 14), paddingBottom: Math.max(insets.bottom, 14) }]}>
      {!shown ? <>
        <View style={styles.scene} pointerEvents="none">
          <Animated.View style={[styles.core, glow]} />
          {!reduced ? draws.map((draw, index) => <EnergyPoint key={draw.id} index={index} count={draws.length} color={angelGiftRevealStyle(draw.badge?.rarity).primary} progress={progress} />) : null}
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF' }, flash]} />
        <Pressable accessibilityRole="button" accessibilityLabel="跳过揭晓" onPress={skip} style={styles.skip}><Text style={[styles.skipGlyph, { color: theme.colors.textMuted }]}>›</Text></Pressable>
      </> : <>
        <View style={styles.header}><Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>{draws.length} 连抽结果</Text><Pressable accessibilityRole="button" accessibilityLabel="关闭结果" onPress={onClose} style={styles.close}><Text style={{ color: theme.colors.accent }}>关闭</Text></Pressable></View>
        <Text style={[styles.campaign, { color: theme.colors.textMuted }]}>{draws[0]?.campaignTitle}</Text>
        <ScrollView contentContainerStyle={styles.grid}>
          {draws.map((draw) => <View key={draw.id} style={[styles.card, { width: cardWidth, borderColor: angelGiftRevealStyle(draw.badge?.rarity).primary, backgroundColor: theme.colors.surface }]}>
            {draw.badge ? <BadgeArtwork id={draw.badge.id} imageUrl={draw.badge.imageUrl} rarity={draw.badge.rarity || ''} size={Math.min(100, cardWidth - 20)} mode="gallery" reduced active={false} /> : <Text style={[styles.reward, { color: theme.colors.accent }]}>✦</Text>}
            <Text numberOfLines={2} style={[styles.name, { color: theme.colors.text }]}>{draw.badge?.name || draw.prizeName}</Text>
            {draw.badge?.rarity ? <Text style={[styles.meta, { color: angelGiftRevealStyle(draw.badge.rarity).primary }]}>{getBadgeRarityLabel(draw.badge.rarity)}</Text> : null}
            {draw.isNewBadge ? <Text style={[styles.meta, { color: theme.colors.success }]}>NEW</Text> : draw.isDuplicate ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>重复 · 余药 +{draw.duplicateQuantity}</Text> : null}
            {draw.rewardAmount !== null ? <Text style={[styles.meta, { color: theme.colors.success }]}>挂号费 +{draw.rewardAmount}</Text> : null}
          </View>)}
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.accept}><Text style={styles.acceptText}>收下</Text></Pressable>
      </>}
    </View>
  </Modal>
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 20 },
  scene: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  core: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#F5E7BF', borderWidth: 2, borderColor: '#E4CE98' },
  point: { position: 'absolute', width: 12, height: 12, borderRadius: 6 },
  skip: { position: 'absolute', right: 20, top: 40, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  skipGlyph: { fontSize: 30 },
  header: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 19, fontWeight: '700' },
  close: { position: 'absolute', right: 0, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  campaign: { textAlign: 'center', fontSize: 12, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingBottom: 16 },
  card: { minHeight: 170, padding: 8, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  reward: { fontSize: 56, height: 100, textAlignVertical: 'center' },
  name: { fontSize: 13, lineHeight: 18, textAlign: 'center', fontWeight: '700' },
  meta: { fontSize: 11, lineHeight: 16, textAlign: 'center' },
  accept: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#D7BF78' },
  acceptText: { color: '#23272C', fontSize: 14, fontWeight: '700' },
})
