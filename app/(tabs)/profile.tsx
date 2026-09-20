import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function ProfileScreen() {
  const theme = useAppTheme()
  const { status, user, signOut } = useAuth()

  if (status !== 'authenticated' || !user) {
    return <Screen><ErrorView title="需要登录" message="登录后即可查看个人资料。" /></Screen>
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: theme.colors.text }]}>我的</Text>
        <View style={[styles.profile, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Avatar label={user.nickname} size={64} uri={user.avatarUrl} />
          <Text style={[styles.nickname, { color: theme.colors.text }]}>{user.nickname}</Text>
          <Text style={[styles.uid, { color: theme.colors.textMuted }]}>用户 ID：{user.uid}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => void signOut()} style={[styles.logout, { borderColor: theme.colors.danger }]}>
          <Text style={[styles.logoutText, { color: theme.colors.danger }]}>退出登录</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { padding: 16 },
  title: { paddingTop: 8, fontSize: 26, fontWeight: '800' },
  profile: { alignItems: 'center', marginTop: 20, padding: 24, borderWidth: 1, borderRadius: 2 },
  nickname: { marginTop: 12, fontSize: 20, fontWeight: '700' },
  uid: { marginTop: 5, fontSize: 13 },
  logout: { alignItems: 'center', paddingVertical: 13, marginTop: 20, borderWidth: 1, borderRadius: 2 },
  logoutText: { fontSize: 14, fontWeight: '700' },
})
