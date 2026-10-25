import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'

export function SectionHeader({ title, detail, trailing }: { title: string; detail?: string; trailing?: ReactNode }) {
  const theme = useAppTheme()
  return <View style={styles.row}>
    <View style={styles.copy}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
      {detail ? <Text style={[styles.detail, { color: theme.colors.textMuted }]}>{detail}</Text> : null}
    </View>
    {trailing}
  </View>
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 17, fontWeight: '600' },
  detail: { marginTop: 3, fontSize: 11 },
})
