import { createDeckGate } from '@/src/lib/angel-transport'
import { voiceAudioCoordinator } from '@/src/lib/voice-audio-coordinator'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Reanimated, {
  cancelAnimation,
  Easing as Ease,
  measure,
  useAnimatedRef,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { rackPose, rackTarget, createSpectrum, waveCount } from '@/src/lib/angel-rack'
import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  createContext,
  useContext,
  useLayoutEffect,
  useImperativeHandle,
  type ReactNode,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  BackHandler,
  Animated,
  Easing,
  AppState,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { useFocusEffect } from 'expo-router'
import Svg, {
  Circle,
  RadialGradient,
  Path,
  Defs,
  LinearGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg'
import { BadgeFoilOverlay } from './BadgeMaterial'
import { createDiscGesture, discInDeck } from '@/src/lib/angel-cd'
import { ApiError, apiClient } from '@/src/api/client'
import { env } from '@/src/config/env'
import { motionAsset, parseClip, type Disc, type Shelf } from '@/src/lib/angel-cd'

const brass = '#f5d9b9'
const shadow = {
  shadowColor: '#0b0507',
  shadowOpacity: 0.65,
  shadowOffset: { width: 0, height: 5 },
  shadowRadius: 7,
  elevation: 6,
}
const styles = StyleSheet.create({
  room: {
    backgroundColor: '#241819',
    borderRadius: 9,
    overflow: 'hidden',
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#916745',
  },
  label: { color: brass, fontSize: 12, textAlign: 'center', letterSpacing: 1 },
  title: { color: '#fff1dc', fontSize: 18, textAlign: 'center', fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 7 },
  key: {
    minHeight: 45,
    minWidth: 48,
    borderRadius: 7,
    backgroundColor: '#443333',
    borderColor: '#c5956977',
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  deck: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 330,
    backgroundColor: '#3c2925',
    padding: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderBottomWidth: 5,
    borderColor: '#a48367',
    borderBottomColor: '#3a2320',
    gap: 6,
    ...shadow,
  },
  tray: {
    borderWidth: 2,
    borderColor: '#a79687',
    backgroundColor: '#211f22',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  cover: {
    ...StyleSheet.absoluteFill,
    borderWidth: 2,
    borderColor: '#ffeed6af',
    borderRadius: 4,
    backgroundColor: '#3a2c260f',
    overflow: 'hidden',
  },
  hole: {
    position: 'absolute',
    width: '13%',
    height: '13%',
    backgroundColor: '#181416',
    borderWidth: 1,
    borderColor: '#fff7',
    borderRadius: 200,
  },
  ring: {
    position: 'absolute',
    width: '29%',
    height: '29%',
    backgroundColor: '#aaa39b88',
    borderColor: '#fff9',
    borderWidth: 2,
    borderRadius: 200,
  },
})
function Key({ text, press, disabled = false }: { text: string; press: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [styles.key, { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}
    >
      <Text style={styles.label}>{text}</Text>
    </Pressable>
  )
}
const Art = memo(function Art({ uri, label }: { uri?: string; label: string }) {
  const [failed, setFailed] = useState<string>()
  const src = uri?.startsWith('/') && !uri.startsWith('//') ? env.apiBaseUrl + uri : uri
  return src &&
    (/^https:\/\//.test(src) || (__DEV__ && /^http:\/\/(127\.0\.0\.1|localhost):8081\//.test(src))) &&
    failed !== src ? (
    <Image
      source={{ uri: src }}
      resizeMode="contain"
      accessibilityLabel={label}
      style={StyleSheet.absoluteFill}
      onError={() => setFailed(src)}
    />
  ) : (
    <Text style={styles.label} numberOfLines={2}>
      {label}
    </Text>
  )
})
const Glaze = memo(function Glaze({ foil = false }: { foil?: boolean }) {
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <LinearGradient id="shine" x1="0" y1="0" x2="1" y2="1">
          {(foil
            ? ['#a1dcff', '#c9fff0', '#ffc1ee', '#fffbc9', '#90c7ff', '#f1baff']
            : ['#fff', '#fff', '#fff', '#fff', '#fff', '#fff']
          ).map((c, i) => (
            <Stop
              key={i}
              offset={i / 5}
              stopColor={c}
              stopOpacity={(foil ? [0.26, 0.03, 0.26, 0.04, 0.18, 0.3] : [0.27, 0.01, 0.1, 0.02, 0.04, 0.14])[i]}
            />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#shine)" />
      {!foil && (
        <>
          <Rect x="1%" y="1%" width="98%" height="98%" rx={3} stroke="#fff6df88" fill="none" strokeWidth={0.65} />
          <Rect x="1%" y="1%" width="98%" height="1.5%" fill="#faf0d440" />
          <Rect x="97%" y="2%" width="2%" height="96%" fill="#faf0d430" />
        </>
      )}
    </Svg>
  )
})
const Medal = memo(function Medal({ disc, active, size }: { disc: Disc; active: boolean; size: number }) {
  const [motion, setMotion] = useState<{ id: string; uri: string }>()
  const id = active && disc.motion ? disc.badgeId : undefined
  useEffect(() => {
    if (!id || !/^[a-zA-Z0-9_-]{1,191}$/.test(id)) return
    let present = true
    void apiClient
      .get<unknown>('/api/badges/' + id + '/motion', { authenticated: true, timeoutMs: 12000 })
      .then((result) => {
        const uri = motionAsset(result)
        if (present && uri) setMotion({ id, uri })
      })
      .catch(() => {
        if (present) setMotion(undefined)
      })
    return () => {
      present = false
    }
  }, [id])
  const artwork =
    id && motion?.id === id ? (
      <Image
        accessibilityLabel={disc.title}
        resizeMode="contain"
        style={StyleSheet.absoluteFill}
        source={{ uri: motion.uri }}
        onError={() => setMotion(undefined)}
      />
    ) : (
      <Art uri={disc.image} label={disc.title} />
    )
  return (
    <View style={StyleSheet.absoluteFill}>
      {artwork}
      {active && disc.owned !== false && disc.image ? (
        <BadgeFoilOverlay
          id={disc.badgeId || disc.id}
          imageUrl={
            disc.image.startsWith('/') && !disc.image.startsWith('//') ? env.apiBaseUrl + disc.image : disc.image
          }
          rarity={disc.hidden ? 'LIMITED' : 'COMMON'}
          size={size}
        />
      ) : null}
    </View>
  )
})
const Plate = memo(function Plate({ disc, size }: { disc: Disc; size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: size / 2,
        overflow: 'hidden',
        borderColor: '#f3e7d7',
        borderWidth: 2,
        backgroundColor: '#837c83',
        borderBottomWidth: 4,
      }}
    >
      <Art uri={disc.image} label={disc.title} />
      <Glaze foil />
      <View style={styles.ring} />
      <View style={styles.hole} />
    </View>
  )
})
const SpinePrint = memo(function SpinePrint({ disc }: { disc: Disc }) {
  const title = Array.from(disc.spine || disc.album || disc.title)
    .slice(0, 24)
    .join('')
  return (
    <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 16 144" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="spineMetal">
          <Stop offset="0" stopColor="#10090d" />
          <Stop offset="0.48" stopColor="#48332d" />
          <Stop offset="1" stopColor="#0b090c" />
        </LinearGradient>
      </Defs>
      <Rect width="16" height="144" fill="url(#spineMetal)" />
      <Path d="M1 0V144 M15 0V144" stroke="#e1c4a06b" strokeWidth="0.8" />
      {['E', 'C', 'F', 'C'].map((letter, i) => (
        <SvgText key={i} x="8" y={12 + i * 9} fill="#fae2bb" textAnchor="middle" fontSize="7" fontWeight="700">
          {letter}
        </SvgText>
      ))}
      <Path d="M3 45H13 M3 133H13" stroke="#ecd4b27a" strokeWidth="0.7" />
      <SvgText x="8" y="51" fill="#e8d2b4" fontSize="7" transform="rotate(90 8 51)">
        {title}
      </SvgText>
    </Svg>
  )
})
const Lid = memo(function Lid({ disc, empty = false }: { disc: Disc; empty?: boolean }) {
  return (
    <View style={styles.cover}>
      <View style={[styles.layer, { left: '10%', right: 2 }]}>
        {empty ? (
          <View style={{ width: '83%', aspectRatio: 1 }}>
            <Well />
          </View>
        ) : disc.background ? (
          <Art uri={disc.background} label={disc.title} />
        ) : (
          <View
            style={{
              height: '88%',
              aspectRatio: 1,
              overflow: 'hidden',
              borderRadius: 999,
              backgroundColor: '#32242c',
              borderWidth: 1,
              borderColor: '#dac3a65c',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Art uri={disc.image} label={disc.title} />

            <Glaze foil />
            <View style={styles.ring} />
            <View style={styles.hole} />
          </View>
        )}
      </View>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: '12%',
          right: '4%',
          top: '5%',
          bottom: '5%',
          borderWidth: 1,
          borderColor: '#eee3b837',
        }}
      />
      <Glaze />
      <View style={{ position: 'absolute', left: 0, width: '10%', top: 0, bottom: 0 }}>
        <SpinePrint disc={disc} />
      </View>
      <View
        style={{
          position: 'absolute',
          bottom: 2,
          left: '11%',
          right: 2,
          backgroundColor: '#160d118c',
          padding: 2,
        }}
      >
        <Text style={styles.label} numberOfLines={1}>
          {disc.album || disc.title}
        </Text>
      </View>
    </View>
  )
})
function RackCase({
  register,
  item,
  slot,
  width,
  progress,
  active,
  hidden,
  empty,
  open,
}: {
  item: Disc
  slot: number
  width: number
  progress: Pick<SharedValue<number>, 'value'>
  active: boolean
  hidden: boolean
  empty: boolean
  register?: (node: View | null) => void
  open: (node: Pick<View, 'measureInWindow'>) => void
}) {
  const pose = useAnimatedStyle(() => {
    const t = rackPose(slot - progress.value, width)
    return {
      zIndex: t.layer,
      opacity: t.opacity,
      transform: [
        { perspective: t.perspective },
        { translateX: t.x },
        { translateY: t.y },
        { scale: t.scale },
        { rotateX: t.pitch + 'deg' },
        { rotateY: t.yaw + 'deg' },
        { rotateZ: t.roll + 'deg' },
      ],
    }
  })
  const contact = useAnimatedStyle(() => {
    const t = rackPose(slot - progress.value, width)
    return { transform: [{ translateX: t.shadowShift }, { scaleX: t.shadowWidth }] }
  })
  return (
    <Reanimated.View
      pointerEvents={active ? 'auto' : 'none'}
      style={[{ position: 'absolute', width, height: width / 1.13, display: hidden ? 'none' : 'flex' }, pose]}
    >
      <Reanimated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            height: 7,
            bottom: -5,
            left: 2,
            right: 2,
            backgroundColor: '#12070977',
            borderRadius: 6,
          },
          contact,
        ]}
      />
      <Pressable
        ref={register}
        collapsable={false}
        disabled={empty || !active}
        accessibilityRole="button"
        accessibilityLabel={'打开 ' + item.title}
        onPress={(e) => open(e.currentTarget)}
        style={{ flex: 1, backgroundColor: '#47393980', borderRadius: 6, ...shadow }}
      >
        <View
          style={{
            position: 'absolute',
            top: 3,
            bottom: -3,
            left: -5,
            right: 3,
            borderRadius: 4,
            borderWidth: 2,
            borderColor: '#856959',
            backgroundColor: '#231a1c99',
          }}
        />
        <Lid disc={item} empty={empty} />
      </Pressable>
    </Reanimated.View>
  )
}

type Clip = NonNullable<ReturnType<typeof parseClip>>
type Source = { uri: string; headers: Record<string, string> }
const Well = memo(function Well() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="groove">
          <Stop offset="0" stopColor="#17121c" />
          <Stop offset="0.13" stopColor="#17121c" />
          <Stop offset="0.15" stopColor="#433540" />
          <Stop offset="0.19" stopColor="#241c25" />
          <Stop offset="0.91" stopColor="#241c25" />
          <Stop offset="0.96" stopColor="#07060a" />
          <Stop offset="1" stopColor="#514045" />
        </RadialGradient>
        <LinearGradient id="pin">
          <Stop offset="0" stopColor="#cca393" />
          <Stop offset="0.35" stopColor="#423542" />
          <Stop offset="0.65" stopColor="#a68b86" />
          <Stop offset="1" stopColor="#332b36" />
        </LinearGradient>
      </Defs>
      <Circle cx="50" cy="50" r="49" fill="url(#groove)" stroke="#b38c74" strokeWidth="0.65" />
      <Circle cx="50" cy="50" r="39" stroke="#ba9c8e61" strokeDasharray="1 2" fill="none" />
      <Circle cx="50" cy="50" r="6.5" fill="url(#pin)" stroke="#e1b899" />
      <Circle cx="50" cy="50" r="3" fill="#18141b" />
    </Svg>
  )
})
const Wood = memo(function Wood() {
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox="0 0 330 200"
      preserveAspectRatio="none"
    >
      <Defs>
        <LinearGradient id="walnut" x1="0" y1="0" x2="1" y2="0.15">
          {['#634533', '#91674b', '#3c2925', '#3c2925', '#906448', '#55382d'].map((c, i) => (
            <Stop key={i} offset={[0, 0.09, 0.15, 0.85, 0.9, 1][i]} stopColor={c} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="330" height="200" rx="8" fill="url(#walnut)" />
      {Array.from({ length: 50 }, (_, i) => (
        <Path
          key={i}
          d={'M0 ' + i * 4 + ' q80 ' + ((i % 5) - 2) + ' 165 -3 t165 -3 m-330 8 q90 -4 165 -3 t165 -3'}
          stroke={i % 2 ? '#28161338' : '#ffcb8a20'}
          fill="none"
        />
      ))}
    </Svg>
  )
})
const ShelfDepth = memo(function ShelfDepth() {
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox="0 0 330 255"
      preserveAspectRatio="none"
    >
      <Defs>
        <LinearGradient id="cabinetBack" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#100b11" />
          <Stop offset="0.48" stopColor="#432a27" />
          <Stop offset="1" stopColor="#100a0d" />
        </LinearGradient>
        <RadialGradient id="cabinetLight" cx="52%" cy="0%" rx="50%" ry="75%">
          <Stop offset="0" stopColor="#e4a36c" stopOpacity="0.30" />
          <Stop offset="1" stopColor="#160b11" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Path d="M5 5 L325 5 L297 165 L33 165 Z" fill="#1e1216" stroke="#92623b5c" />
      <Path d="M30 36 L300 36 L297 156 L33 156 Z" fill="url(#cabinetBack)" stroke="#e5aa7c44" />
      {Array.from({ length: 18 }, (_, i) => (
        <Path
          key={i}
          d={'M32 ' + (40 + i * 6) + ' H298'}
          stroke={i % 2 ? '#130b0c99' : '#d99a6312'}
          strokeWidth="1"
        />
      ))}
      <Path
        d="M5 5 L30 36 L33 156 L5 195 Z M325 5 L300 36 L297 156 L325 195 Z"
        fill="#3e2428"
        stroke="#ba8a5b44"
      />
      <Path d="M30 36 H300 L297 156 H33 Z" fill="url(#cabinetLight)" />
    </Svg>
  )
})
type Point = { x: number; y: number }
function Rotor({
  disc,
  size,
  playing,
  ejecting,
  from,
  reduced,
}: {
  disc: Disc
  size: number
  playing: boolean
  ejecting: boolean
  from?: Point
  reduced: boolean
}) {
  const [turn] = useState(() => new Animated.Value(0))
  const [travel] = useState(() => new Animated.Value(reduced ? 1 : 0))
  const seat = useRef<View>(null)
  const [origin, setOrigin] = useState<Point>()
  useEffect(() => {
    if (reduced || !playing || ejecting) return
    let live = true
    const spin = (n: number) => {
      if (!live) return
      turn.setValue(n % 1)
      Animated.timing(turn, {
        toValue: 1,
        duration: Math.round(6000 * (1 - (n % 1))),
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }).start(({ finished }) => {
        if (finished && live) spin(0)
      })
    }
    turn.stopAnimation(spin)
    return () => {
      live = false
      turn.stopAnimation()
    }
  }, [turn, playing, ejecting, reduced])
  useEffect(() => {
    if (!origin || reduced) return
    const a = Animated.timing(travel, {
      toValue: ejecting ? 2 : 1,
      duration: ejecting ? 310 : 425,
      easing: Easing.bezier(0.18, 0.68, 0.27, 1),
      useNativeDriver: true,
    })
    a.start()
    return () => a.stop()
  }, [origin, ejecting, reduced, travel])
  const interp = (outputRange: number[]) => travel.interpolate({ inputRange: [0, 0.76, 1, 1.44, 2], outputRange })
  return (
    <View
      ref={seat}
      collapsable={false}
      onLayout={() =>
        seat.current?.measureInWindow((x, y, w, h) =>
          setOrigin(
            (o) =>
              o ??
              (from ? { x: from.x - x - w / 2, y: from.y - y - h / 2 } : { x: 0, y: -Math.min(78, h * 0.63) }),
          ),
        )
      }
      style={{ position: 'absolute', width: size, height: size }}
    >
      <Animated.View
        style={{
          opacity: origin || reduced ? interp([0.86, 1, 1, 1, 0]) : 0,
          transform: [
            { perspective: 800 },
            { translateX: interp([origin?.x ?? 0, 0, 0, 0, 0]) },
            { translateY: interp([origin?.y ?? 0, -5, 0, 8, 60]) },
            {
              rotateX: travel.interpolate({
                inputRange: [0, 0.76, 1, 1.44, 2],
                outputRange: ['18deg', '6deg', '0deg', '13deg', '16deg'],
              }),
            },
            { scale: interp([0.76, 0.95, 1, 0.92, 0.74]) },
          ],
        }}
      >
        <Animated.View
          renderToHardwareTextureAndroid={playing}
          style={{
            transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
          }}
        >
          <Plate size={size} disc={disc} />
        </Animated.View>
      </Animated.View>
    </View>
  )
}
function volumeAt(y: number) {
  return Math.min(10, Math.max(0, Math.round(10 - y / 6)))
}
function applyDeckVolume(player: ReturnType<typeof useAudioPlayer>, level: number) {
  player.volume = level / 10
}
const silence = Array<number>(waveCount).fill(0)
function WaveBar({ levels, slot }: { levels: SharedValue<number[]>; slot: number }) {
  const style = useAnimatedStyle(() => {
    const v = levels.value[slot] || 0
    return { transform: [{ scaleY: withTiming(v, { duration: v === 0 ? 190 : 82 }) }] }
  })
  return (
    <Reanimated.View
      style={[{ width: 1.5, height: '100%', borderRadius: 1, backgroundColor: '#e8b276' }, style]}
    />
  )
}

function Transport({
  onPlaying,
  clip,
  source,
  visible,
  bars,
  onSampling,
  volume,
  paused,
  onExternalPause,
  finish,
}: {
  onPlaying: (value: boolean) => void
  clip: Clip
  source: Source
  visible: boolean
  bars: SharedValue<number[]>
  onSampling: (enabled: boolean) => void
  volume: number
  paused: boolean
  onExternalPause: () => void
  finish: (failure: boolean) => void
}) {
  const player = useAudioPlayer(source, { updateInterval: 250 })
  const status = useAudioPlayerStatus(player)
  const voiceSuspended=useRef(false),transportState=useRef({paused,clip})
  useLayoutEffect(()=>{transportState.current={paused,clip};if(paused)voiceSuspended.current=false},[paused,clip])
  useLayoutEffect(()=>voiceAudioCoordinator.registerMusic({suspend:async reason=>{
    const before=transportState.current
    if(before.paused||Date.now()>=before.clip.expiresAtMs)return null
    voiceSuspended.current=true;player.pause()
    if(reason==='other-music'){onExternalPause();return null}
    return ()=>{const latest=transportState.current;voiceSuspended.current=false;if(!latest.paused&&latest.clip===before.clip&&Date.now()<latest.clip.expiresAtMs&&AppState.currentState==='active')player.play()}
  }},'deck'),[player,onExternalPause])
  useEffect(() => {
    onPlaying(status.playing)
  }, [status.playing, onPlaying])
  // Layout cleanup runs before Expo's passive shared-object release.
  useLayoutEffect(() => {
    let disposed = false
    let expiry: ReturnType<typeof setTimeout> | undefined
    onSampling(false)
    bars.set(silence)
    const output = player as typeof player & { setDeckPcmEnabled?: (active: boolean) => void }
    if (!visible || paused || !status.playing || !output.setDeckPcmEnabled) return
    const spectrum = createSpectrum()
    let received = false
    const subscription = player.addListener('audioSampleUpdate', (sample) => {
      const frames = sample.channels[0]?.frames
      if (disposed || !frames?.length) return
      if (!received) {
        received = true
        onSampling(true)
      }
      bars.set(spectrum(frames))
      clearTimeout(expiry)
      expiry = setTimeout(() => {
        if (!disposed) bars.set(silence)
      }, 210)
    })
    output.setDeckPcmEnabled(true)
    return () => {
      disposed = true
      clearTimeout(expiry)
      subscription.remove()
      output.setDeckPcmEnabled?.(false)
      bars.set(silence)
    }
  }, [player, visible, status.playing, paused, bars, onSampling])
  useLayoutEffect(
    () => () => {
      player.pause()
    },
    [player],
  )
  useEffect(() => {
    applyDeckVolume(player, volume)
  }, [player, volume])
  useEffect(() => {
    if (Date.now() >= clip.expiresAtMs) {
      finish(false)
      return
    }
    if (paused || voiceSuspended.current || voiceAudioCoordinator.isVoiceActive()) player.pause()
    else player.play()
  }, [clip, paused, player, finish])
  useEffect(() => {
    if (status.error || status.didJustFinish || status.currentTime * 1000 >= clip.durationMs) {
      finish(Boolean(status.error))
      return
    }
    const left = clip.expiresAtMs - Date.now()
    const limit = status.playing ? Math.min(left, clip.durationMs - status.currentTime * 1000) : left
    const timer = setTimeout(() => finish(false), Math.max(0, Math.min(limit, 2147483647)))
    return () => clearTimeout(timer)
  }, [clip, status.error, status.currentTime, status.playing, status.didJustFinish, finish])
  return visible ? (
    <View style={styles.row}>
      <Text style={styles.label}>
        {Math.floor(status.currentTime)} / {Math.ceil(clip.durationMs / 1000)} s
      </Text>
    </View>
  ) : null
}
type Seat = { x: number; y: number; size: number }
function Returning({ disc, start, end, done }: { disc: Disc; start: Seat; end: Seat; done: () => void }) {
  const root = useRef<View>(null)
  const [offset, setOffset] = useState<Point>()
  const [flight] = useState(() => new Animated.Value(0))
  useLayoutEffect(() => {
    root.current?.measureInWindow((x, y) => {
      if (root.current) setOffset({ x, y })
    })
  }, [])
  useEffect(() => {
    if (!offset) return
    const anim = Animated.timing(flight, {
      toValue: 1,
      duration: 460,
      useNativeDriver: true,
      easing: Easing.inOut(Easing.cubic),
    })
    anim.start(({ finished }) => {
      if (finished) done()
    })
    return () => anim.stop()
  }, [offset, flight, done])
  const lerp = (a: number, b: number) => flight.interpolate({ inputRange: [0, 1], outputRange: [a, b] })
  return (
    <View
      ref={root}
      collapsable={false}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { zIndex: 10, elevation: 10 }]}
    >
      {offset && (
        <Animated.View
          style={{
            position: 'absolute',
            left: -start.size / 2 - offset.x,
            top: -start.size / 2 - offset.y,
            transform: [
              { translateX: lerp(start.x, end.x) },
              {
                translateY: flight.interpolate({
                  inputRange: [0, 0.35, 1],
                  outputRange: [start.y, start.y + (end.y - start.y) * 0.35 - 32, end.y],
                }),
              },
              { scale: lerp(1, end.size / start.size) },
            ],
          }}
        >
          <Plate disc={disc} size={start.size} />
        </Animated.View>
      )}
    </View>
  )
}
function useDeck(campaignId: string, visible: boolean, reduced: boolean, homes: React.RefObject<Map<Disc, View>>) {
  const seat = useRef<View>(null)
  const [path, setPath] = useState<{ start: Seat; end: Seat }>()

  const [playing, setPlaying] = useState(false)
  const [from, setFrom] = useState<Point>()
  const [ejecting, setEjecting] = useState(false)
  const [drawerWidth, setWidth] = useState(0)
  const { height, width } = useWindowDimensions()
  const compact = height <= 490
  const diameter = Math.max(compact ? 85 : 122, drawerWidth / (compact ? 2.55 : 2.05)) * 0.86
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const [gate] = useState(createDeckGate)
  const [session, setSession] = useState<{ clip: Clip; source: Source; id: number } | null>(null)
  const [volume, setVolume] = useState(7)
  const bars = useSharedValue(silence)
  const [sampling, setSampling] = useState(false)
  const [loaded, setLoaded] = useState<Disc>()
  const [paused, setPaused] = useState(false)
  const onExternalPause=useCallback(()=>setPaused(true),[])
  const togglePaused=useCallback(()=>{
    if(paused)void voiceAudioCoordinator.startMusic('deck').then(()=>setPaused(false))
    else {voiceAudioCoordinator.cancelMusicResume('deck');setPaused(true)}
  },[paused])
  const [lastDisc, setLastDisc] = useState<Disc>()
  const [message, setMessage] = useState('')
  const stop = useCallback(
    (failed = false) => {
      voiceAudioCoordinator.cancelMusicResume('deck')
      gate.reset()
      clearTimeout(timer.current)
      timer.current = undefined
      setPath(undefined)
      setEjecting(false)
      setPlaying(false)
      setLoaded(undefined)
      setSampling(false)
      bars.set(silence)
      setSession(null)
      setPaused(false)
      setMessage(failed ? '播放失败，请重新放入唱片' : '')
    },
    [gate, bars],
  )
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stop()
    })
    return () => {
      sub.remove()
      stop()
    }
  }, [stop])
  const eject = useCallback(() => {
    if (!gate.eject()) return
    voiceAudioCoordinator.cancelMusicResume('deck')
    if (reduced || !visible) {
      stop()
      return
    }
    setEjecting(true)
    setSampling(false)
    bars.set(silence)
    setSession(null)
    setPlaying(false)
    setPaused(false)
    setMessage('正在取出唱片')
    clearTimeout(timer.current)
    const target =
      loaded && (homes.current.get(loaded) ?? Array.from(homes.current).find(([d]) => discInDeck(d, loaded))?.[1])
    // A virtualized source may not have a measurable landing point.
    timer.current = setTimeout(() => stop(), target ? 1100 : 345)
    if (!target) return
    const ticket = timer.current
    seat.current?.measureInWindow((sx, sy, sw, sh) => {
      target.measureInWindow((x, y, w, h) => {
        if (timer.current !== ticket || !sw || !w || x + w <= 0 || x >= width || y + h <= 0 || y >= height) return
        clearTimeout(ticket)
        timer.current = undefined
        setPath({
          start: { x: sx + sw / 2, y: sy + sh / 2, size: sw * 0.94 },
          end: { x: x + w / 2, y: y + h / 2, size: w * 0.76 },
        })
      })
    })
  }, [visible, reduced, stop, gate, homes, loaded, width, height, bars])
  const id = session?.id
  const finish = useCallback(
    (failed: boolean) => {
      if (gate.current(id)) {
        if (failed) stop(true)
        else eject()
      }
    },
    [id, stop, eject, gate],
  )
  async function play(disc: Disc, point?: Point) {
    const request = gate.begin()
    if (request === undefined) return
    setLastDisc(disc)
    setFrom(point)
    setLoaded(disc)

    setMessage('正在读取试听片段…')
    try {
      if (!env.apiBaseUrl) throw Error()
      const origin = new URL(env.apiBaseUrl).origin
      const response = await apiClient.post<unknown>(
        '/api/angel-gift/cd-preview',
        { campaignId, prizeId: disc.playbackPrizeId },
        { authenticated: true, headers: { Origin: origin } },
      )
      if (!gate.current(request) || AppState.currentState !== 'active') return
      const clip = parseClip(response, Date.now()),
        token = apiClient.getAccessToken()
      if (!token) throw new ApiError(401, 'AUTH', '')
      if (!clip) throw new ApiError(410, 'INVALID_CLIP', '')
      if (!gate.accept(request)) return
      await voiceAudioCoordinator.startMusic('deck')
      if (!gate.current(request) || AppState.currentState !== 'active') return
      setSession({
        clip,
        id: request,
        source: {
          uri: origin + clip.streamPath,
          headers: { ...apiClient.getProtectedMediaHeaders(), Origin: origin, Authorization: 'Bearer ' + token },
        },
      })
      setMessage('')
    } catch (error) {
      if (gate.current(request)) {
        stop()
        const status = error instanceof ApiError ? error.status : 0
        setMessage(
          status === 401
            ? '请登录后重试'
            : status === 403
              ? '试听授权被拒绝'
              : status === 404
                ? '暂无可用的授权片段'
                : status === 410
                  ? '试听授权无效或过期'
                  : status
                    ? '试听请求失败 (' + status + ')'
                    : '无法连接试听服务',
        )
      }
    }
  }
  return {
    play,
    loaded,
    returning: ejecting,
    flight: path && loaded ? <Returning disc={loaded} {...path} done={stop} /> : null,
    mini:
      loaded && !path ? (
        <View style={{ width: 31, height: 31 }}>
          <Rotor disc={loaded} size={31} playing={playing && !paused} reduced={reduced} ejecting={false} />
        </View>
      ) : null,
    miniTitle: session?.clip.title || loaded?.title,
    miniControl: session ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={paused ? '继续唱片' : '暂停唱片'}
        onPress={togglePaused}
        style={{
          height: 44,
          width: 44,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 5,
          backgroundColor: '#4d4237',
          borderWidth: 1,
          borderColor: '#a08b6d',
        }}
      >
        <Svg width={15} height={15} viewBox="0 0 16 16">
          <Path fill="#fff0d5" d={paused ? 'M3 1 L15 8 L3 15 Z' : 'M3 2H6V14H3Z M10 2H13V14H10Z'} />
        </Svg>
      </Pressable>
    ) : null,
    busy: !!session || !!message,
    transport: session ? (
      <Transport
        onPlaying={setPlaying}
        visible={visible}
        bars={bars}
        onSampling={setSampling}
        volume={volume}
        key={id}
        clip={session.clip}
        source={session.source}
        paused={paused}
        onExternalPause={onExternalPause}
        finish={finish}
      />
    ) : null,
    controls: (
      <View style={[styles.deck, { alignSelf: 'flex-end', maxWidth: compact ? 242 : width < 768 ? 270 : 330 }]}>
        <Wood />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: '#f5dec1', fontSize: 13, letterSpacing: 1.56, fontWeight: '700' }}>唱片机</Text>
          <Text style={{ fontSize: 10, color: '#ffca89', backgroundColor: '#130e11', padding: 4 }}>
            ● {paused ? '已暂停' : playing ? '正在播放' : loaded ? '唱片已放入' : '等待放入唱片'}
          </Text>
        </View>
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{
            width: '100%',
            aspectRatio: compact ? 2.55 : 2.05,
            minHeight: compact ? 85 : 122,
            backgroundColor: '#19141e',
            borderWidth: 2,
            borderColor: '#8a7370',
            borderTopColor: '#c7a891',
            borderRadius: 5,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <View
            ref={seat}
            collapsable={false}
            style={{
              width: diameter,
              height: diameter,
              alignItems: 'center',
              justifyContent: 'center',
              right: '15%',
            }}
          >
            <Well />
            {loaded && !path && diameter > 0 ? (
              <Rotor
                key={loaded.id}
                disc={loaded}
                playing={playing && !paused && !ejecting}
                size={diameter * 0.94}
                from={from}
                reduced={reduced}
                ejecting={ejecting}
              />
            ) : null}
          </View>
          <View
            style={{
              position: 'absolute',
              right: 6,
              flexDirection: 'row',
              gap: 8,
              alignItems: 'stretch',
              height: 60,
            }}
          >
            <View
              pointerEvents="none"
              accessibilityLabel={sampling && playing && !paused ? '实时声纹' : '声纹未活动'}
              style={{
                width: 48,
                borderWidth: 1,
                borderColor: '#9c796756',
                borderRadius: 3,
                backgroundColor: '#100f14',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.7,
              }}
            >
              {visible && silence.map((_, slot) => <WaveBar key={slot} slot={slot} levels={bars} />)}
            </View>
            <View style={{ width: 24, alignItems: 'center' }}>
              <View
                accessible
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderGrant={(e) => setVolume(volumeAt(e.nativeEvent.locationY))}
                onResponderMove={(e) => setVolume(volumeAt(e.nativeEvent.locationY))}
                accessibilityRole="adjustable"
                accessibilityLabel="试听音量"
                accessibilityValue={{ min: 0, max: 100, now: volume * 10 }}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(e) =>
                  setVolume((v) =>
                    Math.min(10, Math.max(0, v + (e.nativeEvent.actionName === 'increment' ? 1 : -1))),
                  )
                }
                hitSlop={4}
                style={{
                  height: 60,
                  width: 20,
                  backgroundColor: '#101012',
                  justifyContent: 'flex-end',
                  borderColor: '#ad8c76',
                  borderWidth: 1,
                  borderRadius: 3,
                }}
              >
                <View
                  pointerEvents="none"
                  style={{ marginHorizontal: 5, height: volume * 5.8, backgroundColor: '#c6a470' }}
                />
              </View>
              <Text
                style={{
                  position: 'absolute',
                  top: '100%',
                  paddingTop: 2,
                  width: 32,
                  textAlign: 'center',
                  fontSize: 9,
                  color: '#f2d9af',
                }}
              >
                {volume * 10}%
              </Text>
            </View>
          </View>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.5 }]}>
            <Glaze />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text
            style={{
              flex: 1,
              color: '#fff0d5',
              backgroundColor: '#1c1515d9',
              borderWidth: 1,
              borderColor: '#a38673a0',
              padding: 5,
              fontSize: 10,
              borderRadius: 4,
            }}
            numberOfLines={2}
          >
            {session ? session.clip.artist + ' · ' + session.clip.title : message || '将唱片拖到这里试听'}
          </Text>
          {!loaded && message && lastDisc ? (
            <Key
              text="重试"
              press={() => {
                if (lastDisc) void play(lastDisc)
              }}
            />
          ) : null}
          {[false, true].map((isEject) => (
            <Pressable
              key={String(isEject)}
              accessibilityRole="button"
              accessibilityLabel={isEject ? '取出唱片' : paused ? '继续' : '暂停'}
              disabled={isEject ? !loaded || ejecting : !session}
              onPress={isEject ? eject : togglePaused}
              hitSlop={4}
              style={{
                height: 36,
                width: 36,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 4,
                backgroundColor: '#a68b86',
                borderWidth: 1,
                borderColor: '#f5dec1',
                opacity: (isEject ? !loaded : !session) ? 0.45 : 1,
              }}
            >
              <Svg width={20} height={20} viewBox="0 0 24 24">
                <Path
                  fill="#20151c"
                  d={
                    isEject
                      ? 'M3 15 L12 5 21 15Z M3 18H21V20H3Z'
                      : paused
                        ? 'M8 5.5v13l11-6.5z'
                        : 'M7 5h3v14H7zM14 5h3v14h-3z'
                  }
                />
              </Svg>
            </Pressable>
          ))}
        </View>
      </View>
    ),
  }
}
function Inspection({
  source,
  dragging,
  closing,
  back,
  finish,
  setAnchored,
  ...props
}: React.ComponentProps<typeof Case> & {
  source: { x: number; y: number; w: number }
  dragging: boolean
  closing: boolean
  back: () => void
  finish: () => void
  setAnchored: (b: boolean) => void
}) {
  const { width, height } = useWindowDimensions()
  const narrow = width <= 600
  const size = Math.min(216, width * 0.48, height * 0.4) * (narrow ? 0.78 : 1)
  const shift = narrow ? Math.min(54, Math.max(38, width * 0.135)) : 0
  const anchor = useRef<View>(null)
  const [center, setCenter] = useState<Point>()
  const [flight] = useState(() => new Animated.Value(0))
  const [lid] = useState(() => new Animated.Value(0))
  const [ready, setReady] = useState(false)
  const { reduced } = props
  useLayoutEffect(() => {
    anchor.current?.measureInWindow((x, y, w, h) => {
      if (anchor.current && w) {
        setCenter({ x: x + w / 2 + shift, y: y + h / 2 })
        setAnchored(true)
      }
    })
  }, [width, height, shift, setAnchored])
  useEffect(() => {
    if (!center) return
    const motion = (value: Animated.Value, ms: number) =>
      Animated.timing(value, { toValue: closing ? 0 : 1, duration: reduced ? 0 : ms, useNativeDriver: true })
    const anim = Animated.sequence(
      closing ? [motion(lid, 440), motion(flight, 460)] : [motion(flight, 460), motion(lid, 1140)],
    )
    anim.start(({ finished }) => {
      if (finished) {
        if (closing) finish()
        else setReady(true)
      }
    })
    return () => anim.stop()
  }, [center, closing, finish, flight, lid, reduced])
  const from = (a: number, b = 0) => flight.interpolate({ inputRange: [0, 1], outputRange: [a, b] })
  const ratio = source.w / size
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { zIndex: dragging ? 8 : 4, elevation: dragging ? 8 : 4, justifyContent: 'center' },
      ]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#150e19df', opacity: flight }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="返回" onPress={back} />
      </Animated.View>
      <View ref={anchor} pointerEvents="box-none" collapsable={false}>
        <Animated.View
          pointerEvents={ready && !closing ? 'box-none' : 'none'}
          style={{
            opacity: center ? 1 : 0,
            transform: [
              { translateX: from(source.x - (center?.x ?? 0) - shift * (ratio - 1)) },
              { translateY: from(source.y - (center?.y ?? 0)) },
              { perspective: 665 },
              { rotateX: flight.interpolate({ inputRange: [0, 1], outputRange: ['-10deg', '0deg'] }) },
              { scale: from(ratio, 1) },
            ],
          }}
        >
          <Case {...props} controlled={lid} opened={ready} />
          <Animated.Text
            pointerEvents="none"
            numberOfLines={2}
            style={[styles.label, { opacity: lid, position: 'absolute', left: 12, right: 12, top: '100%' }]}
          >
            {[props.disc.album, props.disc.song, props.disc.description].filter(Boolean).join(' · ')}
          </Animated.Text>
        </Animated.View>
      </View>
    </View>
  )
}

function Case({
  disc,
  reduced,
  drop,
  onDrag,
  dismiss,
  play,
  controlled,
  opened,
  empty,
  auto = false,
  timing,
  rarity,
}: {
  disc: Disc
  reduced: boolean
  onDrag?: (active: boolean) => void
  dismiss?: React.MutableRefObject<null | (() => boolean)>
  drop?: React.RefObject<View | null>
  play?: (point?: Point) => void
  controlled?: Animated.Value
  opened?: boolean
  empty?: boolean
  auto?: boolean
  timing?: Shelf['timings']
  rarity?: string
}) {
  const { width, height } = useWindowDimensions()
  const size = Math.min(216, width * 0.48, height * 0.4)
  // Web inspectDialog at <=600px reserves space left of the tray for the open lid.
  const narrowInspect = !!drop && width <= 600
  const caseScale = narrowInspect ? 0.78 : 1
  const caseShift = narrowInspect ? Math.min(54, Math.max(38, width * 0.135)) : 0
  const [internal] = useState(() => new Animated.Value(reduced ? 1 : 0))
  const hinge = controlled ?? internal
  const [morph] = useState(() => new Animated.Value(reduced && auto ? 1 : 0))
  const [badge, setBadge] = useState(auto)
  const [offset] = useState(() => new Animated.ValueXY())
  const [entrance] = useState(() => new Animated.Value(timing && !reduced ? 0.5 : 1))
  const [complete, setComplete] = useState(reduced)
  const morphStarted = useRef(Boolean(reduced && auto))
  const [ready, setReady] = useState(reduced)
  useEffect(() => {
    if (controlled) {
      setReady(!!opened)
      return
    }
    const open = Animated.timing(hinge, {
      toValue: 1,
      duration: reduced ? 0 : timing ? timing.open + timing.launch : 1140,
      useNativeDriver: true,
    })
    const tier = rarity === 'gold' || rarity === 'blue' || rarity === 'purple' ? rarity : 'white'
    const a =
      timing && !reduced
        ? Animated.sequence([
            Animated.timing(entrance, { toValue: 1, duration: timing.extract, useNativeDriver: true }),
            Animated.delay(timing.charge + (tier === 'gold' ? timing.goldHold : 0) + 280),
            open,
            Animated.delay(timing.settle + timing.extra[tier]),
          ])
        : open
    a.start(({ finished }) => {
      if (finished) setReady(true)
    })
    return () => a.stop()
  }, [controlled, opened, hinge, reduced, entrance, timing, rarity])
  useEffect(() => {
    if (!ready || (!badge && !morphStarted.current)) return
    morphStarted.current = true
    const a = Animated.timing(morph, {
      toValue: badge ? 1 : 0,
      duration: reduced ? 0 : 940,
      useNativeDriver: true,
    })
    a.start(({ finished }) => {
      if (finished) setComplete(badge)
    })
    return () => a.stop()
  }, [badge, ready, morph, reduced])
  const [gesture] = useState(createDiscGesture)
  useImperativeHandle(
    dismiss,
    () => () => {
      if (!badge) return false
      setComplete(false)
      setBadge(false)
      return true
    },
    [badge],
  )
  const handlers: Parameters<typeof PanResponder.create>[0] = {
    onPanResponderGrant: (e) => {
      gesture.start(e.nativeEvent.timestamp)
    },
    onPanResponderTerminationRequest: () => false,
    onStartShouldSetPanResponder: () => ready && (!!play || disc.type === 'BADGE'),
    onMoveShouldSetPanResponder: (_, g) => !!play && ready && !badge && Math.hypot(g.dx, g.dy) > 5,
    onPanResponderMove: (e, g) => {
      if (play && !badge) {
        if (!gesture.active()) {
          if (!gesture.begin(e.nativeEvent.timestamp, g.dx, g.dy)) return
          onDrag?.(true)
        }
        offset.setValue({ x: g.dx / caseScale, y: g.dy / caseScale })
      }
    },
    onPanResponderTerminate: () => {
      onDrag?.(false)
      offset.setValue({ x: 0, y: 0 })
    },
    onPanResponderRelease: (_, g) => {
      onDrag?.(false)
      if (!gesture.active() && Math.hypot(g.dx, g.dy) < 6) {
        offset.setValue({ x: 0, y: 0 })
        if (disc.type === 'BADGE') {
          setComplete(false)
          setBadge((v) => !v)
        }
        return
      }
      if (!gesture.active() || badge || !play) return
      const { moveX, moveY } = g
      offset.setValue({ x: 0, y: 0 })
      drop?.current?.measureInWindow((x, y, w, h) => {
        if (drop.current && moveX >= x && moveX <= x + w && moveY >= y && moveY <= y + h)
          play?.({ x: moveX, y: moveY })
      })
    },
  }
  const drag = PanResponder.create(handlers)
  const rise = morph.interpolate({ inputRange: [0, 1], outputRange: [0, -18] })
  const scale = morph.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1.22, 1.2 / 0.76] })
  const fade = morph.interpolate({ inputRange: [0, 0.38, 0.82, 1], outputRange: [1, 1, 0, 0] })
  return (
    <>
      <Animated.View
        style={{
          transform: [
            { translateX: morph.interpolate({ inputRange: [0, 1], outputRange: [caseShift, 0] }) },
            { scale: morph.interpolate({ inputRange: [0, 1], outputRange: [caseScale, 1] }) },
            { perspective: 900 },
            {
              rotateY: entrance.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['80deg', '-12deg', '0deg'] }),
            },
            { scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
          ],
          height: size * 1.32,
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 5,
        }}
        pointerEvents="box-none"
      >
        <Animated.View
          pointerEvents="none"
          style={{
            opacity: fade,
            transform: [{ scale: drop ? 1 : hinge.interpolate({ inputRange: [0, 1], outputRange: [0.64, 1] }) }],
          }}
        >
          <View
            style={[
              styles.tray,
              { width: size, height: size / 1.13, borderBottomWidth: 4, borderBottomColor: '#0b080d' },
            ]}
          >
            <View
              style={{
                width: size * 0.81,
                height: size * 0.81,
                borderRadius: size,
                borderColor: '#554e50',
                borderWidth: 4,
                backgroundColor: '#0e0a0b',
              }}
            >
              <Well />
            </View>
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: i % 2 ? '88%' : '9%',
                  top: i < 2 ? '12%' : '80%',
                  width: 6,
                  height: 12,
                  borderRadius: 3,
                  backgroundColor: '#ccc5bc88',
                }}
              />
            ))}
          </View>
        </Animated.View>
        {drop && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              opacity: Animated.multiply(hinge, fade),
              transform: [{ translateX: -size * 0.54 }],
              height: size / 1.13,
              width: size * 0.09,
              backgroundColor: '#332521',
              borderColor: '#d6b897aa',
              borderWidth: 1,
              borderRadius: 2,
              flexDirection: 'row',
              justifyContent: 'space-evenly',
            }}
          >
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ width: 1, backgroundColor: i % 2 ? '#faebd270' : '#130e17cc' }} />
            ))}
            <Glaze />
          </Animated.View>
        )}
        <Animated.View
          {...drag.panHandlers}
          style={{
            position: 'absolute',
            opacity: fade,
            transform: [...offset.getTranslateTransform(), { translateY: rise }, { scale }],
          }}
        >
          {!empty && <Plate disc={disc} size={size * 0.76} />}
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size,
            height: size / 1.13,
            transformOrigin: 'left center',
            opacity: drop ? fade : hinge.interpolate({ inputRange: [0, 0.72, 1], outputRange: [1, 1, 0] }),
            transform: [
              { perspective: 850 },
              {
                rotateY: hinge.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', drop ? '-162deg' : '-146deg'],
                }),
              },
            ],
          }}
        >
          {
            <View
              style={[
                styles.cover,
                { backgroundColor: '#fff8e609', borderColor: '#f4dcc099', borderBottomWidth: 3 },
              ]}
            >
              <Glaze />
              {[0.08, 0.87].map((top) => (
                <View
                  key={top}
                  style={{
                    position: 'absolute',
                    top: (top * size) / 1.13,
                    right: 2,
                    width: 6,
                    height: 9,
                    borderRadius: 2,
                    backgroundColor: '#efe1ca66',
                  }}
                />
              ))}
            </View>
          }
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            borderColor: disc.color,
            borderWidth: 2,
            borderRadius: size,
            width: size,
            height: size,
            opacity: morph.interpolate({ inputRange: [0, 0.25, 0.85, 1], outputRange: [0, 0.9, 0, 0] }),
            transform: [
              { translateY: rise },
              { scale: morph.interpolate({ inputRange: [0, 1], outputRange: [0.76, 1.42] }) },
            ],
          }}
        />
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size * 1.2,
            height: size * 1.2,
            opacity: morph.interpolate({ inputRange: [0, 0.35, 0.85, 1], outputRange: [0, 0, 1, 1] }),
            transform: [{ translateY: rise }, { scale: Animated.multiply(scale, 0.76 / 1.2) }],
          }}
        >
          <Medal disc={disc} size={size * 1.2} active={badge && complete && !reduced} />
        </Animated.View>
      </Animated.View>
    </>
  )
}
// A sibling of the list keeps the controls independent of its scroll position.
const DeckSlot = createContext<((node: ReactNode) => void) | null>(null)
const AvoidActions = createContext(false)
export function DeckHost({ children, avoid }: { children: ReactNode; avoid: boolean }) {
  const [panel, setPanel] = useState<ReactNode>(null)
  return (
    <DeckSlot.Provider value={setPanel}>
      <AvoidActions.Provider value={avoid}>{children}</AvoidActions.Provider>
      {panel}
    </DeckSlot.Provider>
  )
}
function FloatingDeck({
  flight,
  inspection,
  drop,
  dragging,
  browse,
  transport,
  controls,
  expanded,
  close,
  toggle,
  mini,
  miniTitle,
  miniControl,
}: {
  flight: ReactNode
  inspection: ReactNode
  drop: React.RefObject<View | null>
  dragging: boolean
  browse: ReturnType<typeof Gesture.Pan>
  transport: ReactNode
  controls: ReactNode
  expanded: boolean
  close: () => void
  toggle: () => void
  mini: ReactNode
  miniControl: ReactNode
  miniTitle?: string
}) {
  const publish = useContext(DeckSlot)
  const { width, height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const mobile = width < 768
  const short = height <= 490
  const right = Math.max(inset.right, mobile ? (short && expanded ? 94 : 12) : 20)
  // Screen already applies the system bar insets. Dock below the draw row only on collision.
  const avoid = useContext(AvoidActions)
  const bottom = (short && expanded && mobile) || (avoid && !expanded) ? 16 : mobile ? 132 : 80
  const panelWidth = Math.min(short ? 242 : mobile ? 270 : 330, width - right - Math.max(12, inset.left))
  useFocusEffect(
    useCallback(() => {
      if (!expanded) return
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        close()
        return true
      })
      return () => listener.remove()
    }, [expanded, close]),
  )
  useLayoutEffect(() => () => publish?.(null), [publish])
  useLayoutEffect(() => {
    publish?.(
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 52 }]}>
        {flight}
        {inspection}
        {expanded && !dragging && (
          <GestureDetector gesture={browse}>
            <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="收起唱片机" onPress={close} />
          </GestureDetector>
        )}
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            zIndex: 6,
            elevation: 6,
            right,
            bottom,
            width: panelWidth,
            alignItems: 'flex-end',
            gap: 8,
          }}
        >
          <ScrollView
            pointerEvents={expanded ? 'auto' : 'none'}
            style={{
              display: expanded ? 'flex' : 'none',
              width: '100%',
              maxHeight: Math.max(100, height - bottom - inset.top - inset.bottom - 78),
              backgroundColor: '#28191c',
              borderRadius: 9,
            }}
          >
            {transport}
            {expanded ? (
              <View ref={drop} collapsable={false}>
                {controls}
              </View>
            ) : null}
          </ScrollView>
          {controls ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Pressable
                accessibilityLabel={expanded ? '收起唱片机' : '展开唱片机'}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={toggle}
                style={{
                  ...shadow,
                  backgroundColor: '#392321',
                  flexShrink: 1,
                  borderColor: '#bd9069',
                  borderWidth: 1,
                  borderRadius: 9,
                  minHeight: 44,
                  paddingHorizontal: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 7,
                }}
              >
                {!expanded && mini ? (
                  mini
                ) : (
                  <Svg width={17} height={17} viewBox="0 0 18 18">
                    <Circle cx={9} cy={9} r={8} stroke={brass} fill="none" />
                    <Circle cx={9} cy={9} r={2} stroke={brass} fill="none" />
                    <Path d="M4 9Q4 5 8 4M14 9Q14 13 10 14" stroke={brass} fill="none" />
                  </Svg>
                )}
                <Text
                  numberOfLines={1}
                  style={{ flexShrink: 1, color: brass, fontSize: 10, fontWeight: '700', letterSpacing: 1 }}
                >
                  {!expanded && mini ? miniTitle : 'CD'}
                </Text>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#e8b17e' }} />
              </Pressable>
              {!expanded && miniControl}
            </View>
          ) : null}
        </View>
      </View>,
    )
  }, [
    publish,
    flight,
    inspection,
    drop,
    dragging,
    browse,
    expanded,
    transport,
    controls,
    close,
    toggle,
    mini,
    miniTitle,
    miniControl,
    right,
    bottom,
    panelWidth,
    height,
    inset.top,
    inset.bottom,
  ])
  return null
}

const CabinetContext = createContext<ReactNode>(null)
export function DiscCabinet() {
  return useContext(CabinetContext)
}
type RoomProps = {
  campaignId: string
  shelf?: Shelf | null
  reduced: boolean
  blocked?: boolean
  preview: boolean
  children: ReactNode
}
export function DiscRoom(props: RoomProps) {
  if (!props.shelf) return <>{props.children}</>
  return <Room {...props} shelf={props.shelf} />
}
function Room({ campaignId, shelf, reduced, children, preview, blocked }: RoomProps & { shelf: Shelf }) {
  const discs = shelf.prizes
  const [cabinetId, setCabinetId] = useState<string>()
  const [dragging, setDragging] = useState(false)
  const dismiss = useRef<null | (() => boolean)>(null)
  const [selected, setSelected] = useState<string>()
  const disc = cabinetId ? shelf.cabinet.find((d) => d.id === cabinetId) : discs.find((d) => d.id === selected)
  const [source, setSource] = useState<{ x: number; y: number; w: number }>()
  const [closing, setClosing] = useState(false)
  const [anchored, setAnchored] = useState(false)
  const direction = useRef(1)
  const [touch, setTouch] = useState(false)
  const until = useRef(0)
  const defer = useCallback(() => {
    until.current = Date.now() + 3900
  }, [])
  const openFrom = (node: Pick<View, 'measureInWindow'>, id: string, cabinet = false) => {
    cancelAnimation(progress)
    node.measureInWindow((x, y, w, h) => {
      if (!w || !h) return
      setExpanded(false)
      setSource({ x: x + w / 2, y: y + (cabinet ? 5 + (w - 10) / 2.26 : h / 2), w: cabinet ? w - 10 : w })
      if (cabinet) setCabinetId(id)
      else setSelected(id)
    })
  }
  const [expanded, setExpanded] = useState(false)
  const collapse = useCallback(() => setExpanded(false), [])
  const toggleDeck = useCallback(() => setExpanded((value) => !value), [])
  const homes = useRef(new Map<Disc, View>())
  const register = (item: Disc) => (node: View | null) => {
    if (node) homes.current.set(item, node)
    else homes.current.delete(item)
  }
  const deck = useDeck(campaignId, expanded, reduced, homes)
  const absent = (item: Disc) => discInDeck(item, deck.loaded)
  const drop = useRef<View>(null)
  const { width } = useWindowDimensions()
  const [index, setIndex] = useState(0)
  const hasMusic = [...discs, ...shelf.cabinet].some((item) => item.type === 'BADGE' && !!item.image)
  const position = Math.max(0, Math.min(discs.length - 1, index))
  const current = discs[position]
  const max = Math.max(0, discs.length - 1)
  const rack = useAnimatedRef<View>()
  const { height } = useWindowDimensions()
  const progress = useSharedValue(position)
  const goal = useSharedValue(position)
  const origin = useSharedValue(position)
  const track = useSharedValue(width)
  useEffect(() => {
    progress.set(Math.min(progress.value, max))
    goal.set(Math.min(goal.value, max))
  }, [max, goal, progress])
  useAnimatedReaction(
    () => Math.round(progress.value),
    (next, prev) => {
      if (next !== prev) scheduleOnRN(setIndex, next)
    },
  )
  const snap = (target: number) => {
    'worklet'
    const dest = Math.min(max, Math.max(0, target))
    goal.set(dest)
    progress.set(reduced ? dest : withTiming(dest, { duration: 680, easing: Ease.out(Ease.exp) }))
  }
  const move = (delta: number) => {
    defer()
    snap(goal.value + delta)
  }
  const [focused, setFocused] = useState(false)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => setFocused(false)
    }, []),
  )
  useEffect(() => {
    if (deck.returning || !focused || blocked || disc || touch || !max || reduced) return
    let live = true
    const interval = shelf.idleInterval ?? 3600
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      clearTimeout(timer)
      if (live && AppState.currentState === 'active')
        timer = setTimeout(tick, interval + Math.max(0, until.current - Date.now()))
    }
    const tick = () => {
      schedule()
      if (AppState.currentState !== 'active' || Date.now() < until.current) return
      rack.current?.measureInWindow((_x, y, w, h) => {
        if (
          !live ||
          AppState.currentState !== 'active' ||
          Date.now() < until.current ||
          !w ||
          y + h <= 0 ||
          y >= height
        )
          return
        const i = Math.round(goal.value)
        if (i >= max) direction.current = -1
        if (i <= 0) direction.current = 1
        const dest = i + direction.current
        goal.set(dest)
        progress.set(
          withTiming(dest, {
            duration: 680,
            easing: (t: number) => {
              'worklet'
              return t === 1 ? 1 : 1 - Math.exp(-7.8 * t * 0.68)
            },
          }),
        )
      })
    }
    const listener = AppState.addEventListener('change', schedule)
    schedule()
    return () => {
      live = false
      listener.remove()
      clearTimeout(timer)
    }
  }, [
    deck.returning,
    focused,
    blocked,
    disc,
    touch,
    max,
    reduced,
    rack,
    height,
    goal,
    progress,
    shelf.idleInterval,
  ])

  const gestureForRack = () =>
    Gesture.Pan()
      .activeOffsetX([-7, 7])
      .failOffsetY([-8, 8])
      .enabled(!disc && !blocked)
      .onStart(() => {
        cancelAnimation(progress)
        origin.set(progress.value)
      })
      .onUpdate((e) => {
        progress.set(Math.min(max, Math.max(0, origin.value - e.translationX / Math.max(1, track.value * 0.22))))
      })
      .onEnd((e, success) => {
        snap(rackTarget(progress.value, success ? e.velocityX : 0, max))
      })
  const swipe = gestureForRack()
  // Gesture Handler registers this worklet now and measures the track only on native touch-down.
  // eslint-disable-next-line react-hooks/refs -- measure runs on the UI thread after layout.
  const browse = gestureForRack().onTouchesDown((event, manager) => {
    'worklet'
    const frame = measure(rack)
    const touch = event.allTouches[0]
    if (
      !frame ||
      !touch ||
      touch.absoluteX < frame.pageX ||
      touch.absoluteX > frame.pageX + frame.width ||
      touch.absoluteY < frame.pageY ||
      touch.absoluteY > frame.pageY + frame.height
    )
      manager.fail()
  })

  const radius = Math.max(4, Math.floor(shelf.density / 2) + 1)
  const first = Math.max(0, position - radius)
  const w = Math.min(195, width * 0.47)
  const finish = useCallback(() => {
    setSelected(undefined)
    setCabinetId(undefined)
    setDragging(false)
    setClosing(false)
    setAnchored(false)
    setSource(undefined)
    defer()
  }, [defer])
  const back = useCallback(() => {
    if (expanded) setExpanded(false)
    else if (!dismiss.current?.()) setClosing(true)
  }, [expanded])
  useFocusEffect(
    useCallback(() => {
      if (!disc) return
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        back()
        return true
      })
      return () => listener.remove()
    }, [disc, back]),
  )
  return (
    <>
      <View
        onTouchStart={() => setTouch(true)}
        onTouchEnd={() => {
          setTouch(false)
          defer()
        }}
        onTouchCancel={() => {
          setTouch(false)
          defer()
        }}
        style={[styles.room, { backgroundColor: shelf.background }]}
      >
        {shelf.artwork ? (
          <View pointerEvents="none" style={[styles.layer, { opacity: 0.32 }]}>
            <Art uri={shelf.artwork} label="" />
          </View>
        ) : null}
        <View
          style={{
            height: Math.max(251, Math.min(278, width * 0.72)),
            overflow: 'hidden',
            borderRadius: 9,
            backgroundColor: '#180f15',
            borderWidth: 1,
            borderColor: '#604331',
          }}
        >
          <ShelfDepth />
          <Text style={[styles.label, { fontSize: 10, color: shelf.accent, marginTop: 6 }]}>{shelf.label}</Text>
          <View
            style={{
              position: 'absolute',
              bottom: 48,
              left: 0,
              right: 0,
              height: '35%',
              backgroundColor: '#633d28',
              transform: [{ perspective: 360 }, { rotateX: '54deg' }],
            }}
          >
            <Wood />
            {Array.from({ length: 12 }, (_, i) => (
              <View
                key={i}
                style={{
                  height: 8,
                  borderTopWidth: 1,
                  borderColor: '#38261f',
                  backgroundColor: i % 2 ? '#81563a66' : '#59382255',
                }}
              />
            ))}
          </View>
          <GestureDetector gesture={swipe}>
            <View
              ref={rack}
              collapsable={false}
              onLayout={(e) => {
                track.set(e.nativeEvent.layout.width)
              }}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
            >
              {!discs.length ? <Text style={styles.label}>暂无唱片</Text> : null}
              {discs.slice(first, position + radius + 1).map((item, n) => (
                <RackCase
                  key={item.id}
                  item={item}
                  slot={first + n}
                  width={w}
                  progress={progress}
                  active={first + n === position}
                  hidden={anchored && selected === item.id}
                  empty={absent(item)}
                  register={register(item)}
                  open={(node) => openFrom(node, item.id)}
                />
              ))}
            </View>
          </GestureDetector>
          <View
            style={{
              height: 9,
              backgroundColor: '#6d422b',
              borderTopColor: shelf.light,
              borderTopWidth: 1,
              borderBottomWidth: 3,
              borderBottomColor: '#341d13',
              ...shadow,
            }}
          />
          <View style={[styles.row, { height: 51 }]}>
            <Key text="‹" disabled={position === 0} press={() => move(-1)} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.label}>
                {current?.title}
              </Text>
              <Text style={{ textAlign: 'center', color: shelf.accent, fontSize: 10 }}>
                {current
                  ? position +
                    1 +
                    ' / ' +
                    discs.length +
                    '  ·  ' +
                    (current.owned === undefined ? '点击开盒' : current.owned ? '已拥有' : '未拥有')
                  : ''}
              </Text>
            </View>
            <Key text="›" disabled={position + 1 >= discs.length} press={() => move(1)} />
          </View>
        </View>
      </View>
      <FloatingDeck
        flight={deck.flight}
        drop={drop}
        dragging={dragging}
        inspection={
          disc && source ? (
            <Inspection
              empty={absent(disc)}
              key={disc.id}
              {...{ source, disc, dragging, drop, dismiss, reduced, closing, back, finish, setAnchored }}
              onDrag={(active) => {
                setDragging(active)
                if (active) setExpanded(true)
              }}
              play={
                disc.type === 'BADGE' && disc.image && !absent(disc)
                  ? (point) => {
                      setClosing(true)
                      setExpanded(true)
                      void deck.play(disc, point)
                    }
                  : undefined
              }
            />
          ) : null
        }
        browse={browse}
        transport={deck.transport}
        controls={hasMusic || deck.busy ? deck.controls : null}
        expanded={expanded}
        close={collapse}
        toggle={toggleDeck}
        mini={deck.mini}
        miniControl={deck.miniControl}
        miniTitle={deck.miniTitle}
      />

      <CabinetContext.Provider
        value={
          !preview && shelf.cabinet.length ? (
            <View style={{ backgroundColor: '#36211b', padding: 8, borderRadius: 9, overflow: 'hidden' }}>
              <Wood />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {shelf.cabinet.map((item) => (
                  <Pressable
                    key={item.id}
                    disabled={absent(item)}
                    accessibilityLabel={'打开 ' + item.title}
                    onPress={(e) => openFrom(e.currentTarget, item.id, true)}
                    style={{ width: '33.333%', padding: 5, borderBottomWidth: 5, borderBottomColor: '#764731' }}
                  >
                    <View
                      ref={register(item)}
                      collapsable={false}
                      style={{ opacity: anchored && cabinetId === item.id ? 0 : 1, aspectRatio: 1.13, ...shadow }}
                    >
                      <Lid disc={item} empty={absent(item)} />
                    </View>
                    <Text numberOfLines={1} style={[styles.label, { color: item.color }]}>
                      {item.title}
                    </Text>
                    <Text style={{ textAlign: 'center', fontSize: 10, color: brass }}>
                      {[item.hidden ? '隐藏款' : item.tier, item.owned ? '已拥有' : '未拥有', item.serial]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null
        }
      >
        {children}
      </CabinetContext.Provider>
    </>
  )
}

function DrawRack({ shelf, match, done }: { shelf: Shelf; match: Disc; done: () => void }) {
  const { width } = useWindowDimensions()
  const time = useSharedValue(0)
  const max = shelf.prizes.length - 1
  const target = shelf.prizes.indexOf(match)
  const { flip, extract } = shelf.timings
  const total = flip + extract
  const cursor = useDerivedValue(() => {
    const ms = time.value
    const seconds = ms / 1000
    const a = Math.min(1, ms / flip)
    const u = Math.max(0, Math.min(1, (ms - flip) / extract))
    const fade = u * u * (3 - 2 * u)
    const flutter = a * (1 - fade) * Math.sin(seconds * (16 + a * 19))
    const goal = target * (1 - Math.exp(-17 * seconds) * (1 - fade))
    return Math.max(0, Math.min(max, goal + flutter * Math.min(1.45, max)))
  })
  const [focus, setFocus] = useState(0)
  useAnimatedReaction(
    () => Math.round(cursor.value),
    (n, last) => {
      if (n !== last) scheduleOnRN(setFocus, n)
    },
  )
  const light = useAnimatedStyle(() => ({ opacity: 0.36 * Math.sin((Math.PI * time.value) / total) }))
  useEffect(() => {
    time.set(
      withTiming(total, { duration: total, easing: Ease.linear }, (finished) => {
        if (finished) scheduleOnRN(done)
      }),
    )
    return () => cancelAnimation(time)
  }, [done, time, total])
  return (
    <View
      pointerEvents="none"
      style={[
        styles.room,
        { height: 260, alignItems: 'center', justifyContent: 'center', backgroundColor: shelf.background },
      ]}
    >
      <ShelfDepth />
      <Reanimated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: match?.color ?? shelf.light }, light]}
      />
      {shelf.prizes.map((item, i) =>
        Math.abs(i - focus) <= 5 ? (
          <RackCase
            key={item.id}
            item={item}
            slot={i}
            width={Math.min(195, width * 0.47)}
            progress={cursor}
            active={false}
            hidden={false}
            empty={false}
            open={() => {}}
          />
        ) : null,
      )}
    </View>
  )
}
export function DiscAwards({
  draws,
  shelf,
  close,
  reduced,
}: {
  draws: AngelGiftDraw[]
  shelf: Shelf
  close: () => void
  reduced: boolean
}) {
  const [index, setIndex] = useState(0)
  const [skip, setSkip] = useState(reduced)
  const { width } = useWindowDimensions()
  const awardSize = Math.max(1, (width - 36) * 0.65)
  const current = draws[index]
  const [landed, setLanded] = useState<string>()
  const done = useCallback(() => setLanded(current.id), [current.id])
  const turning = !skip && shelf.prizes.length > 0 && landed !== current.id
  const match =
    (current.playbackPrizeId
      ? shelf.prizes.find((p) => p.id === current.playbackPrizeId || p.playbackPrizeId === current.playbackPrizeId)
      : undefined) ??
    (current.badge
      ? shelf.prizes.find((p) => p.badgeId === current.badge?.id)
      : shelf.prizes.find((p) => p.type === current.prizeType && p.title === current.prizeName))
  const disc: Disc = {
    id: current.id,
    title: current.prizeName,
    type: current.prizeType,
    image: current.badge?.imageUrl || undefined,
    badgeId: current.badge?.id,
    motion: current.badge?.motion || match?.motion,
    order: 0,
    color: match?.color || shelf.accent,
    background: match?.background,
    hidden: false,
    audioAvailable: false,
    playbackPrizeId: '',
  }
  return (
    <Modal transparent visible animationType="none" onRequestClose={close}>
      <ScrollView
        style={{ backgroundColor: '#140f12fa' }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 18, gap: 14 }}
      >
        <Text style={styles.label}>
          {current.campaignTitle} / {index + 1} · {draws.length}
        </Text>
        {turning ? (
          <DrawRack
            key={current.id}
            shelf={match ? shelf : { ...shelf, prizes: [...shelf.prizes, disc] }}
            match={match ?? disc}
            done={done}
          />
        ) : (
          <>
            {current.badge && !skip ? (
              <Case
                auto
                timing={shelf.timings}
                rarity={current.animationRarity}
                key={disc.id}
                disc={disc}
                reduced={reduced}
              />
            ) : current.badge ? (
              <View style={{ width: awardSize, aspectRatio: 1, alignSelf: 'center' }}>
                <Medal disc={disc} size={awardSize} active={!reduced} />
              </View>
            ) : null}
            <Text style={styles.title}>{current.prizeName}</Text>
            <Text style={styles.label}>
              {current.isNewBadge
                ? '新勋章已加入收藏'
                : current.isDuplicate
                  ? '重复勋章 × ' + current.duplicateQuantity
                  : current.rewardAmount != null
                    ? '挂号费 +' + current.rewardAmount
                    : current.resultType}
            </Text>
          </>
        )}
        {draws.length > 1 ? (
          <View style={styles.row}>
            {draws.map((item, i) => (
              <Key key={item.id} text={String(i + 1)} disabled={i === index} press={() => setIndex(i)} />
            ))}
          </View>
        ) : null}
        {!skip ? <Key text="跳过动画" press={() => setSkip(true)} /> : null}
        {skip && draws.length > 1
          ? draws.map((item) => (
              <Text key={item.id} style={styles.label}>
                {item.prizeName} {item.rewardAmount != null ? '+' + item.rewardAmount : ''}
              </Text>
            ))
          : null}
        <Key text="收起" press={close} />
      </ScrollView>
    </Modal>
  )
}
