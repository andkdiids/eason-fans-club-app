import React, { Component, useEffect, useMemo, useState, type ErrorInfo, type ReactNode } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import { Canvas, Group, Picture } from '@shopify/react-native-skia'
import { prescriptionArtworkSpec, prescriptionArtworkCacheKey, recordPrescriptionArtwork, reportDailyPrescriptionRenderFailure } from '@/src/lib/prescription-export'
import type { PrescriptionLayout, PrescriptionVisualSpec } from '@/src/lib/prescription-visual-spec'
import { PRESCRIPTION_DESIGN_CANVAS } from '@/src/lib/prescription-design'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { prescriptionArtworkUid, type PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'
import { resolveMediaUrl } from '@/src/lib/media-url'

type Props = Readonly<{
  draw: PrescriptionDraw
  width: number
  height: number
  detail?: boolean
  forcedLayout?: PrescriptionLayout
  spec?: PrescriptionVisualSpec
  uid?: number | null
  nickname?: string | null
  avatarUrl?: string | null
}>

type CanvasBoundaryProps = Readonly<{
  children: ReactNode
  fallback: ReactNode
}>

class PrescriptionCanvasBoundary extends Component<CanvasBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    reportDailyPrescriptionRenderFailure('CANVAS_DRAW_FAILED', error)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function BasicPrescriptionArtwork({ draw, width, height, spec, identity, onRetry }: { draw: PrescriptionDraw; width: number; height: number; spec: PrescriptionVisualSpec; identity: PrescriptionArtworkIdentity; onRetry: () => void }) {
  const scale = Math.min(width / PRESCRIPTION_DESIGN_CANVAS.width, height / PRESCRIPTION_DESIGN_CANVAS.height)
  const titleSize = Math.max(1, 98 * scale)
  const quoteSize = Math.max(1, 40 * scale)
  const rewardSize = Math.max(1, 28 * scale)
  const artworkWidth = PRESCRIPTION_DESIGN_CANVAS.width * scale
  const artworkHeight = PRESCRIPTION_DESIGN_CANVAS.height * scale
  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center', backgroundColor: spec.palette.background, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="处方基础预览，点击重试绘制" onPress={onRetry} style={{ width: artworkWidth, height: artworkHeight, overflow: 'hidden', backgroundColor: spec.palette.background, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', top: '21%', width: '100%', height: '13%', backgroundColor: spec.palette.secondary }} />
      <View style={{ position: 'absolute', right: '-28%', top: '36%', width: '70%', aspectRatio: 1, borderRadius: 999, backgroundColor: '#202226', borderWidth: 5 * scale, borderColor: '#60636A' }} />
      <View style={{ position: 'absolute', left: '7.2%', top: '6.5%', width: '79.6%', height: '82.7%', backgroundColor: spec.palette.paper, alignItems: 'center' }}>
        <Text allowFontScaling={false} numberOfLines={1} style={{ position: 'absolute', left: '9.5%', top: '10%', color: spec.palette.ink, fontSize: Math.max(1, 27 * scale), fontWeight: '800' }}>私家E院 ECFC</Text>
        <View style={{ position: 'absolute', right: '1.4%', top: '7.4%', width: '16%', alignItems: 'flex-end' }}>
          {identity.nickname?.trim() ? <Text allowFontScaling={false} numberOfLines={1} ellipsizeMode="tail" style={{ maxWidth: '100%', color: spec.palette.ink, fontSize: Math.max(1, 17 * scale), fontWeight: '700' }}>{identity.nickname.trim()}</Text> : null}
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ maxWidth: '100%', color: spec.palette.ink, fontSize: Math.max(1, 15 * scale), fontWeight: '700' }}>{prescriptionArtworkUid(identity.uid)}</Text>
        </View>
        <Text allowFontScaling={false} numberOfLines={2} style={{ position: 'absolute', top: '31%', width: '82%', color: spec.palette.ink, fontSize: titleSize, fontWeight: '800', textAlign: 'center' }}>{draw.lyric?.songTitle || '今日处方'}</Text>
        <Text allowFontScaling={false} numberOfLines={4} style={{ position: 'absolute', top: '47%', width: '84%', color: spec.palette.ink, fontSize: quoteSize, textAlign: 'center' }}>「{draw.lyric?.text || ''}」</Text>
        <View style={{ position: 'absolute', top: '82%', width: 110 * scale, height: Math.max(2, 7 * scale), backgroundColor: spec.palette.accent }} />
        <Text allowFontScaling={false} numberOfLines={1} style={{ position: 'absolute', top: '85%', color: spec.palette.ink, fontSize: rewardSize, fontWeight: '800' }}>挂号费 +{draw.points}</Text>
        <Text allowFontScaling={false} numberOfLines={1} style={{ position: 'absolute', right: '10%', bottom: '6%', color: spec.palette.ink, fontSize: Math.max(1, 24 * scale) }}>{draw.dateKey.replaceAll('-', '.')}</Text>
      </View>
      </Pressable>
    </View>
  )
}

export function PrescriptionSleeve({ draw, width, height, forcedLayout, spec: suppliedSpec, uid, nickname, avatarUrl }: Props) {
  const [pictureState, setPictureState] = useState<{ key: string; picture: ReturnType<typeof recordPrescriptionArtwork>['picture'] } | null>(null)
  const [retry, setRetry] = useState(0)
  const [avatarFailedUri, setAvatarFailedUri] = useState<string | null>(null)
  const identity = useMemo<PrescriptionArtworkIdentity>(() => ({ uid, nickname, avatarUrl }), [avatarUrl, nickname, uid])
  const layout = suppliedSpec?.layout || forcedLayout
  const cacheKey = prescriptionArtworkCacheKey(draw, layout, identity)
  const input = useMemo(() => ({ draw, layout, identity }), [draw, identity, layout])
  const pictureKey = cacheKey + ':' + retry
  const picture = pictureState?.key === pictureKey ? pictureState.picture : null
  const visual = suppliedSpec || prescriptionArtworkSpec(draw, forcedLayout)
  const designScale = Math.min(width / PRESCRIPTION_DESIGN_CANVAS.width, height / PRESCRIPTION_DESIGN_CANVAS.height)
  const avatarUri = resolveMediaUrl(avatarUrl)
  const showAvatar = Boolean(avatarUri && avatarFailedUri !== avatarUri)

  useEffect(() => {
    let mounted = true
    let recorded: ReturnType<typeof recordPrescriptionArtwork>['picture'] | null = null

    try {
      const artwork = recordPrescriptionArtwork(input.draw, input.layout, input.identity)
      recorded = artwork.picture
      if (mounted) setPictureState({ key: pictureKey, picture: artwork.picture })
    } catch (error) {
      const stage = error instanceof Error && 'stage' in error ? error.stage as Parameters<typeof reportDailyPrescriptionRenderFailure>[0] : 'UNKNOWN_RENDER_FAILURE'
      reportDailyPrescriptionRenderFailure(stage, error)
    }
    return () => {
      mounted = false
      recorded?.dispose()
    }
  }, [cacheKey, pictureKey, input])

  const fallback = <BasicPrescriptionArtwork draw={draw} width={width} height={height} spec={visual} identity={identity} onRetry={() => setRetry((value) => value + 1)} />

  return (
    <View
      accessibilityLabel={'每日处方唱片封套：' + (draw.lyric?.songTitle || '今日处方')}
      style={{ width, height, overflow: 'hidden', backgroundColor: visual.palette.paper, alignItems: 'center', justifyContent: 'center' }}
    >
      {picture ? (
        <PrescriptionCanvasBoundary key={pictureKey} fallback={fallback}>
          <Canvas style={{ width: PRESCRIPTION_DESIGN_CANVAS.width * designScale, height: PRESCRIPTION_DESIGN_CANVAS.height * designScale }} opaque>
            <Group transform={[{ scale: designScale }]}>
              <Picture picture={picture} />
            </Group>
          </Canvas>
        </PrescriptionCanvasBoundary>
      ) : fallback}
      {picture && avatarUri && showAvatar ? (
        <Image
          accessibilityLabel="处方用户头像"
          source={{ uri: avatarUri }}
          resizeMode="cover"
          onError={() => setAvatarFailedUri(avatarUri)}
          style={{
            position: 'absolute',
            left: (width - PRESCRIPTION_DESIGN_CANVAS.width * designScale) / 2 + (PRESCRIPTION_DESIGN_CANVAS.header.avatarX - PRESCRIPTION_DESIGN_CANVAS.header.avatarRadius) * designScale,
            top: (height - PRESCRIPTION_DESIGN_CANVAS.height * designScale) / 2 + (PRESCRIPTION_DESIGN_CANVAS.header.avatarY - PRESCRIPTION_DESIGN_CANVAS.header.avatarRadius) * designScale,
            width: PRESCRIPTION_DESIGN_CANVAS.header.avatarRadius * 2 * designScale,
            height: PRESCRIPTION_DESIGN_CANVAS.header.avatarRadius * 2 * designScale,
            borderRadius: 999,
            borderWidth: Math.max(1, 4 * designScale),
            borderColor: '#F4EBD4',
          }}
        />
      ) : null}
    </View>
  )
}

export function PrescriptionThumbnail(props: Omit<Props, 'detail'>) {
  return <PrescriptionSleeve {...props} detail={false} />
}

export function PrescriptionArtwork(props: Omit<Props, 'detail'>) {
  return <PrescriptionSleeve {...props} detail />
}
