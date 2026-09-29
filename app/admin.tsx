import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { adminReviewsApi } from '@/src/api/admin-reviews'
import { ApiError } from '@/src/api/client'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

export default function AdminScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const access = useNativeAdminAccess()
  const [reviewState, setReviewState] = useState<'loading' | 'ready' | 'denied' | 'error'>('loading')
  const [pendingCount, setPendingCount] = useState<number | null>(null)

  useFocusEffect(useCallback(() => {
    if (access !== 'allowed') return
    let active = true
    setReviewState('loading')
    void adminReviewsApi.list('PENDING').then((page) => {
      if (!active) return
      setPendingCount(page.counts.pending)
      setReviewState('ready')
    }).catch((error: unknown) => {
      if (active) setReviewState(error instanceof ApiError && error.status === 403 ? 'denied' : 'error')
    })
    return () => { active = false }
  }, [access]))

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
        {access === 'allowed' && reviewState === 'loading' ? <ActivityIndicator color={theme.colors.accent} /> : null}
        {access === 'allowed' && reviewState === 'ready' ? <Pressable accessibilityRole="button" accessibilityLabel="审核中心" onPress={() => router.push('/admin/reviews')} style={[styles.row, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.colors.text }]}>审核中心</Text>
            {pendingCount !== null ? <Text style={[styles.rowSubtitle, { color: theme.colors.textMuted }]}>待审核 {pendingCount}</Text> : null}
          </View>
          <Text style={[styles.chevron, { color: theme.colors.textMuted }]}>›</Text>
        </Pressable> : null}
        {access === 'allowed' && reviewState === 'denied' ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>暂无已接入的移动端管理功能</Text> : null}
        {access === 'allowed' && reviewState === 'error' ? <Text style={[styles.message, { color: theme.colors.textMuted }]}>审核中心暂时无法读取，请稍后返回重试</Text> : null}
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
  body: { flex: 1, padding: 16, alignItems: 'stretch' },
  message: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
  row: { minHeight: 68, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  rowCopy: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSubtitle: { fontSize: 12 },
  chevron: { fontSize: 24 },
})
