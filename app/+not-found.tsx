import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function NotFoundScreen() {
  const router = useRouter()
  const theme = useAppTheme()

  return <Screen>
    <View style={styles.container}>
      <Text style={[styles.title, { color: theme.colors.text }]}>暂时无法打开该页面</Text>
      <Text style={[styles.message, { color: theme.colors.textMuted }]}>页面可能已移动，或暂时不可用。你可以返回上一页后重试。</Text>
      <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} style={[styles.button, { backgroundColor: theme.colors.accent }]}>
        <Text style={styles.buttonText}>返回</Text>
      </Pressable>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, gap: 16 },
  title: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 15, lineHeight: 23, textAlign: 'center' },
  button: { minWidth: 132, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 20 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
})
