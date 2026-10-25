import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ApiError, apiClient } from '@/src/api/client'
import { adminDirectorySearchPath, type AdminMobileModuleId } from '@/src/api/admin-center'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

type RecordItem = Record<string, unknown>

const MODULES: Record<AdminMobileModuleId, { title: string; description: string }> = {
  'content-safety': { title: '内容安全', description: '审核中心承接待审核帖子、评论与相关处理记录。' },
  users: { title: '用户管理', description: '按 UID、昵称或用户名搜索；不显示邮箱和电话。' },
  dashboard: { title: '数据面板', description: '读取后台统计接口返回的真实数据。' },
  content: { title: '内容管理', description: '查看板块并进入现有审核中心处理内容。' },
  materials: { title: '物料兑换', description: '搜索分页查看兑换订单；列表不展示收件地址和电话。' },
  entertainment: { title: '娱乐天空管理', description: '搜索现有歌词处方库记录。' },
  badges: { title: '成就管理', description: '搜索分页查看勋章目录与真实持有统计。' },
  admins: { title: '管理员管理', description: '输入 UID、昵称或用户名后才会查询；不会默认列出管理员。' },
  'easmusic-dog': { title: 'EasMusic 狗管理', description: '当前 Server 未发现对应的 Admin 页面、API 或数据模型。' },
  'updates-feedback': { title: '更新与反馈', description: '搜索分页查看真实用户反馈。移动端强制更新配置接口尚未提供。' },
}

function isRecord(value: unknown): value is RecordItem {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function recordsFrom(moduleId: AdminMobileModuleId, payload: unknown): RecordItem[] {
  if (!isRecord(payload)) return []
  const root = isRecord(payload.data) ? payload.data : payload
  const listKey = moduleId === 'users' ? 'users'
    : moduleId === 'admins' ? 'admins'
      : moduleId === 'materials' ? 'orders'
        : moduleId === 'badges' ? 'badges'
          : moduleId === 'entertainment' ? 'lyrics'
            : moduleId === 'updates-feedback' ? 'feedbacks'
              : 'boards'
  const list = root[listKey]
  return Array.isArray(list) ? list.filter(isRecord) : []
}

function paginationFrom(payload: unknown) {
  if (!isRecord(payload)) return { page: 1, hasMore: false }
  const root = isRecord(payload.data) ? payload.data : payload
  return {
    page: typeof root.page === 'number' ? root.page : 1,
    hasMore: root.hasMore === true,
  }
}

function textValue(value: unknown) {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function itemCopy(moduleId: AdminMobileModuleId, item: RecordItem) {
  if (moduleId === 'users' || moduleId === 'admins') {
    const name = textValue(item.displayName) || textValue(item.nickname) || textValue(item.username) || '未设置名称'
    return { title: `${name} · UID ${textValue(item.uid) || '—'}`, detail: [textValue(item.username), textValue(item.role), textValue(item.status)].filter(Boolean).join(' · ') }
  }
  if (moduleId === 'materials') {
    const material = isRecord(item.material) ? item.material : {}
    const user = isRecord(item.user) ? item.user : {}
    const title = textValue(material.name) || textValue(item.materialName) || textValue(item.title) || '物料兑换订单'
    return { title, detail: [textValue(item.status), `数量 ${textValue(item.quantity || item.count || 1)}`, `UID ${textValue(user.uid || item.userUid) || '—'}`, textValue(item.createdAt).slice(0, 10)].filter(Boolean).join(' · ') }
  }
  if (moduleId === 'badges') {
    return { title: textValue(item.name) || '未命名勋章', detail: [textValue(item.rarity), textValue(item.visibility), `持有 ${textValue(item.ownerCount || 0)}`].filter(Boolean).join(' · ') }
  }
  if (moduleId === 'entertainment') {
    return { title: textValue(item.songTitle) || '未命名歌曲', detail: textValue(item.text).replace(/\s+/g, ' ').slice(0, 120) }
  }
  if (moduleId === 'updates-feedback') {
    const user = isRecord(item.user) ? item.user : {}
    return { title: textValue(item.title) || textValue(item.type) || '用户反馈', detail: [textValue(item.status), `UID ${textValue(user.uid || item.uid) || '—'}`, textValue(item.content || item.message).replace(/\s+/g, ' ').slice(0, 120), textValue(item.createdAt).slice(0, 10)].filter(Boolean).join(' · ') }
  }
  return { title: textValue(item.name) || '未命名板块', detail: [textValue(item.slug), `帖子 ${textValue(item.postCount || 0)}`, item.isActive === false ? '已隐藏' : '开放'].filter(Boolean).join(' · ') }
}

function metricEntries(payload: unknown): [string, number][] {
  if (!isRecord(payload) || !isRecord(payload.stats)) return []
  const labels: Record<string, string> = {
    users: '用户总数', onlineUsers: '在线用户', todayUsers: '今日新增', posts: '帖子总数', todayPosts: '今日帖子',
    replies: '回复总数', todayReplies: '今日回复', todayCheckIns: '今日挂号',
  }
  return Object.entries(payload.stats).flatMap(([key, value]) => typeof value === 'number' && labels[key] ? [[labels[key], value]] : [])
}

export default function AdminModuleScreen() {
  const router = useRouter()
  const theme = useAppTheme()
  const access = useNativeAdminAccess()
  const { module: rawModule } = useLocalSearchParams<{ module: string }>()
  const moduleId = rawModule && rawModule in MODULES ? rawModule as AdminMobileModuleId : null
  const definition = moduleId ? MODULES[moduleId] : null
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [payload, setPayload] = useState<unknown>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchApplied, setSearchApplied] = useState(false)
  const requestSequence = useRef(0)

  const queryRequired = moduleId === 'users' || moduleId === 'admins' || moduleId === 'materials' || moduleId === 'badges' || moduleId === 'entertainment' || moduleId === 'updates-feedback'

  const load = useCallback(async (nextPage: number, refresh = false, submittedQuery = query, submittedStatus = status) => {
    if (!moduleId) return
    const normalized = submittedQuery.trim()
    if ((moduleId === 'users' || moduleId === 'admins') && !adminDirectorySearchPath(moduleId, normalized, nextPage)) {
      requestSequence.current += 1
      setPayload(null)
      setSearchApplied(false)
      setPage(1)
      setLoading(false)
      setRefreshing(false)
      setError(null)
      return
    }
    if (queryRequired && !normalized && !submittedStatus) {
      requestSequence.current += 1
      setPayload(null)
      setSearchApplied(false)
      setLoading(false)
      setRefreshing(false)
      return
    }
    const requestId = ++requestSequence.current
    setLoading(!refresh)
    setRefreshing(refresh)
    setError(null)
    try {
      let result: unknown
      if (moduleId === 'dashboard') result = await apiClient.get('/api/admin/dashboard', { authenticated: true })
      else if (moduleId === 'users' || moduleId === 'admins') {
        const path = adminDirectorySearchPath(moduleId, normalized, nextPage)
        if (!path) return
        result = await apiClient.get(path, { authenticated: true })
      } else if (moduleId === 'content') result = await apiClient.get(`/api/admin/boards?page=${nextPage}&limit=20`, { authenticated: true })
      else if (moduleId === 'materials') {
        const params = new URLSearchParams({ page: String(nextPage), pageSize: '20' })
        if (normalized) params.set('q', normalized)
        if (submittedStatus) params.set('status', submittedStatus)
        result = await apiClient.get(`/api/admin/material-redemptions/orders?${params.toString()}`, { authenticated: true })
      } else if (moduleId === 'badges') {
        const params = new URLSearchParams({ page: String(nextPage), pageSize: '20', q: normalized })
        result = await apiClient.get(`/api/admin/badges?${params.toString()}`, { authenticated: true })
      } else if (moduleId === 'entertainment') {
        const params = new URLSearchParams({ page: String(nextPage), pageSize: '20', q: normalized })
        result = await apiClient.get(`/api/admin/entertainment/lyrics?${params.toString()}`, { authenticated: true })
      } else if (moduleId === 'updates-feedback') {
        const params = new URLSearchParams({ page: String(nextPage), pageSize: '20' })
        if (normalized) params.set('q', normalized)
        if (submittedStatus) params.set('status', submittedStatus)
        result = await apiClient.get(`/api/admin/feedback?${params.toString()}`, { authenticated: true })
      } else {
        setPayload(null)
        return
      }
      if (requestId !== requestSequence.current) return
      setPayload(result)
      setPage(nextPage)
      setSearchApplied(true)
    } catch (cause) {
      if (requestId === requestSequence.current) setError(cause instanceof ApiError && cause.status === 403 ? '当前账号没有此模块权限' : cause instanceof Error ? cause.message : '管理数据暂时无法读取')
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [moduleId, query, queryRequired, status])

  useEffect(() => {
    if (queryRequired && !query.trim() && !status) {
      requestSequence.current += 1
      setPayload(null)
      setSearchApplied(false)
      setPage(1)
      setError(null)
      setLoading(false)
    }
  }, [moduleId, query, queryRequired, status])

  useEffect(() => {
    if (access === 'allowed' && !queryRequired && moduleId !== 'easmusic-dog') void load(1)
  }, [access, load, moduleId, queryRequired])

  const items = useMemo(() => moduleId && payload ? recordsFrom(moduleId, payload) : [], [moduleId, payload])
  const metrics = useMemo(() => metricEntries(payload), [payload])
  const pagination = useMemo(() => paginationFrom(payload), [payload])
  const title = definition?.title || '后台模块'
  const emptyMessage = queryRequired && !searchApplied ? '输入条件后点击搜索，不会默认加载完整列表。' : '暂无符合条件的记录。'

  return <Screen>
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回后台管理" onPress={() => router.back()} style={styles.headerButton}><Text style={[styles.backGlyph, { color: theme.colors.text }]}>‹</Text></Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.headerTitle, { color: theme.colors.text }]}>{title}</Text>
        <View style={styles.headerButton} />
      </View>
      {access === 'checking' ? <View style={styles.center}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      {access !== 'checking' && access !== 'allowed' ? <View style={styles.center}><Text style={[styles.message, { color: theme.colors.textMuted }]}>{access === 'denied' ? '无权访问后台管理' : '暂时无法验证后台权限'}</Text></View> : null}
      {access === 'allowed' && definition ? <>
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(page, true)} tintColor={theme.colors.accent} />} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.description, { color: theme.colors.textMuted }]}>{definition.description}</Text>
          {moduleId === 'content' ? <Pressable accessibilityRole="button" onPress={() => router.push('/admin/reviews')} style={[styles.actionRow, { borderColor: theme.colors.border }]}><Text style={[styles.actionText, { color: theme.colors.accent }]}>打开审核中心</Text><Text style={{ color: theme.colors.textMuted }}>›</Text></Pressable> : null}
          {moduleId === 'content-safety' ? <Pressable accessibilityRole="button" onPress={() => router.push('/admin/reviews')} style={[styles.actionRow, { borderColor: theme.colors.border }]}><Text style={[styles.actionText, { color: theme.colors.accent }]}>打开审核中心</Text><Text style={{ color: theme.colors.textMuted }}>›</Text></Pressable> : null}
          {moduleId === 'easmusic-dog' ? <View style={[styles.notice, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.itemTitle, { color: theme.colors.text }]}>SERVER_CAPABILITY_MISSING</Text><Text style={[styles.description, { color: theme.colors.textMuted }]}>当前 Server 源码中没有找到对应的管理页面/API/模型。本栏目不提供虚构数据或操作。</Text></View> : null}
          {queryRequired ? <>
            <View style={styles.searchBlock}>
              <TextInput accessibilityLabel={`搜索${title}`} value={query} onChangeText={setQuery} onSubmitEditing={() => { setPage(1); void load(1, false, query, status) }} returnKeyType="search" maxLength={80} placeholder={moduleId === 'users' || moduleId === 'admins' ? 'UID、昵称或用户名' : '搜索关键词'} placeholderTextColor={theme.colors.textMuted} style={[styles.searchInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} />
              <Pressable accessibilityRole="button" accessibilityLabel={`搜索${title}`} disabled={!query.trim() && !status} onPress={() => { setPage(1); void load(1, false, query, status) }} style={[styles.searchButton, { backgroundColor: theme.colors.accent, opacity: !query.trim() && !status ? 0.45 : 1 }]}><Text style={styles.searchButtonText}>搜索</Text></Pressable>
            </View>
            {(moduleId === 'materials' || moduleId === 'updates-feedback') ? <View style={styles.statusRow}>{(moduleId === 'materials'
              ? [['', '全部'], ['SUCCESS', '待核销'], ['REDEEMED', '已核销'], ['CANCELLED', '已取消'], ['EXPIRED', '已过期'], ['REFUNDED', '已退款']]
              : [['', '全部'], ['OPEN', '待处理'], ['PROCESSING', '处理中'], ['REPLIED', '已回复'], ['RESOLVED', '已解决']]
            ).map(([value, label]) => <Pressable key={value || 'all'} accessibilityRole="button" accessibilityState={{ selected: status === value }} onPress={() => setStatus(value)} style={[styles.statusChip, { borderColor: theme.colors.border, backgroundColor: status === value ? theme.colors.surfaceMuted : 'transparent' }]}><Text style={{ color: status === value ? theme.colors.text : theme.colors.textMuted }}>{label}</Text></Pressable>)}</View> : null}
          </> : null}
          {moduleId === 'updates-feedback' ? <Text style={[styles.inlineNotice, { color: theme.colors.textMuted }]}>更新版本与强制升级配置接口：SERVER_CAPABILITY_MISSING</Text> : null}
          {moduleId === 'entertainment' ? <Text style={[styles.inlineNotice, { color: theme.colors.textMuted }]}>当前列表接入真实歌词处方库；其他玩法配置仍由 Web Admin 对应页面维护。</Text> : null}
          {loading ? <View style={styles.centerInline}><ActivityIndicator color={theme.colors.accent} /></View> : null}
          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: '#B23B3B' }]}>{error}</Text> : null}
          {metrics.length ? <View style={styles.metrics}>{metrics.map(([label, value]) => <View key={label} style={[styles.metric, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.metricValue, { color: theme.colors.text }]}>{value.toLocaleString()}</Text><Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>{label}</Text></View>)}</View> : null}
          {items.map((item, index) => {
            const copy = itemCopy(moduleId || 'content', item)
            const key = textValue(item.id) || textValue(item.orderNo) || `${copy.title}-${index}`
            return <View key={key} style={[styles.record, { borderBottomColor: theme.colors.border }]}><Text style={[styles.itemTitle, { color: theme.colors.text }]} numberOfLines={2}>{copy.title}</Text><Text style={[styles.itemDetail, { color: theme.colors.textMuted }]} numberOfLines={3}>{copy.detail || '—'}</Text></View>
          })}
          {!loading && !error && !metrics.length && !items.length && moduleId !== 'easmusic-dog' ? <View style={styles.empty}><Text style={[styles.message, { color: theme.colors.textMuted }]}>{emptyMessage}</Text></View> : null}
          {queryRequired && searchApplied ? <View style={styles.pagination}><Pressable accessibilityRole="button" disabled={page <= 1 || loading} onPress={() => void load(page - 1)} style={[styles.pageButton, { borderColor: theme.colors.border, opacity: page <= 1 ? 0.4 : 1 }]}><Text style={{ color: theme.colors.text }}>上一页</Text></Pressable><Text style={[styles.itemDetail, { color: theme.colors.textMuted }]}>第 {pagination.page || page} 页</Text><Pressable accessibilityRole="button" disabled={!pagination.hasMore || loading} onPress={() => void load(page + 1)} style={[styles.pageButton, { borderColor: theme.colors.border, opacity: !pagination.hasMore ? 0.4 : 1 }]}><Text style={{ color: theme.colors.text }}>下一页</Text></Pressable></View> : null}
          {moduleId === 'dashboard' ? <Text style={[styles.inlineNotice, { color: theme.colors.textMuted }]}>热帖、板块和活跃用户摘要暂不在移动端展示；以上数字来自 /api/admin/dashboard。</Text> : null}
        </ScrollView>
      </> : null}
      {access === 'allowed' && !definition ? <View style={styles.center}><Text style={[styles.message, { color: theme.colors.textMuted }]}>后台模块不存在</Text></View> : null}
    </View>
  </Screen>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 32, lineHeight: 34 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  content: { padding: 16, paddingBottom: 32 },
  description: { fontSize: 13, lineHeight: 20 },
  searchBlock: { flexDirection: 'row', gap: 8, marginTop: 16 },
  searchInput: { flex: 1, minHeight: 46, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingHorizontal: 12, fontSize: 15 },
  searchButton: { minWidth: 68, minHeight: 46, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14 },
  searchButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  statusRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  statusChip: { minHeight: 40, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  actionRow: { minHeight: 50, marginTop: 14, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actionText: { fontSize: 14, fontWeight: '600' },
  inlineNotice: { fontSize: 12, lineHeight: 18, marginTop: 12 },
  notice: { marginTop: 18, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, gap: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  centerInline: { padding: 24, alignItems: 'center' },
  message: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
  error: { paddingVertical: 12, fontSize: 13, lineHeight: 19 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  metric: { width: '48%', minHeight: 82, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, justifyContent: 'center', gap: 5 },
  metricValue: { fontSize: 20, fontWeight: '700' },
  metricLabel: { fontSize: 12 },
  record: { minHeight: 64, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: 4 },
  itemTitle: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  itemDetail: { fontSize: 12, lineHeight: 18 },
  empty: { minHeight: 120, alignItems: 'center', justifyContent: 'center', padding: 24 },
  pagination: { minHeight: 56, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  pageButton: { minWidth: 88, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
})
