import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, FlatList, Pressable, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ApiError, apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { useAuth } from '@/src/auth/AuthProvider'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

type Reply = {
  id: string; content: string; createdAt: string; isDeleted: boolean; moderationStatus: string; moderationReason: string | null
  User: { uid: number; nickname: string }; Post: { id: string; title: string }
  Report: { id: string; status: string; reason: string }[]
  AdminAction: { id: string; action: string; reason: string | null; createdAt: string }[]
}
const path = '/api/admin/replies'

function Button({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const theme = useAppTheme()
  return <Pressable accessibilityRole="button" disabled={disabled}
    onPress={onPress} style={{ padding: 8, opacity: disabled ? 0.5 : 1 }}><Text style={{ color: theme.colors.accent }}>{label}</Text></Pressable>
}

function ReplyWorkbench() {
  const theme = useAppTheme()
  const [items, setItems] = useState<Reply[]>([])
  const [query, setQuery] = useState('')
  const [keyword, setKeyword] = useState('')
  const [state, setState] = useState('active')
  const [reported, setReported] = useState(false)
  const [selected, setSelected] = useState('')
  const [reason, setReason] = useState('')
  const [cursor, setCursor] = useState({ page: 1, hasMore: false })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const generation = useRef(0)
  const mutation = useRef(false)
  const handleError = useCallback((cause: unknown) => {
    if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
      setItems([])
      setSelected('')
      setReason('')
      setCursor({ page: 1, hasMore: false })
    }
    setError(getUserFacingErrorMessage(cause, '评论管理操作失败，请重试'))
  }, [])
  const load = useCallback(async (page = 1) => {
    const sequence = ++generation.current
    const params = new URLSearchParams({ keyword, state, reported: reported ? '1' : '0', page: String(page) })
    setLoading(true)
    setError('')
    try {
      const result = await apiClient.get<{ items: Reply[]; page: number; hasMore: boolean }>(path + '?' + params, { authenticated: true })
      if (sequence !== generation.current) return
      setItems(previous => [...new Map([...(page === 1 ? [] : previous), ...result.items].map(item => [item.id, item])).values()])
      setCursor({ page: result.page, hasMore: result.hasMore })
    } catch (cause) {
      if (sequence === generation.current) handleError(cause)
    } finally {
      if (sequence === generation.current) setLoading(false)
    }
  }, [keyword, state, reported, handleError])
  useEffect(() => {
    void load()
    return () => { generation.current++ }
  }, [load])

  const remove = (item: Reply) => Alert.alert('确认删除评论', '服务器会按现有评论删除规则处理回复串，并记录操作。', [
    { text: '取消', style: 'cancel' },
    { text: '删除', style: 'destructive', onPress: () => {
      if (mutation.current) return
      mutation.current = true
      setSaving(true)
      void apiClient.request(path + '?' + new URLSearchParams({ id: item.id }), {
        method: 'DELETE', authenticated: true, body: { reason: reason.trim() },
      }).then(async () => {
        setSelected('')
        setReason('')
        await load()
      }).catch(async cause => {
        if (cause instanceof ApiError && (cause.status === 409 || cause.status === 404)) {
          setSelected('')
          setReason('')
          await load()
        }
        handleError(cause)
      }).finally(() => { mutation.current = false; setSaving(false) })
    } },
  ])
  return <FlatList data={items} keyExtractor={item => item.id} refreshing={loading} onRefresh={() => { if (!saving) void load() }}
    contentContainerStyle={{ padding: 16, gap: 10 }}
    ListHeaderComponent={<View style={{ gap: 6 }}>
      <TextInput accessibilityLabel="搜索评论" placeholder="评论、作者或帖子 ID" placeholderTextColor={theme.colors.textMuted}
        value={query} onChangeText={setQuery} editable={!saving} maxLength={80} returnKeyType="search"
        onSubmitEditing={() => setKeyword(query.trim())} style={{ padding: 8, color: theme.colors.text, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Button label="搜索" onPress={() => { if (query.trim() === keyword) void load(); else setKeyword(query.trim()) }} disabled={saving} />
        {([['active', '未删除'], ['deleted', '已删除'], ['all', '全部']] as const).map(([value, label]) =>
          <Button key={value} label={label} onPress={() => { setItems([]); setSelected(''); setReason(''); setCursor({ page: 1, hasMore: false }); setState(value) }} disabled={state === value || saving} />)}
        <Button label={reported ? '取消举报筛选' : '仅被举报'} onPress={() => { setItems([]); setSelected(''); setReason(''); setCursor({ page: 1, hasMore: false }); setReported(value => !value) }} disabled={saving} />
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{error}</Text> : null}
    </View>}
    ListEmptyComponent={!loading && !error ? <Text style={{ color: theme.colors.textMuted }}>暂无评论</Text> : null}
    ListFooterComponent={error ? <Button label="重试" onPress={() => { void load() }} disabled={loading || saving} /> : cursor.hasMore ? <Button label="加载更多" onPress={() => { void load(cursor.page + 1) }} disabled={loading || saving} /> : null}
    renderItem={({ item }) => <View style={{ borderWidth: 1, borderRadius: 8, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, padding: 12, gap: 5 }}>
      <Text style={{ color: theme.colors.text }}>{item.User.nickname || '用户'} · UID {item.User.uid}</Text>
      <Text style={{ color: theme.colors.textMuted }}>{item.Post.title || item.Post.id} · {new Date(item.createdAt).toLocaleString('zh-CN')}</Text>
      <Text style={{ color: theme.colors.textMuted }}>{item.isDeleted ? '已删除' : item.moderationStatus}</Text>
      <Text numberOfLines={selected === item.id ? undefined : 3} style={{ color: theme.colors.text }}>{item.content}</Text>
      <Button label={selected === item.id ? '收起详情' : '查看详情'} onPress={() => { setSelected(selected === item.id ? '' : item.id); setReason('') }} disabled={saving} />
      {selected === item.id ? <>
        {item.moderationReason ? <Text style={{ color: theme.colors.textMuted }}>{item.moderationReason}</Text> : null}
        {item.Report.map(report => <Text key={report.id} style={{ color: theme.colors.textMuted }}>举报 · {report.status} · {report.reason}</Text>)}
        {item.AdminAction.map(action => <Text key={action.id} style={{ color: theme.colors.textMuted }}>{new Date(action.createdAt).toLocaleString('zh-CN')} · {action.action} · {action.reason}</Text>)}
        {!item.isDeleted ? <>
          <TextInput accessibilityLabel="删除原因" placeholder="删除原因" placeholderTextColor={theme.colors.textMuted} value={reason}
            editable={!saving} maxLength={180} onChangeText={setReason} style={{ padding: 8, color: theme.colors.text, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8 }} />
          <Button label="删除评论" onPress={() => remove(item)} disabled={saving || !reason.trim()} />
        </> : null}
      </> : null}
    </View>}
  />
}

export default function AdminRepliesScreen() {
  const { user, status } = useAuth()
  const access = useNativeAdminAccess()
  const router = useRouter()
  const theme = useAppTheme()
  return <Screen>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ padding: 16 }}>
      <Text style={{ color: theme.colors.accent }}>‹ 评论管理</Text>
    </Pressable>
    {access === 'allowed' && status === 'authenticated' && user?.id ? <ReplyWorkbench key={user.id} /> : null}
  </Screen>
}
