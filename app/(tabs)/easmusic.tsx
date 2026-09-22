import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function EasMusicScreen() {
  const theme = useAppTheme()
  return <Screen edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.kicker, { color: theme.colors.accent }]}>EASON FANS CLUB</Text>
      <Text style={[styles.title, { color: theme.colors.text }]}>EasMusic</Text>
      <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>Eason 音乐资料与播放入口</Text>
      <View style={[styles.notice, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.noticeTitle, { color: theme.colors.text }]}>移动端音乐资料正在接入</Text>
        <Text style={[styles.noticeBody, { color: theme.colors.textMuted }]}>当前版本保留 EasMusic 原生入口；稳定的移动端音乐 API 接入后再开放曲目与播放功能。</Text>
      </View>
    </ScrollView>
  </Screen>
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32 },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  title: { fontSize: 28, fontWeight: '800', marginTop: 5 },
  subtitle: { fontSize: 13, marginTop: 5 },
  notice: { marginTop: 24, borderWidth: 1, padding: 16 },
  noticeTitle: { fontSize: 16, fontWeight: '700' },
  noticeBody: { fontSize: 13, lineHeight: 20, marginTop: 8 },
})
