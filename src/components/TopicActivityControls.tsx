import { Pressable, StyleSheet, Text } from 'react-native'
import { useAppTheme } from '@/src/theme'
export function TopicActionButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.control, { borderColor: theme.colors.border, opacity: disabled ? 0.45 : 1 }]}><Text style={{ color: theme.colors.accent, fontWeight: '600' }}>{label}</Text></Pressable>
}
export function TopicChoice({ label, selected, onPress, disabled = false }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress} style={[styles.control, { borderColor: selected ? theme.colors.accent : theme.colors.border, backgroundColor: selected ? theme.colors.accentSoft : theme.colors.surface, opacity: disabled ? 0.6 : 1 }]}><Text style={{ color: theme.colors.text, fontSize: 14, lineHeight: 22 }}>{selected ? '✓ ' : ''}{label}</Text></Pressable>
}
const styles = StyleSheet.create({ control: { minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, padding: 11, justifyContent: 'center' } })
