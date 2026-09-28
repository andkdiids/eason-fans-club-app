import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ecenterApi } from '@/src/api/ecenter'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { hasNativeAdminAccess } from '@/src/lib/admin-access'
import { useAppTheme } from '@/src/theme'

type Access = 'checking' | 'allowed' | 'denied' | 'unavailable'

export default function AdminScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const { status, authReady } = useAuth()
  const [access, setAccess] = useState<Access>('checking')

  useEffect(() => {
    if (!authReady) return
    if (status !== 'authenticated') {
      setAccess('denied')
      return
    }
    let active = true
    setAccess('checking')
    // A fresh, authenticated Server-filtered directory check protects direct
    // /admin navigation; the E-center row's visibility alone is not a guard.
    void ecenterApi.list().then((features) => {
      if (active) setAccess(hasNativeAdminAccess(features) ? 'allowed' : 'denied')
    }).catch(() => {
      if (active) setAccess('unavailable')
    })
    return () => { active = false }
  }, [authReady, status])

  const goBack = () => {
    if (router.canGoBack()) router.back()
    else router.replace('/(tabs)/home')
  }

  return <Screen>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回首页" onPress={goBack} style={styles.headerButton}>
          <Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.colors.text }]}>后台管理</Text>
        <View style={styles.headerButton} />
      </View>
      <View style={styles.body}>
        {access === 'checking' ? <ActivityIndicator color={theme.colors.accent} /> : null}
        {access === 'denied' ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>无权访问后台管理</Text> : null}
        {access === 'unavailable' ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>暂时无法验证后台权限，请稍后重试</Text> : null}
        {access === 'allowed' ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>暂无已接入的移动端管理功能</Text> : null}
      </View>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  message: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
})
