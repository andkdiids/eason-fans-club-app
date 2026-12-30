import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Screen } from '@/src/components/Screen'
import { ActiveContactsPanel } from '@/src/components/active/ActiveContactsPanel'
import { useAppTheme } from '@/src/theme'

export default function ContactsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const params = useLocalSearchParams<{ shareText?: string | string[]; shareTitle?: string | string[]; sharePostId?: string | string[]; shareGeneration?: string | string[] }>()
  const shareText = typeof params.shareText === 'string' && params.shareText.trim().length > 0 && params.shareText.length <= 1000 ? params.shareText : null
  const generation = typeof params.shareGeneration === 'string' && /^\d+$/.test(params.shareGeneration) ? Number(params.shareGeneration) : NaN
  const shareTask = shareText && typeof params.sharePostId === 'string' && params.sharePostId.trim() && params.sharePostId.length <= 191 && Number.isSafeInteger(generation) ? { postId: params.sharePostId, generation } : null
  const shareTitle = typeof params.shareTitle === 'string' && params.shareTitle.trim() ? params.shareTitle.slice(0, 80) : '分享内容'

  return <Screen edges={['top']}>
    <View style={styles.root}>
      <View style={styles.topBar}><Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>{shareText ? '选择好友' : '通讯录'}</Text><View style={styles.headerActions}>{shareText ? null : <><Pressable onPress={() => router.push('/messages')}><Text style={{ color: theme.colors.accent }}>私信</Text></Pressable><Pressable onPress={() => router.push('/friend-requests')}><Text style={{ color: theme.colors.accent }}>新的朋友</Text></Pressable></>}</View></View>
      <ActiveContactsPanel active shareText={shareText} shareTitle={shareTitle} shareTask={shareTask} hideEntryLinks />
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '800' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
})
