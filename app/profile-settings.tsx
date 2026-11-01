import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { useState } from 'react'
import { useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'
import { useAuth } from '@/src/auth/AuthProvider'

export default function ProfileSettingsScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { signOut } = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  const confirmSignOut = () => Alert.alert('退出登录', '确定要退出当前账号吗？', [
    { text: '取消', style: 'cancel' },
    { text: '退出登录', style: 'destructive', onPress: () => {
      setSigningOut(true)
      void signOut().then((nextStatus) => {
        router.replace(nextStatus === 'authenticated' ? '/(tabs)' : '/(auth)/login')
      }).finally(() => setSigningOut(false))
    } },
  ])

  return (
    <Screen>
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="返回个人主页" hitSlop={8} onPress={() => router.back()} style={styles.headerButton}><Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text></Pressable>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>设置</Text>
          <View style={styles.headerButton} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="账号与安全" onPress={() => router.push('/account-security')} style={[styles.row, { borderBottomColor: theme.colors.border }]} testID="profile-settings-account-security">
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>账号与安全</Text>
            <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>管理密码与账号验证方式</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="隐私设置" onPress={() => router.push('/profile-privacy')} style={[styles.row, { borderBottomColor: theme.colors.border }]} testID="profile-settings-privacy">
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>隐私设置</Text>
            <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>管理个人主页内容的可见范围</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="反馈与更新" onPress={() => router.push('/feedback-and-updates')} style={[styles.row, { borderBottomColor: theme.colors.border }]} testID="profile-settings-feedback-updates">
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>反馈与更新</Text>
            <Text style={[styles.rowDescription, { color: theme.colors.textMuted }]}>意见反馈 · 检查 App 更新</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable>
        <View style={styles.bottomSpacer} />
        <Pressable accessibilityRole="button" accessibilityLabel="退出登录" disabled={signingOut} onPress={confirmSignOut} style={[styles.logoutRow, { borderTopColor: theme.colors.border, opacity: signingOut ? 0.6 : 1 }]} testID="profile-settings-logout">
          <Text style={[styles.logoutText, { color: theme.colors.danger }]}>{signingOut ? '正在退出…' : '退出登录'}</Text>
        </Pressable>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowDescription: { fontSize: 12 },
  chevron: { fontSize: 24, marginLeft: 12 },
  bottomSpacer: { flex: 1 },
  logoutRow: { minHeight: 60, justifyContent: 'center', paddingHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth },
  logoutText: { fontSize: 15, fontWeight: '600' },
})
