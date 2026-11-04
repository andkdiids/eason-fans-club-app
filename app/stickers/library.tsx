import { getUserFacingErrorMessage } from '@/src/api/client'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { stickersApi, type StickerLibraryPack } from '@/src/api/stickers'
import { useAuth } from '@/src/auth/AuthProvider'
import { ErrorView } from '@/src/components/ErrorView'
import { RemoteImage } from '@/src/components/RemoteImage'
import { Screen } from '@/src/components/Screen'
import { useAppTheme } from '@/src/theme'

export default function StickerLibraryScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const [packs, setPacks] = useState<StickerLibraryPack[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try { setPacks((await stickersApi.library()).packs) }
    catch (cause) { setError(getUserFacingErrorMessage(cause, '表情库暂时无法读取')) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  if (status === 'unauthenticated') return <Screen edges={['top']}><View style={styles.center}><Text style={{ color: theme.colors.textMuted }}>登录后查看个人表情库</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(auth)/login')}><Text style={{ color: theme.colors.accent }}>去登录</Text></Pressable></View></Screen>
  if (loading && !packs.length) return <Screen edges={['top']}><View style={styles.center}><ActivityIndicator color={theme.colors.accent} /><Text style={{ color: theme.colors.textMuted }}>正在读取表情库…</Text></View></Screen>
  if (error && !packs.length) return <Screen edges={['top']}><ErrorView message={error} onRetry={() => void load()} /></Screen>

  return <Screen edges={['top']}>
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={{ color: theme.colors.accent }}>‹ 返回</Text></Pressable><Text style={[styles.headerTitle, { color: theme.colors.text }]}>我的表情库</Text><Pressable accessibilityRole="button" onPress={() => router.replace('/stickers')} style={styles.back}><Text style={{ color: theme.colors.accent }}>商店</Text></Pressable></View>
    <FlatList
      data={packs}
      keyExtractor={(item) => item.id}
      numColumns={2}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.colors.accent} />}
      ListHeaderComponent={error ? <Text accessibilityRole="alert" style={{ padding: 14, color: theme.colors.danger }}>{error}</Text> : <Text style={[styles.intro, { color: theme.colors.textMuted }]}>已添加到个人账户的真实表情包</Text>}
      ListEmptyComponent={<View style={styles.empty}><Text style={{ color: theme.colors.textMuted }}>表情库还是空的</Text><Pressable accessibilityRole="button" onPress={() => router.replace('/stickers')}><Text style={{ color: theme.colors.accent, marginTop: 10 }}>去商店看看</Text></Pressable></View>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/stickers/[packId]', params: { packId: item.id } })} style={[styles.pack, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <RemoteImage uri={item.coverUrl || item.iconUrl} label={item.name} style={styles.cover} />
        <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>{item.name}</Text>
        <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{item.stickerCount} 张 · {item.type === 'GIF' ? '动态' : '静态'}</Text>
      </Pressable>}
    />
  </Screen>
}

const styles = StyleSheet.create({
  header: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  back: { width: 64, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  intro: { padding: 16, fontSize: 13 },
  list: { paddingBottom: 24 },
  row: { gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  pack: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 8 },
  cover: { width: '100%', aspectRatio: 1, borderRadius: 5 },
  name: { fontSize: 14, fontWeight: '700', marginTop: 8 },
  meta: { fontSize: 12, marginTop: 4 },
  empty: { alignItems: 'center', padding: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
})
