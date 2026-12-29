import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { phase4Api } from '@/src/api/phase4'
import { useAuth } from '@/src/auth/AuthProvider'
import { Avatar } from '@/src/components/Avatar'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { profileRouteForUid } from '@/src/lib/user-identity'
import type { FriendRequest } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

export default function FriendRequestsScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const { status } = useAuth()
  const [tab, setTab] = useState<'received' | 'sent'>('received')
  const [received, setReceived] = useState<FriendRequest[]>([])
  const [sent, setSent] = useState<FriendRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)
    try {
      const [incoming, outgoing] = await Promise.all([phase4Api.receivedRequests(), phase4Api.sentRequests()])
      setReceived(incoming.requests)
      setSent(outgoing.requests)
    } catch (error) {
      setErrorMessage(getUserFacingErrorMessage(error, '好友申请暂时无法加载'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])
  useEffect(() => { if (status === 'authenticated') void load() }, [load, status])

  const decide = async (requestId: string, action: 'accept' | 'reject') => {
    setBusyId(requestId)
    try {
      if (action === 'accept') await phase4Api.acceptFriendRequest(requestId)
      else await phase4Api.rejectFriendRequest(requestId)
      await load(true)
    } catch (error) {
      setErrorMessage(getUserFacingErrorMessage(error, '好友申请操作失败'))
    } finally { setBusyId(null) }
  }

  if (status !== 'authenticated') return <Screen><ErrorView title="需要登录" message="登录后才能查看好友申请。" /></Screen>
  const rows = tab === 'received' ? received : sent
  return <Screen edges={['top']}>
    <View style={styles.topBar}><Pressable onPress={() => router.back()}><Text style={[styles.back, { color: theme.colors.accent }]}>‹ 返回</Text></Pressable><Text style={[styles.title, { color: theme.colors.text }]}>好友申请</Text><View style={styles.spacer} /></View>
    <View style={styles.tabs}><Pressable onPress={() => setTab('received')} style={[styles.tab, { borderColor: tab === 'received' ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: tab === 'received' ? theme.colors.accent : theme.colors.textMuted }}>收到的 {received.length || ''}</Text></Pressable><Pressable onPress={() => setTab('sent')} style={[styles.tab, { borderColor: tab === 'sent' ? theme.colors.accent : theme.colors.border }]}><Text style={{ color: tab === 'sent' ? theme.colors.accent : theme.colors.textMuted }}>发出的</Text></Pressable></View>
    <FlatList
      data={rows}
      keyExtractor={(item) => item.id}
      contentContainerStyle={rows.length ? styles.list : styles.emptyList}
      ListEmptyComponent={loading ? <ActivityIndicator color={theme.colors.accent} style={styles.spinner} /> : errorMessage ? <ErrorView message={errorMessage} onRetry={() => void load(true)} /> : <EmptyView message={tab === 'received' ? '暂无新的好友申请' : '暂无发出的好友申请'} />}
      onRefresh={() => void load(true)}
      refreshing={refreshing}
      renderItem={({ item }) => {
        const person = tab === 'received' ? item.sender : item.receiver
        if (!person) return null
        return <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Pressable style={styles.person} onPress={() => { const route = profileRouteForUid(person.uid); if (route) router.push(route) }}><Avatar uid={person.uid} label={person.nickname} uri={person.avatarUrl || person.profile?.avatarUrl} /><View style={styles.personText}><Text style={[styles.name, { color: theme.colors.text }]}>{person.nickname}</Text><Text style={[styles.meta, { color: theme.colors.textMuted }]}>UID {person.uid} · {item.reason || item.message || '未填写申请理由'}</Text></View></Pressable>{tab === 'received' ? <View style={styles.actions}><Pressable disabled={busyId === item.id} onPress={() => void decide(item.id, 'accept')} style={[styles.accept, { backgroundColor: theme.colors.accent }]}><Text style={styles.acceptText}>{busyId === item.id ? '处理中…' : '接受'}</Text></Pressable><Pressable disabled={busyId === item.id} onPress={() => void decide(item.id, 'reject')} style={[styles.reject, { borderColor: theme.colors.border }]}><Text style={{ color: theme.colors.textMuted }}>拒绝</Text></Pressable></View> : <Text style={[styles.status, { color: theme.colors.textMuted }]}>{item.status === 'PENDING' ? '等待对方处理' : item.status}</Text>}</View>
      }}
    />
  </Screen>
}

const styles = StyleSheet.create({
  topBar: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: 15, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '800' },
  spacer: { width: 48 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderBottomWidth: 2 },
  list: { paddingBottom: 24 },
  emptyList: { flexGrow: 1 },
  spinner: { paddingVertical: 30 },
  card: { marginHorizontal: 16, marginBottom: 10, padding: 14, borderWidth: 1, borderRadius: 2 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  personText: { flex: 1 },
  name: { fontWeight: '700', fontSize: 15 },
  meta: { marginTop: 5, lineHeight: 19, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  accept: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 2 },
  acceptText: { color: '#fff', fontWeight: '700' },
  reject: { flex: 1, alignItems: 'center', paddingVertical: 8, borderWidth: 1, borderRadius: 2 },
  status: { marginTop: 12, fontSize: 13 },
})
