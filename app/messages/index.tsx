import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { ActiveMessagesPanel } from '@/src/components/active/ActiveMessagesPanel'
import { useAppTheme } from '@/src/theme'

export default function MessagesScreen() {
  const theme = useAppTheme()
  const router = useRouter()

  const goBack = () => router.canGoBack() ? router.back() : router.replace('/(tabs)/active-syndrome')

  return <Screen edges={['top']}>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={goBack} style={styles.headerSide}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>私信</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/contacts')} style={styles.headerSide}><Text style={[styles.action, { color: theme.colors.accent }]}>通讯录</Text></Pressable>
      </View>
      <ActiveMessagesPanel active />
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 54, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  headerSide: { width: 76, minHeight: 44, justifyContent: 'center' },
  back: { fontSize: 14, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '800' },
  action: { fontSize: 13, textAlign: 'right' },
})
