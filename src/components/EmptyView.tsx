import { StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'

export function EmptyView({ message = '这里还没有内容' }: { message?: string }) {
  const theme = useAppTheme()
  return (
    <View style={styles.container}>
      <Text style={[styles.message, { color: theme.colors.textMuted }]}>{message}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', padding: 32 },
  message: { fontSize: 14 },
})
