import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { PrescriptionArtwork, PrescriptionThumbnail } from '@/src/components/PrescriptionSleeve'
import { Screen } from '@/src/components/Screen'
import { PRESCRIPTION_DESIGN_CANVAS } from '@/src/lib/prescription-design'
import type { PrescriptionDraw } from '@/src/types/phase5'
import { useAppTheme } from '@/src/theme'

const SAMPLE: PrescriptionDraw = {
  id: 'qa-draw-2026-09-24', userId: 'qa', dateKey: '2026-09-24', points: 12, totalPoints: 120,
  prescriptionCode: 'QA-0924', issuedAt: null, issuedAtBeijing: null,
  lyric: { id: 'qa-song', songTitle: 'Shall We Talk', albumTitle: 'The Easy Ride', text: '從何時你也學會不要離群\n從何時發覺沒有同伴不行\n從何時惋惜蝴蝶困於那桃源\n想抱着你\n走出這段人生。' },
}

const STRESS = ['《K歌之王》', '《陀飞轮》', '《Shall We Talk》', '这是一个很长很长的中文歌曲名称，用来检查封套上的自动缩字与换行', '粵語歌名 · English Mix']

export default function PrescriptionArtworkGalleryScreen() {
  const theme = useAppTheme()
  if (!__DEV__) return null
  const width = 164
  const height = width / PRESCRIPTION_DESIGN_CANVAS.aspectRatio
  return <Screen>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: theme.colors.text }]}>Prescription Artwork QA</Text>
      <Text style={[styles.caption, { color: theme.colors.textMuted }]}>同一条样例处方 · 固定 seed · A–F 六种版式</Text>
      <View style={styles.grid}>
        {(['A', 'B', 'C', 'D', 'E', 'F'] as const).map((layout) => <View key={layout} style={styles.cell}>
          <View style={{ width, height, overflow: 'hidden' }}><PrescriptionArtwork draw={SAMPLE} width={width} height={height} forcedLayout={layout} /></View>
          <Text style={[styles.label, { color: theme.colors.text }]}>LAYOUT {layout}</Text>
        </View>)}
      </View>
      <Text style={[styles.section, { color: theme.colors.text }]}>Typography stress test</Text>
      {STRESS.map((text, index) => {
        const stressDraw = { ...SAMPLE, id: `qa-stress-${index}`, lyric: { ...SAMPLE.lyric!, songTitle: text, text: index === 3 ? `${SAMPLE.lyric!.text}\n${SAMPLE.lyric!.text}\n${SAMPLE.lyric!.text}` : SAMPLE.lyric!.text } }
        return <View key={text} style={[styles.stressRow, { borderBottomColor: theme.colors.border }]}>
          <View style={{ width: 70, height: 70 / PRESCRIPTION_DESIGN_CANVAS.aspectRatio, overflow: 'hidden' }}><PrescriptionThumbnail draw={stressDraw} width={70} height={70 / PRESCRIPTION_DESIGN_CANVAS.aspectRatio} /></View>
          <Text numberOfLines={2} style={[styles.stressText, { color: theme.colors.text }]}>{text}</Text>
        </View>
      })}
      <Text style={[styles.caption, { color: theme.colors.textMuted }]}>Thumbnail、detail、export 共用 prescription visual spec。完整 PNG 在保存链路中离线生成。</Text>
      <View style={{ width: 104, height: 104 / PRESCRIPTION_DESIGN_CANVAS.aspectRatio, overflow: 'hidden', marginTop: 8 }}><PrescriptionThumbnail draw={SAMPLE} width={104} height={104 / PRESCRIPTION_DESIGN_CANVAS.aspectRatio} /></View>
    </ScrollView>
  </Screen>
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 19, fontWeight: '800' },
  caption: { marginTop: 5, fontSize: 12, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18, marginTop: 16 },
  cell: { alignItems: 'center', marginBottom: 4 },
  label: { marginTop: 5, fontSize: 11, fontWeight: '700' },
  section: { marginTop: 24, fontSize: 15, fontWeight: '800' },
  stressRow: { minHeight: 102, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  stressText: { flex: 1, fontSize: 16, lineHeight: 21, fontWeight: '700' },
})
