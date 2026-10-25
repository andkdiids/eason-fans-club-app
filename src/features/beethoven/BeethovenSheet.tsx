import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAppTheme } from '@/src/theme'

export function BeethovenSheet({ visible, title, onClose, children }: {
  visible: boolean
  title: string
  onClose: () => void
  children: React.ReactNode
}) {
  const theme = useAppTheme()
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭面板" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlay }]} />
        <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, paddingBottom: Math.max(insets.bottom, 18) }]}>
          <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭" onPress={onClose} hitSlop={10} style={styles.close}>
              <Text style={[styles.closeText, { color: theme.colors.textMuted }]}>×</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  )
}

export function StudioAction({ label, onPress, disabled = false, secondary = false, accessibilityLabel }: {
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
        { backgroundColor: secondary ? theme.colors.surface : theme.colors.accent, borderColor: secondary ? theme.colors.border : theme.colors.accent, opacity: disabled ? 0.45 : pressed ? 0.78 : 1 },
      ]}
    >
      <Text style={[styles.actionLabel, { color: secondary ? theme.colors.text : '#FFFFFF' }]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '82%', borderTopWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 20, paddingTop: 10 },
  handle: { alignSelf: 'center', width: 34, height: 4, borderRadius: 2, marginBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 38 },
  title: { fontSize: 17, fontWeight: '700' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 28, lineHeight: 30 },
  body: { gap: 16, paddingTop: 8, paddingBottom: 8 },
  action: { minHeight: 48, borderWidth: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  actionLabel: { fontSize: 15, fontWeight: '600' },
})
