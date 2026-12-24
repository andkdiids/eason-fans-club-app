import type { AngelGiftDraw } from '@/src/types/angel-gift'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import {
  Animated,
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
import { getRecordingPermissionsAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { useFocusEffect } from 'expo-router'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { apiClient } from '@/src/api/client'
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
    backgroundColor: '#282326',
    padding: 10,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#93765d',
    gap: 6,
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
    backgroundColor: '#553633',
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
  return src && /^https:\/\//.test(src) && failed !== src ? (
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
              stopOpacity={(foil ? [0.45, 0.04, 0.42, 0.05, 0.25, 0.5] : [0.42, 0.01, 0.16, 0.01, 0.03, 0.22])[i]}
            />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#shine)" />
    </Svg>
  )
})
const Medal = memo(function Medal({ disc, active }: { disc: Disc; active: boolean }) {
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
  return id && motion?.id === id ? (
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
const Lid = memo(function Lid({ disc }: { disc: Disc }) {
  return (
    <View style={[styles.cover, { borderLeftWidth: 12, borderLeftColor: '#24191c' }]}>
      <View style={styles.layer}>
        {disc.background ? (
          <Art uri={disc.background} label={disc.title} />
        ) : (
          <View
            style={{
              height: '82%',
              aspectRatio: 1,
              overflow: 'hidden',
              borderRadius: 200,
              backgroundColor: '#876e58',
              borderWidth: 2,
              borderColor: disc.color,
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
      <Glaze />
      <View style={{ position: 'absolute', bottom: 0, width: '100%', backgroundColor: '#160d11c9', padding: 3 }}>
        <Text style={styles.label} numberOfLines={1}>
          {disc.album || disc.title}
        </Text>
      </View>
    </View>
  )
})
type Clip = NonNullable<ReturnType<typeof parseClip>>
type Source = { uri: string; headers: Record<string, string> }
function applyDeckVolume(player: ReturnType<typeof useAudioPlayer>, level: number) {
  player.volume = level / 10
}
function Transport({
  clip,
  source,
  visible,
  volume,
  paused,
  finish,
}: {
  clip: Clip
  source: Source
  visible: boolean
  volume: number
  paused: boolean
  finish: (failure: boolean) => void
}) {
  const player = useAudioPlayer(source, { updateInterval: 250 })
  const status = useAudioPlayerStatus(player)
  const [bars] = useState(() => Array.from({ length: 20 }, () => new Animated.Value(0.04)))
  const [sampling, setSampling] = useState(false)
  useEffect(() => {
    let disposed = false
    let detach: (() => void) | undefined
    setSampling(false)
    if (!visible || !status.playing || !player.isAudioSamplingSupported) return
    void getRecordingPermissionsAsync()
      .then(({ granted }) => {
        if (disposed || !granted) return
        let last = 0
        const subscription = player.addListener('audioSampleUpdate', (sample) => {
          const frames = sample.channels[0]?.frames
          const now = Date.now()
          if (disposed || !frames?.length || now - last < 66) return
          last = now
          bars.forEach((bar, i) => {
            const start = Math.floor((i * frames.length) / bars.length)
            const end = Math.floor(((i + 1) * frames.length) / bars.length)
            let peak = 0
            for (let j = start; j < end; j++) peak = Math.max(peak, Math.abs(frames[j]))
            bar.setValue(Math.max(0.04, Math.min(1, peak)))
          })
        })
        detach = () => {
          subscription.remove()
          player.setAudioSamplingEnabled(false)
        }
        player.setAudioSamplingEnabled(true)
        setSampling(true)
      })
      .catch(() => {
        if (!disposed) setSampling(false)
      })
    return () => {
      disposed = true
      detach?.()
    }
  }, [player, visible, status.playing, bars])
  useEffect(() => {
    applyDeckVolume(player, volume)
  }, [player, volume])
  useEffect(() => {
    if (Date.now() >= clip.expiresAtMs) {
      finish(false)
      return
    }
    if (paused) player.pause()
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
      {sampling
        ? bars.map((bar, i) => (
            <Animated.View
              key={i}
              style={{ backgroundColor: '#e8b276', width: 3, height: 24, transform: [{ scaleY: bar }] }}
            />
          ))
        : null}
    </View>
  ) : null
}
function useDeck(campaignId: string, visible: boolean) {
  const generation = useRef(0)
  const [session, setSession] = useState<{ clip: Clip; source: Source; id: number } | null>(null)
  const [volume, setVolume] = useState(7)
  const [loaded, setLoaded] = useState<Disc>()
  const [paused, setPaused] = useState(false)
  const [message, setMessage] = useState('')
  const stop = useCallback((failed = false) => {
    generation.current++
    setLoaded(undefined)
    setSession(null)
    setPaused(false)
    setMessage(failed ? '播放失败，请重新放入唱片' : '')
  }, [])
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener('change', (state) => {
        if (state !== 'active') stop()
      })
      return () => {
        sub.remove()
        stop()
      }
    }, [stop]),
  )
  const id = session?.id
  const finish = useCallback(
    (failed: boolean) => {
      if (id === generation.current) stop(failed)
    },
    [id, stop],
  )
  async function play(disc: Disc) {
    stop()
    setLoaded(disc)
    const request = generation.current
    setMessage('正在读取试听片段…')
    try {
      if (!disc.audioAvailable || !env.apiBaseUrl) throw Error()
      const origin = new URL(env.apiBaseUrl).origin
      const response = await apiClient.post<unknown>(
        '/api/angel-gift/cd-preview',
        { campaignId, prizeId: disc.playbackPrizeId },
        { authenticated: true, headers: { Origin: origin } },
      )
      if (request !== generation.current || AppState.currentState !== 'active') return
      const clip = parseClip(response, Date.now()),
        token = apiClient.getAccessToken()
      if (!clip || !token) throw Error()
      setSession({
        clip,
        id: request,
        source: {
          uri: origin + clip.streamPath,
          headers: { ...apiClient.getProtectedMediaHeaders(), Authorization: 'Bearer ' + token },
        },
      })
      setMessage('')
    } catch {
      if (generation.current === request) {
        stop()
        setMessage('试听暂不可用，请稍后再试')
      }
    }
  }
  return {
    play,
    loaded,
    busy: !!session || !!message,
    transport: session ? (
      <Transport
        visible={visible}
        volume={volume}
        key={id}
        clip={session.clip}
        source={session.source}
        paused={paused}
        finish={finish}
      />
    ) : null,
    controls: (
      <View style={styles.deck}>
        <Text style={[styles.label, { textAlign: 'left', fontWeight: '700' }]}>唱片机</Text>
        <View
          style={{
            borderColor: '#83684e',
            borderWidth: 1,
            borderRadius: 6,
            backgroundColor: '#19151b',
            alignItems: 'center',
            padding: 10,
            gap: 6,
          }}
        >
          <View
            style={{
              overflow: 'hidden',
              width: 54,
              height: 54,
              borderRadius: 27,
              borderWidth: 2,
              borderColor: '#c3986c',
              backgroundColor: '#554438',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {loaded ? <Art uri={loaded.image} label={loaded.title} /> : null}
            <Glaze foil />
            <View style={styles.ring} />
            <View style={styles.hole} />
          </View>
          <Text style={styles.label}>
            {session ? session.clip.artist + ' · ' + session.clip.title : message || '将唱片拖到这里试听'}
          </Text>
        </View>
        <View style={styles.row}>
          <Key text={paused ? '继续' : '暂停'} disabled={!session} press={() => setPaused((p) => !p)} />
          <Key text="取出唱片" press={() => stop()} />
        </View>
        <View style={styles.row}>
          <Key text="音量 −" disabled={!volume} press={() => setVolume((v) => Math.max(0, v - 1))} />
          <Text style={styles.label}>{volume * 10}%</Text>
          <Key text="音量 +" disabled={volume === 10} press={() => setVolume((v) => Math.min(10, v + 1))} />
        </View>
      </View>
    ),
  }
}
function Case({
  disc,
  reduced,
  drop,
  play,
  auto = false,
  timing,
  rarity,
}: {
  disc: Disc
  reduced: boolean
  drop?: React.RefObject<View | null>
  play?: () => void
  auto?: boolean
  timing?: Shelf['timings']
  rarity?: string
}) {
  const { width, height } = useWindowDimensions()
  const size = Math.min(216, width * 0.48, height * 0.4)
  const [hinge] = useState(() => new Animated.Value(reduced ? 1 : 0))
  const [morph] = useState(() => new Animated.Value(reduced && auto ? 1 : 0))
  const [badge, setBadge] = useState(auto)
  const [offset] = useState(() => new Animated.ValueXY())
  const [entrance] = useState(() => new Animated.Value(timing && !reduced ? 0 : 1))
  const [complete, setComplete] = useState(reduced)
  const morphStarted = useRef(Boolean(reduced && auto))
  const [ready, setReady] = useState(reduced)
  useEffect(() => {
    const open = Animated.timing(hinge, {
      toValue: 1,
      duration: reduced ? 0 : timing ? timing.open + timing.launch : 1140,
      useNativeDriver: true,
    })
    const tier = rarity === 'gold' || rarity === 'blue' || rarity === 'purple' ? rarity : 'white'
    const a =
      timing && !reduced
        ? Animated.sequence([
            Animated.timing(entrance, { toValue: 0.5, duration: timing.flip, useNativeDriver: true }),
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
  }, [hinge, reduced, entrance, timing, rarity])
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
  const drag = PanResponder.create({
    onStartShouldSetPanResponder: () => ready && (!!play || disc.type === 'BADGE'),
    onMoveShouldSetPanResponder: (_, g) => !!play && ready && !badge && Math.hypot(g.dx, g.dy) > 5,
    onPanResponderMove: (_, g) => {
      if (play && !badge) offset.setValue({ x: g.dx, y: g.dy })
    },
    onPanResponderTerminate: () => offset.setValue({ x: 0, y: 0 }),
    onPanResponderRelease: (_, g) => {
      if (Math.hypot(g.dx, g.dy) < 6) {
        offset.setValue({ x: 0, y: 0 })
        if (disc.type === 'BADGE') setBadge((v) => !v)
        return
      }
      if (badge || !play) return
      const { moveX, moveY } = g
      offset.setValue({ x: 0, y: 0 })
      drop?.current?.measureInWindow((x, y, w, h) => {
        if (drop.current && moveX >= x && moveX <= x + w && moveY >= y && moveY <= y + h) play?.()
      })
    },
  })
  const lift = hinge.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 0, -12] })
  const rise = morph.interpolate({ inputRange: [0, 1], outputRange: [0, -18] })
  const scale = morph.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1.22, 1.2 / 0.76] })
  const fade = morph.interpolate({ inputRange: [0, 0.38, 0.82, 1], outputRange: [1, 1, 0, 0] })
  return (
    <>
      <Animated.View
        style={{
          transform: [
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
      >
        <Animated.View
          style={{
            opacity: fade,
            transform: [{ scale: hinge.interpolate({ inputRange: [0, 1], outputRange: [0.64, 1] }) }],
          }}
        >
          <View style={[styles.tray, { width: size, height: size / 1.13 }]}>
            <View
              style={{
                width: size * 0.81,
                height: size * 0.81,
                borderRadius: size,
                borderColor: '#554e50',
                borderWidth: 4,
                backgroundColor: '#0e0a0b',
              }}
            />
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
        <Animated.View
          {...drag.panHandlers}
          style={{
            position: 'absolute',
            opacity: fade,
            transform: [...offset.getTranslateTransform(), { translateY: lift }, { translateY: rise }, { scale }],
          }}
        >
          <Plate disc={disc} size={size * 0.76} />
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size,
            height: size / 1.13,
            transformOrigin: 'left center',
            opacity: hinge.interpolate({ inputRange: [0, 0.72, 1], outputRange: [1, 1, 0] }),
            transform: [
              { perspective: 850 },
              { rotateY: hinge.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-146deg'] }) },
            ],
          }}
        >
          <Lid disc={disc} />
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
              { translateY: lift },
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
            transform: [
              { translateY: lift },
              { translateY: rise },
              { scale: Animated.multiply(scale, 0.76 / 1.2) },
            ],
          }}
        >
          <Medal disc={disc} active={badge && complete && !reduced} />
        </Animated.View>
      </Animated.View>
      <View style={styles.row}>
        {disc.type === 'BADGE' ? (
          <Key
            text={badge ? '恢复圆形唱片' : '查看完整勋章'}
            disabled={!ready}
            press={() => {
              setComplete(false)
              setBadge(!badge)
            }}
          />
        ) : null}
        {play ? <Key text="放入 CD 机" press={play} disabled={!ready} /> : null}
      </View>
    </>
  )
}
export function DiscRoom({ campaignId, shelf, reduced }: { campaignId: string; shelf: Shelf; reduced: boolean }) {
  const [cabinet, setCabinet] = useState(false)
  const discs = cabinet ? shelf.cabinet : shelf.prizes
  const [selected, setSelected] = useState<string>()
  const disc = discs.find((d) => d.id === selected)
  const [expanded, setExpanded] = useState(false)
  const deck = useDeck(campaignId, expanded && !disc)
  const absent = (item: Disc) => item.playbackPrizeId === deck.loaded?.playbackPrizeId
  const drop = useRef<View>(null)
  const { width } = useWindowDimensions()
  const [index, setIndex] = useState(0)
  const hasMusic = discs.some((item) => item.audioAvailable)
  const position = Math.max(0, Math.min(discs.length - 1, index))
  const current = discs[position]
  const move = (delta: number) => setIndex(Math.max(0, Math.min(discs.length - 1, position + delta)))
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 24) move(g.dx < 0 ? 1 : -1)
    },
  })
  const w = Math.min(195, width * 0.47)
  const close = () => setSelected(undefined)
  return (
    <View style={[styles.room, { backgroundColor: shelf.background }]}>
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
        <Glaze />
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
          {Array.from({ length: 12 }, (_, i) => (
            <View
              key={i}
              style={{
                height: 8,
                borderTopWidth: 1,
                borderColor: '#38261f',
                backgroundColor: i % 2 ? '#81563a' : '#593822',
              }}
            />
          ))}
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} {...swipe.panHandlers}>
          {!discs.length ? <Text style={styles.label}>暂无唱片</Text> : null}
          {[3, 2, 1, 0].map((i) => {
            const item = discs[position + i]
            if (!item) return null
            return (
              <Pressable
                key={item.id}
                disabled={i !== 0 || absent(item)}
                accessibilityRole="button"
                accessibilityLabel={'打开 ' + item.title}
                onPress={() => {
                  setExpanded(false)
                  setSelected(item.id)
                }}
                style={{
                  position: 'absolute',
                  width: w,
                  height: w / 1.13,
                  backgroundColor: '#473939',
                  borderRadius: 6,
                  ...shadow,
                  opacity: 1 - i * 0.13,
                  transform: [
                    { perspective: 640 },
                    { translateX: i * w * 0.215 },
                    { translateY: -i * 4 },
                    { rotateY: -3 - i * 19 + 'deg' },
                  ],
                }}
              >
                {absent(item) ? (
                  <View
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#352827',
                      borderWidth: 2,
                      borderColor: '#cdb79f',
                    }}
                  >
                    <View
                      style={{
                        width: w * 0.74,
                        height: w * 0.74,
                        borderRadius: w,
                        borderWidth: 3,
                        borderColor: '#b29b8488',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={styles.label}>试听中</Text>
                    </View>
                    <Glaze />
                  </View>
                ) : (
                  <Lid disc={item} />
                )}
              </Pressable>
            )
          })}
        </View>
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
      <View>{deck.transport}</View>
      {!disc && expanded ? deck.controls : null}
      <View style={styles.row}>
        <Key
          text={cabinet ? '本期唱片池' : '收藏柜'}
          press={() => {
            setIndex(0)
            setCabinet(!cabinet)
          }}
        />
        {hasMusic || deck.busy ? (
          <Key text={expanded ? '收起 CD 机' : 'CD 机'} press={() => setExpanded(!expanded)} />
        ) : null}
      </View>
      {disc ? (
        <Modal transparent visible animationType="none" onRequestClose={close}>
          <ScrollView
            style={{ backgroundColor: '#130e12f7' }}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 22, gap: 12 }}
          >
            <Text style={styles.title}>{disc.title}</Text>
            <Text style={[styles.label, { color: disc.color }]}>
              {[
                disc.album,
                disc.song,
                disc.owned === undefined ? '' : disc.owned ? '已拥有' : '未拥有',
                disc.probability != null ? disc.probability + '%' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Case
              key={disc.id}
              disc={disc}
              reduced={reduced}
              drop={drop}
              play={
                disc.audioAvailable
                  ? () => {
                      close()
                      setExpanded(true)
                      void deck.play(disc)
                    }
                  : undefined
              }
            />
            {disc.description ? <Text style={styles.label}>{disc.description}</Text> : null}
            {hasMusic || deck.busy ? (
              <View ref={drop} collapsable={false}>
                {deck.controls}
              </View>
            ) : null}
            <Key text="收起唱片" press={close} />
          </ScrollView>
        </Modal>
      ) : null}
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
  const current = draws[index]
  const match = current.badge ? shelf.prizes.find((p) => p.badgeId === current.badge?.id) : undefined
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
          <View style={{ width: '65%', aspectRatio: 1, alignSelf: 'center' }}>
            <Medal disc={disc} active={!reduced} />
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
