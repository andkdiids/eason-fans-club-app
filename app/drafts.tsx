import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError } from '@/src/api/client'
import { phase4Api } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import type { CloudDraft } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

export default function DraftsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const [draft, setDraft] = useState<CloudDraft | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      const response = await phase4Api.draft()
      setDraft(response.draft)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : '草稿暂时无法加载')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { if (status === 'authenticated') void load() }, [load, status])

  const remove = () => {
    Alert.alert('删除草稿', '删除后无法恢复，确定继续吗？', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => void (async () => { try { await phase4Api.deleteDraft(); setDraft(null) } catch (error) { setErrorMessage(error instanceof ApiError ? error.message : '删除失败') } })() },
    ])
  }

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能查看云端草稿。" /></Screen>
  return (
    <Screen edges={['top']}>
      <View style={styles.topBar}><Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>云端草稿</Text><Pressable onPress={() => router.push('/create-post')}><Text style={{ color: theme.colors.accent }}>新建</Text></Pressable></View>
      {loading && !draft ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : errorMessage && !draft ? <ErrorView message={errorMessage} onRetry={() => void load(true)} /> : draft ? <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.cardTitle, { color: theme.colors.text }]} numberOfLines={2}>{draft.title || '未命名草稿'}</Text>
        <Text style={[styles.preview, { color: theme.colors.textMuted }]} numberOfLines={4}>{draft.content || '还没有正文'}</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{new Date(draft.updatedAt).toLocaleString('zh-CN')} · {draft.imageUrls.length} 张图片</Text>
        <View style={styles.actions}><Pressable onPress={() => router.push('/create-post')} style={[styles.primary, { backgroundColor: theme.colors.accent }]}><Text style={styles.primaryText}>继续编辑</Text></Pressable><Pressable onPress={remove} style={[styles.secondary, { borderColor: theme.colors.danger }]}><Text style={{ color: theme.colors.danger }}>删除</Text></Pressable></View>
      </View> : <EmptyView message="还没有云端草稿" />}
      {refreshing ? <ActivityIndicator color={theme.colors.accent} style={styles.refresh} /> : null}
      <Pressable onPress={() => void load(true)} style={styles.reload}><Text style={{ color: theme.colors.accent }}>刷新草稿</Text></Pressable>
    </Screen>
  )
}

const styles = StyleSheet.create({
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { margin: 16, padding: 16, borderWidth: 1, borderRadius: 2 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  preview: { marginTop: 10, lineHeight: 21, fontSize: 14 },
  meta: { marginTop: 12, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  primary: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 2 },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondary: { paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 2 },
  refresh: { marginTop: 14 },
  reload: { alignSelf: 'center', padding: 14 },
})
