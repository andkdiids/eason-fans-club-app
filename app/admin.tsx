import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { adminCenterApi, nativeAdminScope, type AdminMobileModule } from '@/src/api/admin-center'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

export default function AdminScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const access = useNativeAdminAccess()
  const [moduleState, setModuleState] = useState<'loading' | 'ready' | 'denied' | 'error'>('loading')
  const [modules, setModules] = useState<AdminMobileModule[]>([])

  useFocusEffect(useCallback(() => {
    if (access !== 'allowed' || moduleState !== 'loading') return
    let active = true
    setModuleState('loading')
    void adminCenterApi.capabilities().then((available) => {
      if (!active) return
      setModules(available.filter(module => module.id !== 'activities' || nativeAdminScope.activities))
      setModuleState('ready')
    }).catch((error: unknown) => {
      if (active) setModuleState(error instanceof ApiError && error.status === 403 ? 'denied' : 'error')
    })
    return () => { active = false }
  }, [access, moduleState]))

  const goBack = () => {
    if (router.canGoBack()) router.back()
    else router.replace('/(tabs)/home')
  }

  const openModule = (module: AdminMobileModule) => {
    if (module.id === 'content-safety') router.push('/admin/reviews')
    else if (module.id === 'clinic') router.push('/admin/clinic')
    else if (module.id === 'clinic-rankings') router.push('/admin/clinic-rankings')
    else if (module.id === 'daily-admin') router.push('/admin/daily')
    else if (module.id === 'replies') router.push('/admin/reviews/replies')
    else if (module.id === 'posts') router.push({ pathname: '/admin/reviews', params: { mode: 'posts' } })
    else if (module.id === 'activities') router.push('/admin/activity-scanner')
    else router.push({ pathname: '/admin/module/[module]', params: { module: module.id } })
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
      <ScrollView contentContainerStyle={styles.body}>
        {access === 'checking' ? <ActivityIndicator color={theme.colors.accent} /> : null}
        {access === 'denied' ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>无权访问后台管理</Text> : null}
        {access === 'unavailable' ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>暂时无法验证后台权限，请稍后重试</Text> : null}
        {access === 'allowed' && moduleState === 'loading' ? <ActivityIndicator color={theme.colors.accent} /> : null}
        {access === 'allowed' && moduleState === 'ready' ? modules.map((module) => (
          <Pressable key={module.id} accessibilityRole="button" accessibilityLabel={module.id === 'easmusic-dog' ? 'EasMusic 管理' : module.label} accessibilityState={{ disabled: !module.available || module.id === 'easmusic-dog' }} disabled={!module.available || module.id === 'easmusic-dog'} onPress={() => openModule(module)} style={[styles.row, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface, opacity: module.available && module.id !== 'easmusic-dog' ? 1 : 0.6 }]}>
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>{module.id === 'easmusic-dog' ? 'EasMusic 管理' : module.label}</Text>
            {!module.available || module.id === 'easmusic-dog' ? <Text style={[styles.rowSubtitle, { color: theme.colors.textMuted }]}>{module.id === 'easmusic-dog' ? '暂未开放' : '此功能暂不可用'}</Text> : null}
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>{module.available && module.id !== 'easmusic-dog' ? '›' : '—'}</Text>
          </Pressable>
        )) : null}
        {access === 'allowed' && moduleState === 'ready' && modules.length === 0 ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>当前账号没有已授权的后台模块</Text> : null}
        {access === 'allowed' && moduleState === 'denied' ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>当前账号没有后台管理权限</Text> : null}
        {access === 'allowed' && moduleState === 'error' ? <Pressable accessibilityRole="button" onPress={() => setModuleState('loading')}><Text style={[styles.message, { color: theme.colors.accent }]}>后台模块暂时无法读取 · 点击重试</Text></Pressable> : null}
      </ScrollView>
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  body: { flexGrow: 1, padding: 16, alignItems: 'stretch', gap: 10 },
  message: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
  row: { minHeight: 68, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  rowCopy: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSubtitle: { fontSize: 12 },
  chevron: { fontSize: 24 },
})
