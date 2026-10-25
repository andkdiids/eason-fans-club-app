import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type DimensionValue } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export function CantonesePage({ children, edges }: { children: ReactNode; edges?: ('top' | 'right' | 'bottom' | 'left')[] }) {
  return <Screen edges={edges}>{children}</Screen>
}

export function PageHeader({ title, onBack, trailing }: { title: string; onBack?: () => void; trailing?: ReactNode }) {
  const theme = useAppTheme()
  return (
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={onBack} style={styles.backButton}><Text style={[styles.backText, { color: theme.colors.text }]}>‹</Text></Pressable> : <View style={styles.backSpace} />}
      <Text numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>{title}</Text>
      <View style={styles.trailing}>{trailing}</View>
    </View>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  const theme = useAppTheme()
  return <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>{children}</Text>
}

export function Hairline() {
  const theme = useAppTheme()
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border }} />
}

export function ActionButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
  accessibilityLabel,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  secondary?: boolean
  accessibilityLabel?: string
}) {
  const theme = useAppTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: secondary ? theme.colors.surface : theme.colors.text,
          borderColor: secondary ? theme.colors.border : theme.colors.accent,
          opacity: disabled ? 0.45 : pressed ? 0.78 : 1,
        },
      ]}
    >
      <Text style={{ color: secondary ? theme.colors.text : theme.colors.background, fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  )
}

export function ProgressTrack({ value, total }: { value: number; total: number }) {
  const theme = useAppTheme()
  const percent = total > 0 ? Math.max(0, Math.min(1, value / total)) : 0
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={'课程进度 ' + value + ' / ' + total}
      accessibilityValue={{ min: 0, max: total, now: value }}
      style={[styles.progressTrack, { backgroundColor: theme.colors.surfaceMuted }]}
    >
      <View style={[styles.progressFill, { width: ((percent * 100) + '%') as DimensionValue, backgroundColor: theme.colors.accent }]} />
    </View>
  )
}

export function StatusLine({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'danger' | 'success' }) {
  const theme = useAppTheme()
  const color = tone === 'danger' ? theme.colors.danger : tone === 'success' ? theme.colors.success : theme.colors.textMuted
  return <Text style={{ color, fontSize: 13, lineHeight: 19 }}>{children}</Text>
}

const styles = StyleSheet.create({
  header: { minHeight: 52, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  backButton: { minWidth: 44, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' },
  backText: { fontSize: 34, lineHeight: 38, fontWeight: '300' },
  backSpace: { width: 44 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  trailing: { width: 44, alignItems: 'flex-end' },
  sectionLabel: { fontSize: 12, letterSpacing: 0.4, fontWeight: '700', marginBottom: 10 },
  action: { borderWidth: 1, borderRadius: 9, minHeight: 48, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { height: 4, width: '100%', overflow: 'hidden', borderRadius: 2 },
  progressFill: { height: '100%', borderRadius: 2 },
})
