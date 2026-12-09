import { useCallback, useEffect, useRef } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAppTheme } from '@/src/theme'

/**
 * One shared 1500ms clock drives every beat, mirroring the Web V4.2 timeline:
 * paper 0–120, fold 100–380, insert 300–700, flap 620–900, stamp 850–1120,
 * fly 1080–1500. Only transform/opacity animate, so nothing is unmounted
 * mid-flight and the fold never pauses before the paper enters the envelope.
 */
export const SHUN_LETTER_ANIMATION_MS = 1500

const CLOCK = SHUN_LETTER_ANIMATION_MS
const beat = (ms: number) => {
  'worklet'
  return ms / CLOCK
}

const STAGE_WIDTH = 252
const STAGE_HEIGHT = 168
const SHEET_HEIGHT = 132
const FLAP_HEIGHT = Math.round(STAGE_HEIGHT * 0.52)
const SEAL_SIZE = 30

const FILL = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 }

const PAPER = '#F7F1E3'
const PAPER_SHADE = '#EFE6D2'
const INK = '#1B1A17'
const WAX = '#8C3B32'

type Props = {
  visible: boolean
  /** Letter body preview shown on the paper while it folds. */
  message: string
  /** Short caption above the stage, e.g. 匿名留言 / 反击留言. */
  caption: string
  onDone: () => void
}

export function ShunLetterSendAnimation({ visible, message, caption, onDone }: Props) {
  const theme = useAppTheme()
  const insets = useSafeAreaInsets()
  const reducedMotion = useReducedMotion()
  const progress = useSharedValue(0)
  const finished = useRef(false)
  const callback = useRef(onDone)
  useEffect(() => { callback.current = onDone }, [onDone])

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    callback.current()
  }, [])

  useEffect(() => {
    if (!visible) return
    finished.current = false
    progress.value = 0
    progress.value = withTiming(1, {
      duration: reducedMotion ? 0 : CLOCK,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.System,
    })
    // A JS deadline keeps completion independent of the animation driver, so a
    // dropped frame can never strand the user on a finished envelope.
    const timer = setTimeout(finish, reducedMotion ? 0 : CLOCK)
    return () => clearTimeout(timer)
  }, [finish, progress, reducedMotion, visible])

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, beat(150)], [0, 1], 'clamp'),
  }))

  // The paper appears, folds in half, then travels down into the pocket.
  const sheetStyle = useAnimatedStyle(() => {
    const value = progress.value
    const appear = interpolate(value, [0, beat(120)], [0, 1], 'clamp')
    const swallowed = interpolate(value, [beat(560), beat(720)], [1, 0], 'clamp')
    return {
      opacity: appear * swallowed,
      transform: [
        { translateY: interpolate(value, [0, beat(300), beat(700)], [-30, 0, STAGE_HEIGHT * 0.56], 'clamp') },
        { scale: interpolate(value, [beat(300), beat(700)], [1, 0.46], 'clamp') },
      ],
    }
  })

  const foldStyle = useAnimatedStyle(() => {
    const angle = interpolate(progress.value, [beat(100), beat(380)], [0, -178], 'clamp')
    const half = SHEET_HEIGHT / 4
    return {
      transform: [
        { translateY: -half },
        { perspective: 760 },
        { rotateX: `${angle}deg` },
        { translateY: half },
      ],
    }
  })

  const pocketStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [beat(300), beat(470)], [0, 1], 'clamp'),
  }))

  const flapStyle = useAnimatedStyle(() => {
    const angle = interpolate(progress.value, [beat(620), beat(900)], [-178, 0], 'clamp')
    const half = FLAP_HEIGHT / 2
    return {
      opacity: interpolate(progress.value, [beat(600), beat(660)], [0, 1], 'clamp'),
      transform: [
        { translateY: -half },
        { perspective: 760 },
        { rotateX: `${angle}deg` },
        { translateY: half },
      ],
    }
  })

  const sealStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [beat(1000), beat(1060)], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(progress.value, [beat(1000), beat(1080), beat(1120)], [0.5, 1.08, 1], 'clamp') }],
  }))

  const stampStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [beat(850), beat(900), beat(1080), beat(1120)], [0, 1, 1, 0], 'clamp'),
    transform: [
      { translateY: interpolate(progress.value, [beat(850), beat(980), beat(1120)], [-54, 0, -46], 'clamp') },
      { scale: interpolate(progress.value, [beat(960), beat(1000), beat(1060)], [1.08, 1, 1], 'clamp') },
    ],
  }))

  const flyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [beat(1380), beat(1500)], [1, 0], 'clamp'),
    transform: [
      { translateX: interpolate(progress.value, [beat(1080), beat(1500)], [0, 78], 'clamp') },
      { translateY: interpolate(progress.value, [beat(1080), beat(1500)], [0, -66], 'clamp') },
      { rotateZ: `${interpolate(progress.value, [beat(1080), beat(1500)], [0, 7], 'clamp')}deg` },
      { scale: interpolate(progress.value, [beat(1080), beat(1500)], [1, 0.9], 'clamp') },
    ],
  }))

  if (!visible) return null

  return (
    <View style={styles.overlay} testID="shun-letter-animation">
      <Animated.View style={[styles.scrim, scrimStyle]} />
      <Text style={[styles.caption, { color: '#F7F1E3' }]}>{caption}</Text>
      <View style={styles.stage}>
        <Animated.View style={[styles.stageInner, flyStyle]}>
          <View style={styles.envelopeBack} />
          <Animated.View style={[styles.sheet, sheetStyle]} pointerEvents="none">
            <View style={[styles.sheetUpper, { height: SHEET_HEIGHT / 2 }]}>
              <Text numberOfLines={4} style={styles.ink}>{message}</Text>
            </View>
            <Animated.View style={[styles.sheetLower, { height: SHEET_HEIGHT / 2 }, foldStyle]} />
          </Animated.View>
          <Animated.View style={[styles.pocket, pocketStyle]} pointerEvents="none" />
          <Animated.View style={[styles.flap, flapStyle]} pointerEvents="none">
            <View style={styles.flapShape} />
          </Animated.View>
          <Animated.View style={[styles.seal, sealStyle]} pointerEvents="none" />
          <Animated.View style={[styles.stamp, stampStyle]} pointerEvents="none">
            <View style={styles.stampHead} />
            <View style={styles.stampHandle} />
          </Animated.View>
        </Animated.View>
      </View>
      <Text style={styles.hint}>正在寄出…</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="跳过动画"
        onPress={finish}
        style={({ pressed }) => [styles.skip, { top: insets.top + 8, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.72 : 1 }]}
      >
        <Text style={[styles.skipText, { color: theme.colors.text }]}>跳过动画</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: { ...FILL, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 16 },
  scrim: { ...FILL, backgroundColor: 'rgba(15, 14, 12, 0.62)' },
  caption: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6 },
  stage: { width: STAGE_WIDTH, height: STAGE_HEIGHT },
  stageInner: { flex: 1 },
  envelopeBack: {
    ...FILL,
    backgroundColor: PAPER,
    borderWidth: 1.5,
    borderColor: INK,
    borderRadius: 2,
  },
  sheet: { position: 'absolute', left: 14, right: 14, bottom: STAGE_HEIGHT * 0.92, height: SHEET_HEIGHT },
  sheetUpper: {
    backgroundColor: PAPER,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: INK,
    paddingHorizontal: 10,
    paddingTop: 8,
    overflow: 'hidden',
  },
  sheetLower: {
    backgroundColor: PAPER,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: INK,
    backfaceVisibility: 'visible',
  },
  ink: { color: INK, fontSize: 11, lineHeight: 16 },
  pocket: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: PAPER_SHADE,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: INK,
    borderTopLeftRadius: STAGE_WIDTH / 2,
    borderTopRightRadius: STAGE_WIDTH / 2,
    borderTopWidth: 1.5,
  },
  flap: { position: 'absolute', left: 0, right: 0, top: 0, height: FLAP_HEIGHT },
  flapShape: {
    flex: 1,
    backgroundColor: PAPER,
    borderWidth: 1.5,
    borderColor: INK,
    borderBottomLeftRadius: STAGE_WIDTH / 2,
    borderBottomRightRadius: STAGE_WIDTH / 2,
  },
  seal: {
    position: 'absolute',
    alignSelf: 'center',
    top: FLAP_HEIGHT - SEAL_SIZE + 12,
    width: SEAL_SIZE,
    height: SEAL_SIZE,
    borderRadius: SEAL_SIZE / 2,
    backgroundColor: WAX,
    borderWidth: 1.5,
    borderColor: '#5E2620',
  },
  stamp: { position: 'absolute', alignSelf: 'center', top: FLAP_HEIGHT - 46, alignItems: 'center' },
  stampHead: { width: 40, height: 14, borderRadius: 3, backgroundColor: '#2E2B26' },
  stampHandle: { width: 16, height: 26, borderRadius: 4, backgroundColor: '#4A463F', marginTop: -2 },
  hint: { color: 'rgba(247, 241, 227, 0.72)', fontSize: 12 },
  skip: {
    position: 'absolute',
    top: 12,
    right: 12,
    minWidth: 96,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
  },
  skipText: { fontSize: 14, fontWeight: '700' },
})
