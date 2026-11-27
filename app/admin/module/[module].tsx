import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { getUserFacingErrorMessage,  ApiError, apiClient  } from '@/src/api/client'
import { adminDirectorySearchPath, nativeAdminScope, type AdminMobileModuleId } from '@/src/api/admin-center'
import { adminWorkbenchApi, profileSettings } from '@/src/api/admin-workbench'
import { buildProfileIdentityPatch, profileIdentityDraft } from '@/src/lib/admin-profile-identity'
import { AdminRecordActionSheet, type AdminActionKind } from '@/src/components/admin/AdminRecordActionSheet'
import { Screen } from '@/src/components/Screen'
import { useNativeAdminAccess } from '@/src/components/useNativeAdminAccess'
import { useAppTheme } from '@/src/theme'

type RecordItem = Record<string, unknown>

const MODULES: Partial<Record<Exclude<AdminMobileModuleId, 'activities'>, { title: string; description: string }>> = {
  'content-safety': { title: '内容安全', description: '审核中心承接待审核帖子、评论与相关处理记录。' },
  users: { title: '用户管理', description: '按 UID、昵称或用户名搜索；不显示邮箱和电话。' },
  dashboard: { title: '数据面板', description: '查看平台运行情况与近期数据。' },
  content: { title: '内容管理', description: '查看板块并进入现有审核中心处理内容。' },
  materials: { title: '物料兑换', description: '搜索分页查看兑换订单；列表不展示收件地址和电话。' },
  entertainment: { title: '娱乐天空管理', description: '搜索现有歌词处方库记录。' },
  badges: { title: '成就管理', description: '搜索分页查看勋章目录与真实持有统计。' },
  admins: { title: '管理员管理', description: '输入 UID、昵称或用户名后才会查询；不会默认列出管理员。' },
  'easmusic-dog': { title: 'EasMusic 管理', description: '暂未开放，后续开放后可在此管理。' },
  'updates-feedback': { title: '更新与反馈', description: '搜索并查看用户反馈与版本更新记录。' },
}

function isRecord(value: unknown): value is RecordItem {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function recordsFrom(moduleId: AdminMobileModuleId, payload: unknown): RecordItem[] {
  if (!isRecord(payload)) return []
  const root = isRecord(payload.data) ? payload.data : payload
  if (moduleId === 'updates-feedback' && Array.isArray(root.changelogs)) return root.changelogs.filter(isRecord)
  if (moduleId === 'content' && Array.isArray(root.topics)) return root.topics.filter(isRecord)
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
    if (item.type === 'UPDATE' || item.version) return { title: `${textValue(item.version)} · ${textValue(item.title) || '更新日志'}`, detail: [textValue(item.statusLabel || item.status), textValue(item.typeLabel || item.type), textValue(item.createdAt).slice(0, 10)].filter(Boolean).join(' · ') }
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
  const moduleId = rawModule && rawModule in MODULES ? rawModule as Exclude<AdminMobileModuleId, 'activities'> : null
  const definition = moduleId ? MODULES[moduleId] : null
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [newestFirst, setNewestFirst] = useState(false)
  const [page, setPage] = useState(1)
  const [payload, setPayload] = useState<unknown>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchApplied, setSearchApplied] = useState(false)
  const [contentView, setContentView] = useState<'boards' | 'topics'>('boards')
  const [updatesView, setUpdatesView] = useState<'feedback' | 'changelog'>('feedback')
  const [selectedItem, setSelectedItem] = useState<RecordItem | null>(null)
  const [selectedDetail, setSelectedDetail] = useState<RecordItem | null>(null)
  const [actionDraft, setActionDraft] = useState<Record<string, string>>({})
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [adminPermissions, setAdminPermissions] = useState<string[]>([])
  const [recordSheetOpen, setRecordSheetOpen] = useState(false)
  const actionBusyRef = useRef(false)
  const detailSequence = useRef(0)
  const requestSequence = useRef(0)

  const queryRequired = moduleId === 'users' || moduleId === 'admins' || moduleId === 'materials' || moduleId === 'badges' || moduleId === 'entertainment' || moduleId === 'updates-feedback'
  const queryRequiredNow = queryRequired && !(moduleId === 'updates-feedback' && updatesView === 'changelog')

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
    if (queryRequiredNow && !normalized && !submittedStatus) {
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
        const path = adminDirectorySearchPath(moduleId, normalized, nextPage, newestFirst)
        if (!path) return
        result = await apiClient.get(path, { authenticated: true })
      } else if (moduleId === 'content') result = contentView === 'topics'
        ? await adminWorkbenchApi.topics()
        : await apiClient.get(`/api/admin/boards?page=${nextPage}&limit=20`, { authenticated: true })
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
      } else if (moduleId === 'updates-feedback' && updatesView === 'changelog') result = await adminWorkbenchApi.changelogs()
      else if (moduleId === 'updates-feedback') {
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
      if (requestId === requestSequence.current) {
        if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
          setPayload(null)
          setSelectedItem(null)
          setSelectedDetail(null)
          setActionDraft({})
          setRecordSheetOpen(false)
        }
        setError(cause instanceof ApiError && cause.status === 403 ? '当前账号没有此模块权限' : getUserFacingErrorMessage(cause, '管理数据暂时无法读取'))
      }
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [contentView, moduleId, newestFirst, query, queryRequiredNow, status, updatesView])

  useEffect(() => {
    if (queryRequiredNow && !query.trim() && !status) {
      requestSequence.current += 1
      setPayload(null)
      setSearchApplied(false)
      setPage(1)
      setError(null)
      setLoading(false)
    }
  }, [contentView, moduleId, query, queryRequiredNow, status, updatesView])

  useEffect(() => {
    if (access === 'allowed' && (!queryRequiredNow || (moduleId === 'updates-feedback' && updatesView === 'changelog')) && moduleId !== 'easmusic-dog') void load(1)
  }, [access, load, moduleId, queryRequiredNow, updatesView])

  const items = useMemo(() => moduleId && payload ? recordsFrom(moduleId, payload) : [], [moduleId, payload])
  const metrics = useMemo(() => metricEntries(payload), [payload])
  const pagination = useMemo(() => paginationFrom(payload), [payload])
  const title = definition?.title || '后台模块'
  const emptyMessage = queryRequiredNow && !searchApplied ? '输入条件后点击搜索，不会默认加载完整列表。' : '暂无符合条件的记录。'

  const setDraftValue = (key: string, value: string) => setActionDraft((current) => ({ ...current, [key]: value }))
  const openRecord = (item: RecordItem) => {
    const detailRequest = ++detailSequence.current
    setSelectedItem(item)
    setSelectedDetail(null)
    setActionError(null)
    setActionMessage(null)
    setRecordSheetOpen(true)
    const initialDraft: Record<string, string> = {}
    if (moduleId === 'entertainment') {
      initialDraft.songTitle = textValue(item.songTitle)
      initialDraft.albumTitle = textValue(item.albumTitle)
      initialDraft.text = textValue(item.text)
      initialDraft.enabled = String(item.enabled !== false)
    }
    if (moduleId === 'updates-feedback' && updatesView === 'feedback') initialDraft.status = textValue(item.status) || 'OPEN'
    if (moduleId === 'updates-feedback' && updatesView === 'changelog') {
      initialDraft.title = textValue(item.title)
      initialDraft.content = textValue(item.content)
      initialDraft.status = textValue(item.status) || 'DRAFT'
      initialDraft.type = textValue(item.type) || 'IMPROVEMENT'
      initialDraft.publishNow = 'false'
    }
    if (moduleId === 'content' && contentView === 'topics') {
      initialDraft.name = textValue(item.name)
      initialDraft.isOfficial = String(item.isOfficial === true)
      initialDraft.description = textValue(item.description)
    }
    if (moduleId === 'admins') {
      initialDraft.adminUserId = textValue(item.id)
      setAdminPermissions(Array.isArray(item.permissions) ? item.permissions.filter((value): value is string => typeof value === 'string') : [])
    } else setAdminPermissions([])
    setActionDraft(initialDraft)
    const id = textValue(item.id)
    if (!id) return
    let request: Promise<unknown> | null = null
    if (moduleId === 'users') request = adminWorkbenchApi.userDetail(id)
    else if (moduleId === 'updates-feedback' && updatesView === 'feedback') request = adminWorkbenchApi.feedbackDetail(id)
    if (request) void request.then((result) => {
      if (detailRequest !== detailSequence.current) return
      const root = isRecord(result) ? result : {}
      const next = isRecord(root.preview) ? root.preview : isRecord(root.feedback) ? root.feedback : isRecord(root.user) ? root.user : root
      setSelectedDetail(moduleId === 'users' ? { ...next, profileOptions: root.options } : next)
      if (moduleId === 'users') {
        setActionDraft(current => ({ ...current, ...profileIdentityDraft(next), nickname: textValue(next.nickname), bio: textValue(next.bio) }))
      }
      if (moduleId === 'updates-feedback' && typeof next.status === 'string') setDraftValue('status', next.status)
    }).catch((cause: unknown) => {
      if (detailRequest !== detailSequence.current) return
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        setSelectedItem(null)
        setActionDraft({})
      }
      setActionError(getUserFacingErrorMessage(cause, '详情读取失败'))
    })
  }

  const openCreate = () => {
    setSelectedItem(null)
    setSelectedDetail(null)
    setActionError(null)
    setActionMessage(null)
    setActionDraft(moduleId === 'entertainment' ? { enabled: 'true' }
      : moduleId === 'updates-feedback' ? { type: 'IMPROVEMENT', status: 'DRAFT', publishNow: 'false' }
        : {})
    setAdminPermissions([])
    setRecordSheetOpen(true)
  }

  const executeAdminAction = async (action: AdminActionKind) => {
    if (!moduleId || actionBusyRef.current) return
    const itemId = textValue(selectedItem?.id) || textValue(selectedItem?.orderNo)
    actionBusyRef.current = true
    setActionBusy(true)
    setActionError(null)
    setActionMessage(null)
    try {
      let result: unknown = null
      switch (action) {
        case 'user-profile-save': {
          const expectedUpdatedAt = textValue(selectedDetail?.updatedAt)
          if (!itemId || !expectedUpdatedAt) throw new Error('请重新打开并读取用户资料')
          const nickname = actionDraft.nickname?.trim() || ''
          const bio = actionDraft.bio?.trim() || ''
          const nicknameChanged = nickname !== textValue(selectedDetail?.nickname)
          const bioChanged = bio !== textValue(selectedDetail?.bio)
          const identityPatch = buildProfileIdentityPatch(selectedDetail ?? {}, actionDraft)
          const changedSettings = profileSettings.filter(([key]) =>
            typeof selectedDetail?.[key] === 'boolean'
              && (actionDraft[key] === 'true' || actionDraft[key] === 'false')
              && actionDraft[key] !== String(selectedDetail[key]))
          if (nicknameChanged && (Array.from(nickname).length < 2 || Array.from(nickname).length > 16 || !/^[\p{Script=Han}A-Za-z0-9_]{2,16}$/u.test(nickname.normalize('NFKC')))) throw new Error('昵称须为 2–16 个中文、英文字母、数字或下划线')
          if (bio.length > 300) throw new Error('个人简介不能超过 300 个字符')
          if (!nicknameChanged && !bioChanged && !changedSettings.length && !Object.keys(identityPatch).length) throw new Error('用户资料未发生变化')
          result = await adminWorkbenchApi.updateUserProfile(itemId, {
            expectedUpdatedAt,
            ...(nicknameChanged ? { nickname } : {}),
            ...(bioChanged ? { bio } : {}),
            ...identityPatch,
            ...Object.fromEntries(changedSettings.map(([key]) => [key, actionDraft[key] === 'true'])),
            reason: actionDraft.reason?.trim(),
          })
          setSelectedDetail(null)
          const refreshed = await adminWorkbenchApi.userDetail(itemId)
          if (!isRecord(refreshed) || !isRecord(refreshed.user)) throw new Error('资料已保存，请重新打开以读取最新资料')
          const updatedUser = refreshed.user
          setSelectedDetail({ ...updatedUser, profileOptions: refreshed.options })
          setActionDraft(current => ({
            ...current,
            ...profileIdentityDraft(updatedUser),
            ...Object.fromEntries(profileSettings.map(([key]) => [key, typeof updatedUser[key] === 'boolean' ? String(updatedUser[key]) : ''])),
            nickname: textValue(updatedUser.nickname),
            bio: textValue(updatedUser.bio),
          }))
          break
        }
        case 'reward': {
          if (!selectedItem || !actionDraft.reason?.trim()) throw new Error('请先选择用户并填写操作原因')
          const registrationFeeAmount = Number(actionDraft.registrationFeeAmount || 0)
          const experienceAmount = Number(actionDraft.experienceAmount || 0)
          if (!Number.isSafeInteger(registrationFeeAmount) || registrationFeeAmount < 0 || !Number.isSafeInteger(experienceAmount) || experienceAmount < 0 || registrationFeeAmount + experienceAmount <= 0) throw new Error('奖励数值必须是非负整数，且至少一项大于 0')
          const transactionId = `mobile-admin-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`
          result = await adminWorkbenchApi.grantUserReward({ transactionId, userId: textValue(selectedItem.id), registrationFeeAmount, experienceAmount, reason: actionDraft.reason.trim() })
          break
        }
        case 'user-ban':
        case 'user-unban': {
          if (!selectedItem || !itemId || !actionDraft.reason?.trim()) throw new Error('请选择用户并填写操作原因')
          result = await adminWorkbenchApi.updateUserStatus(itemId, action === 'user-ban' ? 'ban' : 'unban', actionDraft.reason.trim())
          break
        }
        case 'admin-save': {
          const userId = textValue(selectedItem?.id) || actionDraft.adminUserId?.trim()
          if (!userId) throw new Error('请选择目标用户')
          result = await adminWorkbenchApi.saveAdmin({ userId, permissions: adminPermissions })
          break
        }
        case 'admin-remove':
          if (!selectedItem || !itemId) throw new Error('请先选择管理员')
          result = await adminWorkbenchApi.removeAdmin(itemId)
          break
        case 'refund':
          if (!selectedItem || !itemId || !actionDraft.reason?.trim()) throw new Error('退款前请选择订单并填写原因')
          result = await adminWorkbenchApi.refundMaterialOrder(itemId, actionDraft.reason.trim())
          break
        case 'verify-preview':
          result = await adminWorkbenchApi.previewMaterialToken(actionDraft.verifyToken?.trim() || '')
          setSelectedDetail(isRecord(result) && isRecord(result.order) ? result.order : isRecord(result) ? result : null)
          setActionMessage('已读取核销预览，请核对订单后再确认核销')
          return
        case 'verify-redeem':
          result = await adminWorkbenchApi.redeemMaterialToken(actionDraft.verifyToken?.trim() || '')
          break
        case 'lyric-save':
          result = await adminWorkbenchApi.saveLyric({ songTitle: actionDraft.songTitle?.trim(), albumTitle: actionDraft.albumTitle?.trim() || null, text: actionDraft.text?.trim(), enabled: actionDraft.enabled !== 'false' }, itemId || undefined)
          break
        case 'lyric-delete':
          if (!itemId) throw new Error('请先选择歌词记录')
          result = await adminWorkbenchApi.deleteLyric(itemId)
          break
        case 'badge-toggle':
          if (!selectedItem || !itemId) throw new Error('请先选择勋章')
          result = await adminWorkbenchApi.updateBadge(itemId, { isEnabled: selectedItem.isEnabled === false })
          break
        case 'badge-owners':
          if (!itemId) throw new Error('请先选择勋章')
          result = await adminWorkbenchApi.badgeOwners(itemId)
          setSelectedDetail(isRecord(result) ? result : null)
          setActionMessage('持有用户已加载')
          return
        case 'badge-grant':
        case 'badge-revoke': {
          const uid = Number(actionDraft.targetUid)
          if (!itemId || !Number.isSafeInteger(uid) || uid <= 0) throw new Error('请输入有效 UID')
          if (action === 'badge-grant' && !actionDraft.reason?.trim()) throw new Error('发放时请填写原因')
          const body = { uid, reason: actionDraft.reason?.trim() || undefined, grantReason: actionDraft.reason?.trim() || undefined, sourceType: 'MANUAL', operationId: `mobile-admin-${Date.now()}-${Math.random().toString(16).slice(2, 10)}` }
          result = action === 'badge-grant' ? await adminWorkbenchApi.grantBadge(itemId, body) : await adminWorkbenchApi.revokeBadge(itemId, body)
          break
        }
        case 'topic-save': {
          const body = { name: actionDraft.name?.trim(), description: actionDraft.description?.trim() || null, isOfficial: actionDraft.isOfficial === 'true', activityId: selectedItem?.activityId || null, coverImage: selectedItem?.coverImage || null, startAt: selectedItem?.startAt || null, endAt: selectedItem?.endAt || null }
          result = await adminWorkbenchApi.saveTopic(body, itemId || undefined)
          break
        }
        case 'feedback-status':
          if (!itemId || !actionDraft.status) throw new Error('请选择反馈状态')
          result = await adminWorkbenchApi.updateFeedbackStatus(itemId, actionDraft.status)
          break
        case 'feedback-reply':
          if (!itemId || !actionDraft.reply?.trim()) throw new Error('请填写回复内容')
          result = await adminWorkbenchApi.replyFeedback(itemId, actionDraft.reply.trim())
          setDraftValue('reply', '')
          break
        case 'changelog-save': {
          const body = { title: actionDraft.title?.trim(), content: actionDraft.content?.trim(), type: actionDraft.type || 'IMPROVEMENT', isMajor: actionDraft.isMajor === 'true', ...(itemId ? {} : { publishNow: actionDraft.publishNow === 'true', bump: 'patch' }) }
          result = itemId ? await adminWorkbenchApi.updateChangelog(itemId, body) : await adminWorkbenchApi.createChangelog(body)
          break
        }
        case 'changelog-publish':
          if (!itemId || !actionDraft.status) throw new Error('请选择发布状态')
          result = await adminWorkbenchApi.updateChangelog(itemId, { status: actionDraft.status })
          break
        case 'changelog-delete':
          if (!itemId) throw new Error('请先选择更新草稿')
          result = await adminWorkbenchApi.deleteChangelog(itemId)
          break
        default:
          throw new Error('该操作暂未接入')
      }
      const root = isRecord(result) ? result : {}
      const next = isRecord(root.user) ? root.user : isRecord(root.feedback) ? root.feedback : isRecord(root.preview) ? root.preview : null
      if (next && (action === 'user-ban' || action === 'user-unban')) {
        setSelectedItem(current => current?.id === next.id ? { ...current, ...next } : current)
        setSelectedDetail(current => current?.id === next.id ? { ...current, ...next } : current)
      } else if (next) {
        setSelectedDetail(next)
      }
      setActionMessage(textValue(root.message) || '操作已完成')
      if (action === 'admin-save' || action === 'admin-remove' || action === 'lyric-delete' || action === 'changelog-delete') setRecordSheetOpen(false)
      await load(page, true)
    } catch (cause) {
      if (action === 'user-profile-save' && cause instanceof ApiError) {
        if (cause.status === 401 || cause.status === 403) {
          setSelectedItem(null)
          setSelectedDetail(null)
          setActionDraft({})
        }
        if (cause.status === 409) {
          setActionError('资料存在并发冲突，请关闭详情并重新读取后再编辑。')
          return
        }
      }
      setActionError(getUserFacingErrorMessage(cause, '操作失败，请重试'))
    } finally {
      actionBusyRef.current = false
      setActionBusy(false)
    }
  }

  const onAdminAction = (action: AdminActionKind) => {
    const confirmations: Partial<Record<AdminActionKind, [string, string]>> = {
      reward: ['确认发放奖励', '将按填写金额发放挂号费/经验值，并记录操作原因。'],
      'user-profile-save': ['确认保存用户资料', '系统将记录本次操作。若修改生日，服务器会重算生日及星座勋章。'],
      'user-ban': ['确认封禁账号', '该用户将暂时无法登录，系统会记录操作人和原因。'],
      'user-unban': ['确认解除封禁', '该账号会恢复为正常状态，并记录本次操作。'],
      'admin-save': ['确认保存管理员权限', '这会按当前勾选项更新该管理员权限，并检查操作人权限。'],
      'admin-remove': ['确认移除管理员', '该用户将失去管理员身份，操作会被记录。'],
      refund: ['确认退款', '退款会按订单规则处理并记录操作。'],
      'verify-redeem': ['确认核销订单', '请确认已核对上方核销预览，提交后订单状态将变更。'],
      'lyric-delete': ['确认删除歌词', '已有抽取记录的内容暂不能删除。'],
      'badge-toggle': ['确认切换勋章状态', '此操作会影响勋章是否可用。'],
      'badge-grant': ['确认发放勋章', '请确认目标 UID 和原因；系统会记录操作人及授予原因。'],
      'badge-revoke': ['确认撤销勋章', '此操作将撤销所选 UID 的勋章，并记录操作原因。'],
      'feedback-status': ['确认更新反馈状态', '更新后用户侧反馈状态也会同步。'],
      'feedback-reply': ['确认发送回复', '回复会发送给用户并生成通知。'],
      'changelog-save': ['确认保存更新日志', '请确认标题与内容；创建时会按 Web 后台规则生成版本号。'],
      'changelog-publish': ['确认更新发布状态', '已发布内容会展示给用户。'],
      'changelog-delete': ['确认删除草稿', '只能删除草稿，已发布内容不能删除。'],
      'topic-save': ['确认保存话题', '保存后相关页面将显示最新话题信息。'],
    }
    const confirmation = confirmations[action]
    if (!confirmation) { void executeAdminAction(action); return }
    Alert.alert(confirmation[0], confirmation[1], [
      { text: '取消', style: 'cancel' },
      { text: '确认', style: ['user-ban','admin-remove','refund','verify-redeem','lyric-delete','badge-revoke','changelog-delete'].includes(action) ? 'destructive' : 'default', onPress: () => { void executeAdminAction(action) } },
    ])
  }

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
          {moduleId === 'content' ? <>
            <Pressable accessibilityRole="button" onPress={() => router.push('/admin/reviews')} style={[styles.actionRow, { borderColor: theme.colors.border }]}><Text style={[styles.actionText, { color: theme.colors.accent }]}>帖子及其他内容审核</Text><Text style={{ color: theme.colors.textMuted }}>›</Text></Pressable>
            {nativeAdminScope.topics ? <View style={styles.statusRow}>{[['boards','板块'],['topics','话题活动']].map(([value,label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: contentView === value }} onPress={() => { setContentView(value as 'boards'|'topics'); setPayload(null); setError(null) }} style={[styles.statusChip,{borderColor:theme.colors.border,backgroundColor:contentView===value?theme.colors.surfaceMuted:'transparent'}]}><Text style={{color:contentView===value?theme.colors.text:theme.colors.textMuted}}>{label}</Text></Pressable>)}{contentView === 'topics' ? <Pressable accessibilityRole="button" onPress={openCreate} style={[styles.statusChip,{borderColor:theme.colors.accent}]}><Text style={{color:theme.colors.accent}}>＋ 新建话题</Text></Pressable> : null}</View> : null}
          </> : null}
          {moduleId === 'content-safety' ? <Pressable accessibilityRole="button" onPress={() => router.push('/admin/reviews')} style={[styles.actionRow, { borderColor: theme.colors.border }]}><Text style={[styles.actionText, { color: theme.colors.accent }]}>打开审核中心</Text><Text style={{ color: theme.colors.textMuted }}>›</Text></Pressable> : null}
          {moduleId === 'admins' ? <Pressable accessibilityRole="button" onPress={openCreate} style={[styles.actionRow, { borderColor: theme.colors.border }]}><Text style={[styles.actionText, { color: theme.colors.accent }]}>＋ 添加管理员</Text><Text style={{ color: theme.colors.textMuted }}>先搜索用户并打开其记录，可直接编辑权限</Text></Pressable> : null}
          {moduleId === 'entertainment' ? <Pressable accessibilityRole="button" onPress={openCreate} style={[styles.actionRow, { borderColor: theme.colors.border }]}><Text style={[styles.actionText, { color: theme.colors.accent }]}>＋ 新增歌词处方</Text><Text style={{ color: theme.colors.textMuted }}>编辑或停用既有歌词</Text></Pressable> : null}
          {moduleId === 'badges' ? <Pressable accessibilityRole="button" onPress={() => router.push('/admin/angel-gift')} style={[styles.actionRow, { borderColor: theme.colors.border }]}><Text style={[styles.actionText, { color: theme.colors.accent }]}>天使的礼物管理</Text><Text style={{ color: theme.colors.textMuted }}>主题、奖池和抽取记录 ›</Text></Pressable> : null}
          {moduleId === 'updates-feedback' ? <View style={styles.statusRow}>{[['feedback','用户反馈'],['changelog','更新日志']].map(([value,label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: updatesView === value }} onPress={() => { setUpdatesView(value as 'feedback'|'changelog'); setPayload(null); setError(null); setPage(1); setSearchApplied(false) }} style={[styles.statusChip,{borderColor:theme.colors.border,backgroundColor:updatesView===value?theme.colors.surfaceMuted:'transparent'}]}><Text style={{color:updatesView===value?theme.colors.text:theme.colors.textMuted}}>{label}</Text></Pressable>)}{updatesView === 'changelog' ? <Pressable accessibilityRole="button" onPress={openCreate} style={[styles.statusChip,{borderColor:theme.colors.accent}]}><Text style={{color:theme.colors.accent}}>＋ 新建更新</Text></Pressable> : null}</View> : null}
          {moduleId === 'materials' ? <Text style={[styles.inlineNotice,{color:theme.colors.textMuted}]}>Web 当前提供订单查询、核销与退款；未发现待审核/发货状态流程。本页不会虚构发货操作。收件资料只在打开订单详情后显示。</Text> : null}
          {moduleId === 'easmusic-dog' ? <View style={[styles.notice, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.itemTitle, { color: theme.colors.text }]}>暂未开放</Text><Text style={[styles.description, { color: theme.colors.textMuted }]}>此功能暂不可用，开放后将在这里提供管理入口。</Text></View> : null}
          {queryRequiredNow && !(moduleId === 'updates-feedback' && updatesView === 'changelog') ? <>
            <View style={styles.searchBlock}>
              <TextInput accessibilityLabel={`搜索${title}`} value={query} onChangeText={setQuery} onSubmitEditing={() => { setPage(1); void load(1, false, query, status) }} returnKeyType="search" maxLength={80} placeholder={moduleId === 'users' || moduleId === 'admins' ? 'UID、昵称或用户名' : '搜索关键词'} placeholderTextColor={theme.colors.textMuted} style={[styles.searchInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]} />
              <Pressable accessibilityRole="button" accessibilityLabel={`搜索${title}`} disabled={!query.trim() && !status} onPress={() => { setPage(1); void load(1, false, query, status) }} style={[styles.searchButton, { backgroundColor: theme.colors.accent, opacity: !query.trim() && !status ? 0.45 : 1 }]}><Text style={styles.searchButtonText}>搜索</Text></Pressable>
            </View>
            {moduleId === 'users' ? <Pressable accessibilityRole="button" onPress={() => {
              requestSequence.current += 1
              setNewestFirst(value => !value)
              setPayload(null)
              setSearchApplied(false)
              setPage(1)
              setLoading(false)
              setRefreshing(false)
            }} style={styles.statusChip}>
              <Text style={{ color: theme.colors.textMuted }}>{newestFirst ? 'UID 从大到小 · 点击切换' : 'UID 从小到大 · 点击切换'}</Text>
            </Pressable> : null}
            {(moduleId === 'materials' || (moduleId === 'updates-feedback' && updatesView === 'feedback')) ? <View style={styles.statusRow}>{(moduleId === 'materials'
              ? [['', '全部'], ['SUCCESS', '待核销'], ['REDEEMED', '已核销'], ['CANCELLED', '已取消'], ['EXPIRED', '已过期'], ['REFUNDED', '已退款']]
              : [['', '全部'], ['OPEN', '待处理'], ['PROCESSING', '处理中'], ['REPLIED', '已回复'], ['RESOLVED', '已解决']]
            ).map(([value, label]) => <Pressable key={value || 'all'} accessibilityRole="button" accessibilityState={{ selected: status === value }} onPress={() => setStatus(value)} style={[styles.statusChip, { borderColor: theme.colors.border, backgroundColor: status === value ? theme.colors.surfaceMuted : 'transparent' }]}><Text style={{ color: status === value ? theme.colors.text : theme.colors.textMuted }}>{label}</Text></Pressable>)}</View> : null}
          </> : null}
          {moduleId === 'updates-feedback' && updatesView === 'changelog' ? <Text style={[styles.inlineNotice, { color: theme.colors.textMuted }]}>可在此管理更新日志草稿、发布与下架。版本更新设置暂不可用。</Text> : null}
          {moduleId === 'entertainment' ? <Text style={[styles.inlineNotice, { color: theme.colors.textMuted }]}>歌词处方库支持创建、编辑、停用与安全删除。猜歌、卧底和想听配置仍未接入原生操作。</Text> : null}
          {loading ? <View style={styles.centerInline}><ActivityIndicator color={theme.colors.accent} /></View> : null}
          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: '#B23B3B' }]}>{error}</Text> : null}
          {metrics.length ? <View style={styles.metrics}>{metrics.map(([label, value]) => <View key={label} style={[styles.metric, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><Text style={[styles.metricValue, { color: theme.colors.text }]}>{value.toLocaleString()}</Text><Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>{label}</Text></View>)}</View> : null}
          {items.map((item, index) => {
            const copy = itemCopy(moduleId || 'content', item)
            const key = textValue(item.id) || textValue(item.orderNo) || `${copy.title}-${index}`
            return <Pressable accessibilityRole="button" accessibilityLabel={`打开${copy.title}`} onPress={() => openRecord(item)} key={key} style={[styles.record, { borderBottomColor: theme.colors.border }]}><Text style={[styles.itemTitle, { color: theme.colors.text }]} numberOfLines={2}>{copy.title}</Text><Text style={[styles.itemDetail, { color: theme.colors.textMuted }]} numberOfLines={3}>{copy.detail || '—'}</Text><Text style={{color:theme.colors.accent}}>查看详情与操作 ›</Text></Pressable>
          })}
          {!loading && !error && !metrics.length && !items.length && moduleId !== 'easmusic-dog' ? <View style={styles.empty}><Text style={[styles.message, { color: theme.colors.textMuted }]}>{emptyMessage}</Text></View> : null}
          {queryRequiredNow && searchApplied ? <View style={styles.pagination}><Pressable accessibilityRole="button" disabled={page <= 1 || loading} onPress={() => void load(page - 1)} style={[styles.pageButton, { borderColor: theme.colors.border, opacity: page <= 1 ? 0.4 : 1 }]}><Text style={{ color: theme.colors.text }}>上一页</Text></Pressable><Text style={[styles.itemDetail, { color: theme.colors.textMuted }]}>第 {pagination.page || page} 页</Text><Pressable accessibilityRole="button" disabled={!pagination.hasMore || loading} onPress={() => void load(page + 1)} style={[styles.pageButton, { borderColor: theme.colors.border, opacity: !pagination.hasMore ? 0.4 : 1 }]}><Text style={{ color: theme.colors.text }}>下一页</Text></Pressable></View> : null}
          {moduleId === 'dashboard' ? <Text style={[styles.inlineNotice, { color: theme.colors.textMuted }]}>热帖、板块和活跃用户摘要暂不在此展示。</Text> : null}
        </ScrollView>
      </> : null}
      {access === 'allowed' && !definition ? <View style={styles.center}><Text style={[styles.message, { color: theme.colors.textMuted }]}>后台模块不存在</Text></View> : null}
      {moduleId ? <AdminRecordActionSheet visible={recordSheetOpen} moduleId={moduleId} title={selectedItem ? itemCopy(moduleId,selectedItem).title : moduleId==='entertainment'?'新增歌词处方':moduleId==='content'?'新建话题':moduleId==='admins'?'添加管理员':moduleId==='updates-feedback'?'新建更新日志':'管理记录'} item={selectedItem} detail={selectedDetail} draft={actionDraft} busy={actionBusy} error={actionError} message={actionMessage} permissions={adminPermissions} onChange={setDraftValue} onTogglePermission={(key) => setAdminPermissions((current) => current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key])} onAction={onAdminAction} onClose={() => { if (!actionBusy) setRecordSheetOpen(false) }} /> : null}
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
