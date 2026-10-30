import { getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { stickersApi, type StickerPackDetail } from '@/src/api/stickers'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function StickerPackDetailScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { packId } = useLocalSearchParams<{ packId: string }>()
  const { status } = useAuth()
  const [pack, setPack] = useState<StickerPackDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (refresh = false) => {
    if (!packId) { setError('表情包不存在'); setLoading(false); return }
    if (!refresh) setLoading(true)
    setError(null)
    try {
      const result = await stickersApi.detail(packId)
      setPack(result.pack)
    } catch (cause) {
      setError(getUserFacingErrorMessage(cause, '表情包详情暂时无法读取'))
    } finally { setLoading(false) }
  }, [packId])
  useEffect(() => { void load() }, [load])

  const toggle = async () => {
    if (!pack || busy) return
    setBusy(true)
    try {
      if (pack.added) await stickersApi.remove(pack.id)
      else await stickersApi.add(pack.id)
      setPack((current) => current ? { ...current, added: !current.added } : current)
    } catch (cause) {
      const message = getUserFacingErrorMessage(cause, '操作未能确认')
      Alert.alert('暂时无法确认', `${message}\n请刷新查看表情库状态，不要重复提交。`, [{ text: '知道了' }, { text: '刷新状态', onPress: () => void load(true) }])
    } finally { setBusy(false) }
  }

  if (status === 'unauthenticated') return <Screen edges={['top']}><View style={styles.center}><Text style={[styles.title, { color: theme.colors.text }]}>登录后查看表情包</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')} style={[styles.action, { backgroundColor: theme.colors.accent }]}><Text style={{ color: theme.colors.surface, fontWeight: '700' }}>去登录</Text></Pressable></View></Screen>
  if (loading && !pack) return <Screen edges={['top']}><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取表情包…</Text></View></Screen>
  if (error && !pack) return <Screen edges={['top']}><ErrorView message={error} onRetry={() => void load()} /></Screen>
  if (!pack) return <Screen edges={['top']}><ErrorView message="表情包暂不可用" onRetry={() => void load()} /></Screen>

  return <Screen edges={['top']}>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable><Text numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>{pack.name}</Text><View style={styles.back} /></View>
    <FlatList
      data={pack.stickers}
      keyExtractor={(item) => item.id}
      numColumns={2}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load(true)} tintColor={theme.colors.accent} />}
      ListHeaderComponent={<View style={styles.summary}>
        <RemoteImage uri={pack.coverUrl || pack.iconUrl} label={pack.name} style={styles.cover} />
        <Text style={[styles.title, { color: theme.colors.text }]}>{pack.name}</Text>
        <Text style={[styles.body, { color: theme.colors.textMuted }]}>{pack.description || '暂无介绍'}</Text>
        {pack.copyright ? <Text style={[styles.meta, { color: theme.colors.textMuted }]}>授权说明：{pack.copyright}</Text> : null}
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{pack.stickerCount} 张 · {pack.type === 'GIF' ? '动态表情' : '静态表情'} · {pack.isOfficial ? '官方' : '创作者'}</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void toggle()} style={[styles.action, { backgroundColor: theme.colors.accent, opacity: busy ? 0.65 : 1 }]}>{busy ? <ActivityIndicator color={theme.colors.surface} /> : <Text style={{ color: theme.colors.surface, fontWeight: '700' }}>{pack.added ? '从表情库移除' : '添加到表情库'}</Text>}</Pressable>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>表情预览</Text>
      </View>}
      ListEmptyComponent={<Text style={[styles.empty, { color: theme.colors.textMuted }]}>这个合集暂时没有可预览的表情</Text>}
      renderItem={({ item }) => <View style={[styles.sticker, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><RemoteImage uri={item.url} label={item.name} style={styles.stickerImage} resizeMode="contain" /><Text numberOfLines={2} style={[styles.stickerName, { color: theme.colors.textMuted }]}>{item.name}</Text></View>}
    />
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  back: { width: 64, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  list: { paddingBottom: 24 },
  summary: { alignItems: 'center', padding: 20, gap: 9 },
  cover: { width: 156, height: 156, borderRadius: 8 },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  meta: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  action: { minHeight: 46, minWidth: 180, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, borderRadius: 8, marginTop: 8 },
  sectionTitle: { width: '100%', fontSize: 16, fontWeight: '700', marginTop: 14 },
  row: { gap: 10, paddingHorizontal: 16, marginBottom: 10 },
  sticker: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 8, alignItems: 'center' },
  stickerImage: { width: '100%', aspectRatio: 1, borderRadius: 4 },
  stickerName: { width: '100%', minHeight: 34, fontSize: 11, textAlign: 'center', marginTop: 6 },
  empty: { textAlign: 'center', padding: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
})
