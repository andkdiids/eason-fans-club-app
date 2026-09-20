import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export function LoadingView({ label = '正在准备私家E院…' }: { label?: string }) {
  const theme = useAppTheme()
  return (
    <Screen>
      <View style={styles.container}>
        <ActivityIndicator color={theme.colors.accent} />
        <Text style={[styles.label, { color: theme.colors.textMuted }]}>{label}</Text>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  label: { fontSize: 14 },
})
