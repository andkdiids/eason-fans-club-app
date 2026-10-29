import { useCallback, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Redirect } from 'expo-router'
import { useReducedMotion } from 'react-native-reanimated'
import { Screen } from '@/src/components/Screen'
import { AngelGiftReveal } from '@/src/components/angel-gift/AngelGiftReveal'
import { useAngelGiftMotion } from '@/src/components/angel-gift/useAngelGiftMotion'
import { angelGiftRevealStyle, ANGEL_GIFT_RARITY_ORDER, getBadgeRarityLabel } from '@/src/lib/angel-gift-material'
import { transitionAngelGiftReveal, type AngelGiftRevealEvent, type AngelGiftRevealPhase } from '@/src/lib/angel-gift-reveal'
import { useAppTheme } from '@/src/theme'
import type { AngelGiftDraw } from '@/src/types/angel-gift'

export default function AngelGiftRevealPreviewRoute() {
  if (!__DEV__) return <Redirect href="/angel-gift" />
  return <AngelGiftRevealPreview />
}

function AngelGiftRevealPreview() {
  const theme = useAppTheme()
  const reduced = useReducedMotion()
  const [rarity, setRarity] = useState<string>(ANGEL_GIFT_RARITY_ORDER[0])
  const [phase, setPhase] = useState<AngelGiftRevealPhase>('IDLE')
  const phaseRef = useRef<AngelGiftRevealPhase>('IDLE')
  const drawing = phase !== 'IDLE' && phase !== 'RESULT_IDLE' && phase !== 'ERROR'
  const motion = useAngelGiftMotion(drawing, Boolean(reduced), false)
  const draw = useMemo<AngelGiftDraw>(() => {
    const style = angelGiftRevealStyle(rarity)
    return {
      id: 'dev-reveal-preview-' + rarity,
      campaignId: 'dev-preview',
      campaignTitle: '开发预览',
      drawCost: 0,
      prizeType: 'BADGE',
      prizeName: '开发预览 · ' + style.label,
      badge: { id: 'dev-preview-' + rarity, name: '开发预览 · ' + style.label, imageUrl: null, rarity },
      rewardAmount: null,
      resultType: 'BADGE',
      isNewBadge: true,
      isDuplicate: false,
      duplicateQuantity: 0,
      balanceBefore: 0,
      balanceAfter: 0,
      drawAt: '2026-10-27T00:00:00.000Z',
    }
  }, [rarity])

  const dispatch = useCallback((event: AngelGiftRevealEvent) => {
    const next = transitionAngelGiftReveal(phaseRef.current, event)
    phaseRef.current = next
    setPhase(next)
  }, [])
  const reset = useCallback(() => dispatch('RESET'), [dispatch])
  const start = useCallback(() => dispatch('START'), [dispatch])
  const drawAgain = useCallback(() => {
    dispatch('RESET')
    requestAnimationFrame(() => dispatch('START'))
  }, [dispatch])

  return <Screen>
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Text style={[styles.heading, { color: theme.colors.text }]}>开发预览 · 抽卡揭晓</Text>
      <Text style={[styles.note, { color: theme.colors.textMuted }]}>只预览当前徽章等级的光效，不发送抽取请求、不产生奖品或挂号费。</Text>
      <ScrollView contentContainerStyle={styles.options}>
        {ANGEL_GIFT_RARITY_ORDER.map((item) => {
          const style = angelGiftRevealStyle(item)
          const selected = rarity === item
          return <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setRarity(item)} style={[styles.option, { borderColor: selected ? style.primary : theme.colors.border, backgroundColor: theme.colors.surface }]}>
            <View style={[styles.dot, { backgroundColor: style.primary }]} />
            <Text style={[styles.optionText, { color: theme.colors.text }]}>{getBadgeRarityLabel(item)}</Text>
          </Pressable>
        })}
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={start} style={[styles.startButton, { backgroundColor: theme.colors.accent }]}>
        <Text style={styles.startText}>播放 {getBadgeRarityLabel(rarity)} 揭晓</Text>
      </Pressable>
      <AngelGiftReveal
        phase={phase}
        draw={draw}
        error={null}
        clock={motion.clock}
        quality={motion.quality}
        reduced={Boolean(reduced)}
        canDrawAgain
        onEvent={dispatch}
        onMinimumChargeElapsed={() => dispatch('READY')}
        onBadgeReady={() => undefined}
        onSkip={() => dispatch('SKIP')}
        onDismiss={reset}
        onDrawAgain={drawAgain}
        onViewCollection={reset}
      />
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 18 },
  heading: { fontSize: 20, fontWeight: '700' },
  note: { fontSize: 13, lineHeight: 19, marginTop: 8, marginBottom: 16 },
  options: { gap: 10, paddingBottom: 18 },
  option: { minHeight: 48, borderWidth: 1, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  optionText: { fontSize: 14, fontWeight: '600' },
  startButton: { minHeight: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  startText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
})
