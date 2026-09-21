import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'

export function EntertainmentTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  const theme = useAppTheme()
  return <View style={styles.titleBlock}><Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>{subtitle ? <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{subtitle}</Text> : null}</View>
}

export function EntertainmentCard({ title, description, disabled = false, onPress, children }: { title: string; description?: string; disabled?: boolean; onPress?: () => void; children?: ReactNode }) {
  const theme = useAppTheme()
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={disabled || !onPress} onPress={onPress} style={({ pressed }) => [styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: disabled ? 0.55 : pressed ? 0.75 : 1 }]}>
      <Text style={[styles.cardTitle, { color: theme.colors.text }]}>{title}</Text>
      {description ? <Text style={[styles.cardDescription, { color: theme.colors.textMuted }]}>{description}</Text> : null}
      {children}
    </Pressable>
  )
}

export function SegmentedButtons<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  const theme = useAppTheme()
  return <View style={styles.segments}>{options.map((option) => { const active = option.value === value; return <Pressable accessibilityRole="button" key={option.value} onPress={() => onChange(option.value)} style={[styles.segment, { backgroundColor: active ? theme.colors.accent : theme.colors.surface, borderColor: active ? theme.colors.accent : theme.colors.border }]}><Text style={[styles.segmentText, { color: active ? theme.colors.surface : theme.colors.textMuted }]}>{option.label}</Text></Pressable> })}</View>
}

const styles = StyleSheet.create({
  titleBlock: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 12 }, title: { fontSize: 27, fontWeight: '800' }, subtitle: { fontSize: 14, lineHeight: 20, marginTop: 5 },
  card: { borderWidth: 1, borderRadius: 12, marginHorizontal: 16, marginBottom: 12, padding: 16 }, cardTitle: { fontSize: 18, fontWeight: '700' }, cardDescription: { fontSize: 14, lineHeight: 20, marginTop: 5 },
  segments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 12 }, segment: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 }, segmentText: { fontSize: 13, fontWeight: '700' },
})
