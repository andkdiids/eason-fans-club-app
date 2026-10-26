import { StyleSheet, Text, View } from 'react-native'
import Svg, { Line, Polyline } from 'react-native-svg'
import { useAppTheme } from '@/src/theme'

const rows = [
  { number: '1', name: '阴平', points: '4,5 198,5', label: '高而平' },
  { number: '2', name: '阴上', points: '4,20 198,5', label: '低起上扬' },
  { number: '3', name: '阴去', points: '4,12 198,12', label: '中音平' },
  { number: '4', name: '阳平', points: '4,20 198,16', label: '低起后降' },
  { number: '5', name: '阳上', points: '4,20 198,12', label: '低起上扬' },
  { number: '6', name: '阳去', points: '4,20 198,20', label: '低音平' },
] as const

export function ToneContourChart() {
  const theme = useAppTheme()
  return (
    <View accessibilityLabel="粤语六个舒声调音高走向示意图" style={[styles.chart, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
      <Text style={[styles.heading, { color: theme.colors.text }]}>六个舒声调 · 音高示意</Text>
      <Text style={[styles.note, { color: theme.colors.textMuted }]}>相对音高 1（低）至 5（高）；示意图不代表绝对音高。</Text>
      {rows.map((row) => (
        <View key={row.number} style={styles.row}>
          <Text style={[styles.label, { color: theme.colors.text }]}>{row.number}　{row.name}</Text>
          <Svg width="100%" height={26} viewBox="0 0 202 26" preserveAspectRatio="none" accessibilityLabel={'第 ' + row.number + ' 调，' + row.label}>
            <Line x1="0" y1="5" x2="202" y2="5" stroke={theme.colors.border} strokeWidth="1" />
            <Line x1="0" y1="12" x2="202" y2="12" stroke={theme.colors.border} strokeWidth="1" />
            <Line x1="0" y1="20" x2="202" y2="20" stroke={theme.colors.border} strokeWidth="1" />
            <Polyline points={row.points} fill="none" stroke={theme.colors.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
          <Text style={[styles.description, { color: theme.colors.textMuted }]}>{row.label}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  chart: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 12, gap: 8, marginVertical: 12 },
  heading: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 12, lineHeight: 17 },
  row: { minHeight: 27, flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { width: 78, fontSize: 11, fontWeight: '600' },
  description: { width: 68, fontSize: 10, textAlign: 'right' },
})