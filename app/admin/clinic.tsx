import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Pressable, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { clinicAdminApi, type ClinicChange, type ClinicItem, type ClinicTab } from '@/src/api/clinic-admin'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

const tabs: { id: ClinicTab; label: string }[] = [
  { id: 'records', label: '病例' }, { id: 'consultations', label: '会诊' }, { id: 'reports', label: '举报' },
]

export default function ClinicAdminScreen() {
  const theme = useAppTheme()
  const router = useRouter()
  const access = useNativeAdminAccess()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<ClinicTab>('records')
  const [items, setItems] = useState<ClinicItem[]>([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [denied, setDenied] = useState(false)
  const [error, setError] = useState('')
  const generation = useRef(0)
  const saving = useRef(false)

  const load = useCallback(async (next: number) => {
    if (access !== 'allowed') return
    const id = ++generation.current
    setLoading(true)
    setError('')
    try {
      const result = await clinicAdminApi.list(tab, next, query)
      if (id !== generation.current) return
      setDenied(false)
      setItems(previous => next === 1 ? result.items : [...previous, ...result.items.filter(row => !previous.some(old => old.id === row.id))])
      setPage(result.page)
      setTotalPages(result.totalPages)
    } catch (cause) {
      if (id !== generation.current) return
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        setItems([])
        setDenied(true)
      }
      setError(getUserFacingErrorMessage(cause, '门诊管理记录暂不可用'))
    } finally {
      if (id === generation.current) setLoading(false)
    }
  }, [access, tab, query])

  useFocusEffect(useCallback(() => {
    void load(1)
    return () => { generation.current++ }
  }, [load]))

  const confirm = (title: string, change: ClinicChange) => {
    if (busy || loading || denied || access !== 'allowed') return
    const message = 'action' in change && change.action === 'remove-reported-consultation'
      ? '会诊将从有效统计及排行榜移除，举报将标记为已处理。系统会记录本次操作。'
      : '确认后由服务器执行，请核对目标记录和状态。'
    Alert.alert(title, message, [
      { text: '取消', style: 'cancel' },
      { text: '确认', style: 'destructive', onPress: () => {
        if (saving.current) return
        saving.current = true
        setBusy(true)
        void clinicAdminApi.update(change).then(() => load(1)).catch((cause: unknown) => {
          if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
            setItems([])
            setDenied(true)
          }
          setError(getUserFacingErrorMessage(cause, '操作未完成，请刷新后确认记录状态'))
        }).finally(() => {
          saving.current = false
          setBusy(false)
        })
      } },
    ])
  }

  const button = (title: string, action: () => void, disabled = false) => (
    <Pressable key={title} accessibilityRole="button" disabled={disabled} onPress={action}
      style={{ paddingVertical: 10, paddingHorizontal: 10, opacity: disabled ? 0.5 : 1 }}>
      <Text style={{ color: theme.colors.accent }}>{title}</Text>
    </Pressable>
  )
  const allowed = access === 'allowed' && !denied
  return <Screen>
    <View style={{ flex: 1, backgroundColor: theme.colors.background, padding: 16, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {button('返回', () => router.back())}
        <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: '700', color: theme.colors.text }}>门诊部管理</Text>
      </View>
      {access === 'checking' ? <ActivityIndicator color={theme.colors.accent} /> : null}
      {!allowed && access !== 'checking' ? <Text style={{ color: theme.colors.textMuted }}>{error || '暂时无法验证门诊部管理权限'}</Text> : null}
      {allowed ? <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TextInput
            accessibilityLabel="按 UID、昵称或内容搜索"
            placeholder="UID、昵称或内容"
            placeholderTextColor={theme.colors.textMuted}
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={() => setQuery(search.trim())}
            returnKeyType="search"
            style={{ flex: 1, color: theme.colors.text, borderColor: theme.colors.border, borderWidth: 1, padding: 8 }}
          />
          {button('搜索', () => setQuery(search.trim()), busy || loading)}
          {query ? button('清除', () => { setSearch(''); setQuery('') }, busy || loading) : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {tabs.map(option => button(option.label, () => {
            setItems([])
            setPage(0)
            setTab(option.id)
          }, busy || option.id === tab))}
        </View>
        {error ? <Text accessibilityRole="alert" style={{ color: theme.colors.textMuted }}>{error}</Text> : null}
        <FlatList data={items} keyExtractor={item => item.id} refreshing={loading} onRefresh={() => { void load(1) }}
          ListEmptyComponent={!loading ? <Text style={{ color: theme.colors.textMuted }}>暂无记录</Text> : null}
          ListFooterComponent={page > 0 && page < totalPages ? <Pressable
            accessibilityRole="button" disabled={loading || busy} onPress={() => { void load(page + 1) }}
            style={{ paddingVertical: 10, paddingHorizontal: 10, opacity: loading || busy ? 0.5 : 1 }}>
            <Text style={{ color: theme.colors.accent }}>加载更多</Text>
          </Pressable> : null}
          renderItem={({ item }) => {
            const report = 'reason' in item ? item : null
            const target = 'content' in item ? item : item.consultation ?? item.record
            const counts = target && [
              target.consultationCount != null && `会诊 ${target.consultationCount}`,
              target.aspirinCount != null && `药丸 ${target.aspirinCount}`,
              target.mouthpieceCount != null && `嘴替 ${target.mouthpieceCount}`,
              target.reportCount != null && `举报 ${target.reportCount}`,
            ].filter(Boolean).join(' · ')
            return <View style={{ borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, borderRadius: 8, padding: 12, marginBottom: 10 }}>
              <Text style={{ color: theme.colors.text }}>{target?.content || '关联内容不可用'}</Text>
              <Text style={{ color: theme.colors.textMuted }}>{item.id} · {item.status}</Text>
              {item.createdAt ? <Text style={{ color: theme.colors.textMuted }}>{new Date(item.createdAt).toLocaleString('zh-CN')}</Text> : null}
              {target?.identityMode ? <Text style={{ color: theme.colors.textMuted }}>
                前台身份：{target.identityMode === 'ANONYMOUS' ? target.publicDisplayName || '匿名' : target.author?.nickname || '公开'}
              </Text> : null}
              {target?.author ? <Text style={{ color: theme.colors.textMuted }}>作者：{target.author.nickname || '用户'}（UID {target.author.uid}）</Text> : null}
              {report?.reporter ? <Text style={{ color: theme.colors.textMuted }}>举报人：{report.reporter.nickname || '用户'}（UID {report.reporter.uid}）</Text> : null}
              {target?.categoryLabel ? <Text style={{ color: theme.colors.textMuted }}>{[target.categoryLabel, target.needLabel].filter(Boolean).join(' · ')}</Text> : null}
              {target?.recordId ? <Text style={{ color: theme.colors.textMuted }}>所属病例：{target.recordId}</Text> : null}
              {counts ? <Text style={{ color: theme.colors.textMuted }}>{counts}</Text> : null}
              {report ? <Text style={{ color: theme.colors.textMuted }}>{report.reason}{report.detail ? ' · ' + report.detail : ''}</Text> : null}
              {report?.handledBy && report.handledAt ? <Text style={{ color: theme.colors.textMuted }}>
                最近处理：{report.handledBy.nickname || '管理员'}（UID {report.handledBy.uid}） · {new Date(report.handledAt).toLocaleString('zh-CN')}
              </Text> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {report?.consultation?.status === 'ACTIVE' ? button('删除被举报会诊', () => confirm('确认删除被举报会诊', {
                  action: 'remove-reported-consultation', reportId: report.id,
                }), busy || loading) : null}
                {report ? ([
                  ['标记已处理', 'RESOLVED'], ['驳回', 'REJECTED'], ['恢复待处理', 'PENDING'],
                ] as const).map(([title, status]) => button(title, () => confirm(title, { action: 'report', reportId: report.id, status }), busy || loading || report.status === status))
                  : ([
                    ['恢复', 'ACTIVE'], ['隐藏', 'HIDDEN'], ['删除', 'DELETED'], ['下架', 'REMOVED'],
                  ] as const).map(([title, status]) => button(title, () => confirm(title, { target: tab === 'consultations' ? 'consultation' : 'record', id: item.id, status }), busy || loading || item.status === status))}
              </View>
            </View>
          }} />
      </> : null}
    </View>
  </Screen>
}
