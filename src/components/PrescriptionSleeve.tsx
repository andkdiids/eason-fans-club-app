import React, { Component, memo, useEffect, useMemo, useState, type ErrorInfo, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Canvas, Group, Picture } from '@shopify/react-native-skia'
import { prescriptionArtworkSpec, prescriptionArtworkCacheKey, acquirePrescriptionArtwork, reportDailyPrescriptionRenderFailure } from '@/src/lib/prescription-export'
import { acquirePrescriptionAvatar } from '@/src/lib/prescription-avatar'
import type { PrescriptionLayout, PrescriptionVisualSpec } from '@/src/lib/prescription-visual-spec'
import { PRESCRIPTION_DESIGN_CANVAS } from '@/src/lib/prescription-design'
import type { PrescriptionDraw } from '@/src/types/phase5'
import type { PrescriptionArtworkIdentity } from '@/src/lib/prescription-artwork-identity'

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

function BasicPrescriptionArtwork({ draw, width, height, spec, onRetry }: { draw: PrescriptionDraw; width: number; height: number; spec: PrescriptionVisualSpec; onRetry: () => void }) {
  // A renderer failure must be recoverable and visible, never a second artwork
  // template which can silently replace the canonical exported composition.
  return <Pressable accessibilityRole="button" accessibilityLabel="处方预览暂不可用，点击重新加载" onPress={onRetry} style={{ width, height, padding: 12, gap: 10, backgroundColor: spec.palette.paper, alignItems: 'center', justifyContent: 'center' }}>
    <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: spec.palette.ink, fontSize: 16, fontWeight: '700' }}>{draw.lyric?.songTitle || '今日处方'}</Text>
    <Text style={{ color: spec.palette.ink, fontSize: 12, textAlign: 'center' }}>预览暂不可用，轻触重新加载</Text>
  </Pressable>
}

export function PrescriptionSleeve({ draw, width, height, forcedLayout, spec: suppliedSpec, uid, nickname, avatarUrl }: Props) {
  const [pictureState, setPictureState] = useState<{ key: string; picture: ReturnType<typeof acquirePrescriptionArtwork>['value']['picture'] } | null>(null)
  const [retry, setRetry] = useState(0)
  const identity = useMemo<PrescriptionArtworkIdentity>(() => ({ uid, nickname, avatarUrl }), [avatarUrl, nickname, uid])
  const layout = forcedLayout
  const cacheKey = prescriptionArtworkCacheKey(draw, layout, identity) + (suppliedSpec ? JSON.stringify(suppliedSpec) : '')
  const input = useMemo(() => ({ draw, layout, identity, spec: suppliedSpec }), [draw, identity, layout, suppliedSpec])
  const pictureKey = cacheKey + ':' + retry
  const picture = pictureState?.key === pictureKey ? pictureState.picture : null
  const visual = suppliedSpec || prescriptionArtworkSpec(draw, forcedLayout)
  const designScale = Math.min(width / PRESCRIPTION_DESIGN_CANVAS.width, height / PRESCRIPTION_DESIGN_CANVAS.height)

  useEffect(() => {
    let mounted = true
    let lease: ReturnType<typeof acquirePrescriptionArtwork> | null = null

    try {
      lease = acquirePrescriptionArtwork(input.draw, input.layout, input.identity, input.spec)
      if (mounted) setPictureState({ key: pictureKey, picture: lease.value.picture })
    } catch (error) {
      const stage = error instanceof Error && 'stage' in error ? error.stage as Parameters<typeof reportDailyPrescriptionRenderFailure>[0] : 'UNKNOWN_RENDER_FAILURE'
      reportDailyPrescriptionRenderFailure(stage, error)
    }

    if (input.identity.avatarUrl) void acquirePrescriptionAvatar(input.identity.avatarUrl).then((avatar) => {
      if (!avatar) return
      if (!mounted) { avatar.release(); return }
      try {
        const withAvatar = acquirePrescriptionArtwork(input.draw, input.layout, input.identity, input.spec, avatar)
        const previous = lease
        lease = withAvatar
        setPictureState({ key: pictureKey, picture: withAvatar.value.picture })
        previous?.release()
      } catch (error) {
        const stage = error instanceof Error && 'stage' in error ? error.stage as Parameters<typeof reportDailyPrescriptionRenderFailure>[0] : 'UNKNOWN_RENDER_FAILURE'
        reportDailyPrescriptionRenderFailure(stage, error)
      }
    })
    return () => {
      mounted = false
      lease?.release()
    }
  }, [cacheKey, pictureKey, input])

  const fallback = <BasicPrescriptionArtwork draw={draw} width={width} height={height} spec={visual} onRetry={() => setRetry((value) => value + 1)} />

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
    </View>
  )
}

const MemoizedPrescriptionSleeve = memo(PrescriptionSleeve)

export function PrescriptionThumbnail(props: Omit<Props, 'detail'>) {
  return <MemoizedPrescriptionSleeve {...props} detail={false} />
}

export function PrescriptionArtwork(props: Omit<Props, 'detail'>) {
  return <MemoizedPrescriptionSleeve {...props} detail />
}
