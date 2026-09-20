import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useAppTheme } from '@/src/theme'

type ErrorViewProps = {
  title?: string
  message: string
  onRetry?: () => void
}

export function ErrorView({ title = '暂时无法加载', message, onRetry }: ErrorViewProps) {
  const theme = useAppTheme()
  return (
    <View style={[styles.container, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
      <Text style={[styles.message, { color: theme.colors.textMuted }]}>{message}</Text>
      {onRetry ? (
        <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.button, { borderColor: theme.colors.accent }]}>
          <Text style={[styles.buttonText, { color: theme.colors.accent }]}>重新加载</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { margin: 16, padding: 20, borderWidth: 1, borderRadius: 2 },
  title: { fontSize: 17, fontWeight: '700', marginBottom: 8 },
  message: { fontSize: 14, lineHeight: 21 },
  button: { alignSelf: 'flex-start', marginTop: 16, paddingVertical: 9, paddingHorizontal: 14, borderWidth: 1, borderRadius: 2 },
  buttonText: { fontSize: 14, fontWeight: '600' },
})
