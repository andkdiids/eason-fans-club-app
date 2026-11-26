import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { directMessagesApi } from '@/src/api/direct-messages'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { formatServerDate } from '@/src/lib/date'
import type { DirectConversation } from '@/src/types/directMessages'
import { useAppTheme } from '@/src/theme'

function errorCopy(error: unknown) {
  if (error instanceof ApiError && error.status === 401) return '登录状态已失效，请重新登录。'
  return getUserFacingErrorMessage(error, '私信暂时无法加载')
}

export function ActiveMessagesPanel({ active }: { active: boolean }) {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const [items, setItems] = useState<DirectConversation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestSerial = useRef(0)
  const hasItemsRef = useRef(false)
  const hasLoadedRef = useRef(false)

  const load = useCallback(async (refresh = false) => {
    const serial = ++requestSerial.current
    if (refresh) setRefreshing(true)
    else if (!hasItemsRef.current) setLoading(true)
    setError(null)
    try {
      const conversations = await directMessagesApi.list()
      if (serial === requestSerial.current) {
        hasItemsRef.current = conversations.length > 0
        setItems(conversations)
      }
    } catch (cause) {
      if (serial === requestSerial.current) setError(errorCopy(cause))
    } finally {
      if (serial === requestSerial.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    if (status !== 'authenticated') return
    if (!active && hasLoadedRef.current) return
    hasLoadedRef.current = true
    void load()
  }, [active, load, status])

  if (status !== 'authenticated') {
    return <View style={styles.root} testID="active-messages-panel">
      <ErrorView title="需要登录" message="登录后才能查看私信。" />
    </View>
  }

  return <View style={[styles.root, { backgroundColor: theme.colors.background }]} testID="active-messages-panel">
    {error && items.length ? <View style={styles.inlineError}><Text style={[styles.inlineErrorText, { color: theme.colors.textMuted }]}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load(true)}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable></View> : null}
    <FlatList
      contentContainerStyle={items.length ? styles.list : styles.emptyList}
      data={items}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : error ? <ErrorView message={error} onRetry={() => void load(true)} /> : <EmptyView message="暂无会话" />}
      onRefresh={() => void load(true)}
      refreshing={refreshing}
      renderItem={({ item }) => {
        const preview = item.latestMessage?.preview || '暂无消息'
        const time = item.latestMessage?.createdAt || item.lastMessageAt
        return <Pressable
          accessibilityRole="button"
          accessibilityLabel={`与${item.otherUser.name}的私信${item.unreadCount ? `，${item.unreadCount}条未读` : ''}`}
          onPress={() => router.push({ pathname: '/messages/[conversationId]', params: {
            conversationId: item.id,
            peerName: item.otherUser.name,
            peerAvatar: item.otherUser.avatarUrl || '',
            peerUid: String(item.otherUser.uid),
          } })}
          style={({ pressed }) => [styles.row, { borderBottomColor: theme.colors.border, opacity: pressed ? 0.7 : 1 }]}
        >
          <Avatar label={item.otherUser.name} uri={item.otherUser.avatarUrl} size={48} />
          <View style={styles.rowCopy}>
            <View style={styles.rowTop}>
              <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>{item.otherUser.name}</Text>
              {time ? <Text style={[styles.time, { color: theme.colors.textMuted }]}>{formatServerDate(time)}</Text> : null}
            </View>
            <Text numberOfLines={1} style={[styles.preview, { color: theme.colors.textMuted }]}>{preview}</Text>
          </View>
          {item.unreadCount > 0 ? <View accessibilityLabel={`${item.unreadCount}条未读`} style={[styles.unread, { backgroundColor: theme.colors.accent }]}><Text style={[styles.unreadText, { color: theme.colors.mediaOverlayText }]}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</Text></View> : null}
        </Pressable>
      }}
    />
  </View>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  inlineError: { marginHorizontal: 16, paddingVertical: 9, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inlineErrorText: { flex: 1, fontSize: 12 },
  list: { paddingTop: 4, paddingBottom: 24 },
  emptyList: { flexGrow: 1, justifyContent: 'center', paddingBottom: 24 },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, gap: 11 },
  rowCopy: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 15, fontWeight: '700' },
  time: { fontSize: 11 },
  preview: { marginTop: 7, fontSize: 13 },
  unread: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  unreadText: { fontSize: 10, fontWeight: '700' },
  spinner: { paddingVertical: 32 },
})
