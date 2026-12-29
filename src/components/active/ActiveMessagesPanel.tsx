import { useEffect, useRef } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { useDirectMessages } from '@/src/features/direct-messages/DirectMessageProvider'
import { formatServerDate } from '@/src/lib/date'
import type { DirectConversation } from '@/src/types/directMessages'
import { useAppTheme } from '@/src/theme'

/**
 * Conversation list. Rows come from the app-level direct message store, so a
 * message that arrives while the user is anywhere else in the app is already on
 * screen the moment this panel is visible — no focus-triggered refetch needed.
 */
export function ActiveMessagesPanel({ active }: { active: boolean }) {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const {
    conversations,
    conversationsLoading,
    conversationsRefreshing,
    conversationsError,
    refreshConversations,
  } = useDirectMessages()
  const wasActive = useRef(false)
  const hasItems = conversations.length > 0

  useEffect(() => {
    if (status !== 'authenticated') return
    if (!active) {
      wasActive.current = false
      return
    }
    if (wasActive.current) return
    wasActive.current = true
    // Revalidate quietly on tab entry; the store already holds the live list.
    void refreshConversations({ silent: hasItems })
  }, [active, hasItems, refreshConversations, status])

  if (status !== 'authenticated') {
    return <View style={styles.root} testID="active-messages-panel">
      <ErrorView title="需要登录" message="登录后才能查看私信。" />
    </View>
  }

  const firstLoad = conversationsLoading && !hasItems

  return <View style={[styles.root, { backgroundColor: theme.colors.background }]} testID="active-messages-panel">
    {conversationsError && hasItems ? <View style={styles.inlineError}><Text style={[styles.inlineErrorText, { color: theme.colors.textMuted }]}>{conversationsError}</Text><Pressable accessibilityRole="button" onPress={() => void refreshConversations()}><Text style={{ color: theme.colors.accent }}>重试</Text></Pressable></View> : null}
    <FlatList<DirectConversation>
      contentContainerStyle={hasItems ? styles.list : styles.emptyList}
      data={conversations}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={firstLoad ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : conversationsError ? <ErrorView message={conversationsError} onRetry={() => void refreshConversations()} /> : <EmptyView message="暂无会话" />}
      onRefresh={() => void refreshConversations()}
      refreshing={conversationsRefreshing}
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
          <Avatar uid={item.otherUser.uid} label={item.otherUser.name} uri={item.otherUser.avatarUrl} size={48} />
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
