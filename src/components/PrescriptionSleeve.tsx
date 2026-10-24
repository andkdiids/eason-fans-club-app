import { Text, View } from 'react-native'
import { Avatar } from '@/src/components/Avatar'
import { resolvePrescriptionVisual, type PrescriptionLayout, type PrescriptionVisualSpec } from '@/src/lib/prescription-visual-spec'
import { prescriptionArtworkUid } from '@/src/lib/prescription-artwork-identity'
import type { PrescriptionDraw } from '@/src/types/phase5'

type Props = Readonly<{
  draw: PrescriptionDraw
  width: number
  height: number
  detail?: boolean
  forcedLayout?: PrescriptionLayout
  spec?: PrescriptionVisualSpec
  uid?: number | null
  avatarUrl?: string | null
  onAvatarReady?: () => void
}>

function VinylDisc({ size, accent }: { size: number; accent: string }) {
  return <View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: '#202226', borderWidth: Math.max(1, size * 0.012), borderColor: '#55575A', alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', width: size * 0.84, height: size * 0.84, borderRadius: size, borderWidth: Math.max(1, size * 0.009), borderColor: '#47494C' }} />
    <View style={{ position: 'absolute', width: size * 0.67, height: size * 0.67, borderRadius: size, borderWidth: Math.max(1, size * 0.008), borderColor: '#3E4043' }} />
    <View style={{ width: size * 0.28, height: size * 0.28, borderRadius: size, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size * 0.045, height: size * 0.045, borderRadius: size, backgroundColor: '#202226' }} />
    </View>
  </View>
}

export function PrescriptionSleeve({ draw, width, height, detail = false, forcedLayout, spec: suppliedSpec, uid, avatarUrl, onAvatarReady }: Props) {
  const lyric = draw.lyric
  const spec = suppliedSpec || resolvePrescriptionVisual({
    dateKey: draw.dateKey,
    prescriptionId: draw.id,
    songId: lyric?.id,
    songTitle: lyric?.songTitle,
  }, forcedLayout)
  const { palette, layout } = spec
  const scale = width / 300
  const discSize = height * (detail ? 0.56 : 0.54)
  const showDisc = true
  const paperWidth = width * (layout === 'B' ? 0.72 : 0.79)
  const paperLeft = width * (layout === 'B' ? 0.045 : 0.075)
  const titleAlign = layout === 'B' || layout === 'E' ? 'left' : 'center'
  const titleTop = height * 0.22
  const titleHeight = height * 0.19
  const titleSize = Math.max(detail ? 22 : 11, width * (layout === 'C' ? 0.14 : 0.115))
  const lyricText = draw.lyric?.text?.trim()
  const avatarSize = Math.max(14, width * 0.085)

  return <View accessibilityLabel={`每日处方唱片封套：${draw.lyric?.songTitle || '今日处方'}`} style={{ width, height, overflow: 'hidden', backgroundColor: palette.background }}>
    <View style={{ position: 'absolute', left: -width * 0.08, top: height * 0.16, width: width * 1.2, height: height * (layout === 'F' ? 0.035 : 0.09), backgroundColor: palette.secondary, transform: [{ rotate: `${spec.paperRotation * 0.45}deg` }] }} />
    {spec.stripeVariant % 2 === 0 ? <View style={{ position: 'absolute', right: width * 0.06, top: height * 0.055, width: width * 0.12, height: height * 0.88, backgroundColor: palette.accent, opacity: 0.9 }} /> : null}
    {showDisc ? <View style={{ position: 'absolute', left: width * spec.vinylX - discSize / 2, top: height * spec.vinylY - discSize / 2, zIndex: 1 }}><VinylDisc size={discSize} accent={palette.accent} /></View> : null}
    <View style={{ position: 'absolute', left: paperLeft, top: height * 0.07, width: paperWidth, height: height * 0.86, paddingHorizontal: width * 0.075, paddingTop: height * 0.055, backgroundColor: palette.paper, transform: [{ rotate: `${spec.paperRotation}deg` }], zIndex: 2, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text numberOfLines={1} style={{ color: palette.ink, fontSize: Math.max(7, 10 * scale), fontWeight: '800', letterSpacing: 0.7 * scale }}>ECFC  /  DAILY RX</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Math.max(3, 5 * scale) }}>
          <Avatar uri={avatarUrl} label="ECFC" size={avatarSize} onImageReady={onAvatarReady} />
          <Text numberOfLines={1} style={{ color: palette.ink, fontSize: Math.max(6, 8 * scale), fontWeight: '700' }}>{prescriptionArtworkUid(uid)}</Text>
        </View>
      </View>
      {layout === 'E' ? <Text style={{ marginTop: height * 0.08, color: palette.accent, fontSize: Math.max(10, 22 * scale), fontWeight: '900' }}>SIDE A</Text> : null}
      <View style={{ position: 'absolute', left: width * 0.07, right: width * 0.07, top: titleTop, minHeight: titleHeight, justifyContent: 'center', alignItems: titleAlign === 'center' ? 'center' : 'flex-start' }}>
        <Text numberOfLines={detail ? 4 : 3} adjustsFontSizeToFit minimumFontScale={0.62} style={{ width: '100%', color: palette.ink, fontSize: titleSize, lineHeight: titleSize * 1.16, textAlign: titleAlign, fontWeight: '900', letterSpacing: layout === 'C' ? 0.3 * scale : 0 }}>
          {lyric?.songTitle || '今日处方'}
        </Text>
      </View>
      {lyricText ? <Text numberOfLines={detail ? 4 : 3} adjustsFontSizeToFit minimumFontScale={0.62} style={{ position: 'absolute', left: width * 0.075, right: width * 0.075, top: height * 0.42, height: height * 0.21, overflow: 'hidden', color: palette.ink, fontSize: Math.max(detail ? 15 : 9, width * 0.052), lineHeight: Math.max(detail ? 20 : 12, width * 0.068), textAlign: 'center', opacity: 0.9 }}>{`「${lyricText}」`}</Text> : null}
      <View style={{ position: 'absolute', left: width * 0.35, right: width * 0.35, top: height * 0.675, height: Math.max(1, scale * 1.3), backgroundColor: palette.accent, opacity: 0.72 }} />
      {layout === 'A' || layout === 'F' ? <View style={{ position: 'absolute', left: width * 0.12, bottom: height * 0.19, height: Math.max(2, 4 * scale), width: width * 0.48, backgroundColor: palette.accent, transform: [{ rotate: `${spec.scribbleOffsets[0]}deg` }] }} /> : null}
      {layout === 'D' ? <View style={{ position: 'absolute', right: -width * 0.04, bottom: height * 0.11, width: width * 0.52, height: height * 0.07, backgroundColor: palette.secondary, transform: [{ rotate: `${spec.paperRotation * -1.2}deg` }] }} /> : null}
      {layout === 'E' ? <View style={{ position: 'absolute', left: width * 0.1, bottom: height * 0.15, right: width * 0.12, height: 1, backgroundColor: palette.ink, opacity: 0.55 }} /> : null}
      <Text numberOfLines={1} style={{ position: 'absolute', left: width * 0.075, right: width * 0.075, bottom: height * 0.135, color: palette.ink, fontSize: Math.max(7, 10 * scale), fontWeight: '800', textAlign: 'center' }}>本次获得挂号费 +{draw.points}</Text>
      <Text style={{ position: 'absolute', right: width * 0.075, bottom: height * 0.07, color: palette.ink, fontSize: Math.max(7, 10 * scale), opacity: 0.75, textAlign: 'right' }}>{draw.dateKey.replaceAll('-', '.')}</Text>
      {spec.starPositions.slice(0, detail ? 3 : 2).map((star, index) => {
        const size = Math.max(12, 23 * scale * star.scale)
        return <Text key={`${spec.seed}-star-${index}`} style={{ position: 'absolute', left: width * star.x, top: height * star.y, color: index % 2 ? palette.secondary : palette.accent, fontSize: size, transform: [{ rotate: `${star.rotation}deg` }] }}>✦</Text>
      })}
    </View>
    {layout === 'C' ? <Text style={{ position: 'absolute', right: width * 0.055, bottom: height * 0.08, color: palette.paper, fontSize: Math.max(8, 11 * scale), fontWeight: '900', letterSpacing: 2 * scale }}>PLAY IT AGAIN</Text> : null}
  </View>
}

export function PrescriptionThumbnail(props: Omit<Props, 'detail'>) {
  return <PrescriptionSleeve {...props} detail={false} />
}

export function PrescriptionArtwork(props: Omit<Props, 'detail'>) {
  return <PrescriptionSleeve {...props} detail />
}
