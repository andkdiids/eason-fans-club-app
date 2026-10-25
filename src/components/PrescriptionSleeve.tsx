import { useEffect, useMemo, useRef, useState } from 'react'
import { Image, View } from 'react-native'
import { prescriptionArtworkSpec, prescriptionArtworkCacheKey, exportPrescriptionPng } from '@/src/lib/prescription-export'
import type { PrescriptionLayout, PrescriptionVisualSpec } from '@/src/lib/prescription-visual-spec'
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
  avatarUrl?: string | null
}>

export function PrescriptionSleeve({ draw, width, height, forcedLayout, spec: suppliedSpec, uid, avatarUrl }: Props) {
  const [uri, setUri] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const identity = useMemo<PrescriptionArtworkIdentity>(() => ({ uid, avatarUrl }), [avatarUrl, uid])
  const layout = suppliedSpec?.layout || forcedLayout
  const cacheKey = prescriptionArtworkCacheKey(draw, layout, identity)
  const inputRef = useRef({ draw, layout, identity })
  const visual = suppliedSpec || prescriptionArtworkSpec(draw, forcedLayout)

  useEffect(() => {
    inputRef.current = { draw, layout, identity }
  }, [draw, identity, layout])

  useEffect(() => {
    let mounted = true
    setUri(null)
    setFailed(false)
    const input = inputRef.current
    void exportPrescriptionPng(input.draw, input.layout, input.identity).then((image) => {
      if (mounted) setUri(image.uri)
    }).catch(() => {
      if (mounted) setFailed(true)
    })
    return () => { mounted = false }
  }, [cacheKey])

  return (
    <View
      accessibilityLabel={'每日处方唱片封套：' + (draw.lyric?.songTitle || '今日处方')}
      style={{ width, height, overflow: 'hidden', backgroundColor: visual.palette.paper, alignItems: 'center', justifyContent: 'center' }}
    >
      {uri && !failed
        ? <Image
            accessibilityLabel={(draw.lyric?.songTitle || '每日处方') + '处方图片'}
            resizeMode="contain"
            source={{ uri }}
            style={{ width: '100%', height: '100%' }}
          />
        : <View style={{ width: '100%', height: '100%', backgroundColor: visual.palette.paper }} />}
    </View>
  )
}

export function PrescriptionThumbnail(props: Omit<Props, 'detail'>) {
  return <PrescriptionSleeve {...props} detail={false} />
}

export function PrescriptionArtwork(props: Omit<Props, 'detail'>) {
  return <PrescriptionSleeve {...props} detail />
}
