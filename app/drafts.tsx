import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { getUserFacingErrorMessage } from '@/src/api/client'
import { adoptOwnerLegacyDraft, deleteOwnerDrafts, listOwnerDrafts } from '@/src/api/post-draft-lifecycle'
import { useAuth } from '@/src/auth/AuthProvider'
import { EmptyView } from '@/src/components/EmptyView'
import { ErrorView } from '@/src/components/ErrorView'
import { Screen } from '@/src/components/Screen'
import { canConfirmDraftSelection, compatibleNativeDraft, DRAFT_BATCH_LIMIT, DRAFT_DELETE_CONFIRMATION, draftIdPattern, mergeDraftPage, type DraftIdentity, type DraftPage, type DraftRow } from '@/src/lib/post-draft-lifecycle'
import type { CloudDraft } from '@/src/types/phase4'
import { useAppTheme } from '@/src/theme'

export default function DraftsScreen() {
  const { status, user, sessionGeneration } = useAuth()
  if (status !== 'authenticated' || !user) return <Screen><ErrorView title="需要登录" message="登录后才能查看云端草稿。" /></Screen>
  return <OwnerDrafts key={user.id + ':' + sessionGeneration} />
}

function OwnerDrafts() {
  const router = useRouter()
  const theme = useAppTheme()
  const [page, setPage] = useState<DraftPage | null>(null)
  const [rows, setRows] = useState<DraftRow[]>([])
  const [selected, setSelected] = useState<DraftIdentity[]>([])
  const [managing, setManaging] = useState(false)
  const [loading, setLoading] = useState(true)
  const [removing, setRemoving] = useState(false)
  const [stale, setStale] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const owner = useRef({ mounted: false, read: 0, blocked: false, loading: false, loadedPages: 1, terminal: new Set<string>() })
  useLayoutEffect(() => {
    const session = owner.current
    session.mounted = true
    return () => { session.mounted = false; session.read++ }
  }, [])

  const refresh = useCallback(async (after?: string) => {
    const session = owner.current
    if (!session.mounted || session.blocked || session.loading) return
    const read = ++session.read
    const current = () => session.mounted && read === session.read
    session.loading = true
    setLoading(true)
    try {
      let result = await listOwnerDrafts(after ? { after } : {})
      const legacy = result.legacy && !session.terminal.has(result.legacy.id) ? result.legacy : null
      let inputRows = [...result.rows]
      if (!after) {
        for (let index = 1; result.nextCursor && index < session.loadedPages; index++) {
          result = await listOwnerDrafts({ after: result.nextCursor })
          if (!current()) return
          inputRows = [...inputRows, ...result.rows]
        }
        result = { ...result, legacy } as DraftPage
      }
      if (!current()) return
      if (after) session.loadedPages++
      setRows(previous => mergeDraftPage(previous, inputRows, session.terminal, !after))
      setSelected(previous => previous.filter(item => (after || inputRows.some(row => row.id === item.id && row.version === item.version && row.state === 'ACTIVE') || (legacy?.id === item.id && legacy.version === item.version)) && !session.terminal.has(item.id)))
      setPage(previous => after ? { ...result, legacy: previous?.legacy ?? null } as DraftPage : result)
      setStale(false)
      setMessage(null)
    } catch (error) {
      if (current()) {
        setStale(true)
        setMessage(getUserFacingErrorMessage(error, '暂时无法刷新草稿。已保留上次看到的内容，请稍后重试。'))
      }
    } finally {
      session.loading = false
      if (current()) setLoading(false)
    }
  }, [])

  useFocusEffect(useCallback(() => {
    void refresh()
    const app = AppState.addEventListener('change', value => { if (value === 'active') void refresh() })
    const reconnect = () => { void refresh() }
    if (typeof window !== 'undefined') window.addEventListener?.('online', reconnect)
    // Native has no connectivity dependency; bounded foreground revalidation retries reconnection.
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh() }, 15000)
    return () => {
      clearInterval(timer)
      app.remove()
      if (typeof window !== 'undefined') window.removeEventListener?.('online', reconnect)
    }
  }, [refresh]))

  const canManage = page?.protocol === 'v2' && page.writesEnabled && !stale
  const coherent = useRef({ canManage, rows, legacy: page?.legacy })
  useLayoutEffect(() => { coherent.current = { canManage, rows, legacy: page?.legacy } }, [canManage, rows, page])
  const active = rows.filter((row) => row.state === 'ACTIVE')
  const selectableLegacy = page?.protocol === 'v2' && page.legacy && draftIdPattern.test(page.legacy.id) ? page.legacy : null
  const withLegacy = (identities: readonly DraftIdentity[]): DraftIdentity[] => [
    ...identities.map(({ id, version }) => ({ id, version })),
    ...(selectableLegacy ? [{ id: selectableLegacy.id, version: selectableLegacy.version }] : []),
  ]
  const activeSelection = withLegacy(active)
  const all = !page?.nextCursor && activeSelection.length > 0 && activeSelection.every(row => selected.some(item => item.id === row.id && item.version === row.version))

  function open(draft: CloudDraft, legacy = false) {
    if (stale || removing) return
    if (!compatibleNativeDraft(draft)) {
      Alert.alert('此草稿请在网页继续编辑', '原来的内容、附件和发布设置已保留。')
      return
    }
    if (page?.protocol === 'v2' && !canManage) {
      Alert.alert('草稿暂不可编辑', '原来的草稿仍然保留，请稍后再试。')
      return
    }
    if (legacy && page?.protocol === 'v2') {
      Alert.alert('同步旧草稿', '继续编辑会将这篇旧草稿原样同步到新草稿箱。', [
        { text: '取消', style: 'cancel' },
        { text: '继续编辑', onPress: () => router.push({ pathname: '/create-post', params: { lifecycleDraftId: draft.id, adoptLegacy: String(draft.version) } }) },
      ])
      return
    }
    router.push({ pathname: '/create-post', params: legacy ? { legacyDraftId: draft.id } : { lifecycleDraftId: draft.id } })
  }
  function toggle(row: DraftIdentity) {
    setSelected(previous => previous.some(item => item.id === row.id) ? previous.filter(item => item.id !== row.id) : [...previous, { id: row.id, version: row.version }])
  }

  async function selectAll() {
    if (all) { setSelected([]); return }
    const session = owner.current
    if (!canManage || !session.mounted || session.loading || session.blocked) return
    if (!page?.nextCursor) { setSelected(activeSelection); return }
    session.loading = true
    const sequence = ++session.read
    const current = () => session.mounted && session.read === sequence
    setLoading(true)
    try {
      let after: string | null = page.nextCursor
      const scanned: DraftRow[] = []
      let pages = 0
      while (after && pages < 50) {
        const next = await listOwnerDrafts({ after })
        if (!current()) return
        if (!next.writesEnabled || (next.nextCursor && next.nextCursor <= after)) throw new Error('INVALID_DRAFT_PAGE')
        scanned.push(...next.rows)
        after = next.nextCursor
        pages++
      }
      const combined = mergeDraftPage(rows, scanned, session.terminal, false)
      session.loadedPages += pages
      setRows(combined)
      setSelected(withLegacy(combined.filter(row => row.state === 'ACTIVE')))
      setPage(previous => previous ? { ...previous, nextCursor: after } as DraftPage : previous)
      setMessage(after ? '仅选中已加载的草稿。更多草稿请继续加载。' : null)
    } catch {
      if (current()) setMessage('暂时无法全选，请刷新后再试。')
    } finally {
      session.loading = false
      if (current()) setLoading(false)
    }
  }

  async function remove(identities: readonly DraftIdentity[], legacy?: CloudDraft) {
    const session = owner.current
    const live = coherent.current
    if (!session.mounted || session.blocked || !live.canManage) return
    const legacyTarget = legacy ? identities.find(item => item.id === legacy.id) : undefined
    if ((legacy && (!legacyTarget || legacyTarget.version !== legacy.version || live.legacy?.id !== legacy.id || live.legacy.version !== legacy.version)) ||
      !canConfirmDraftSelection(identities.filter(item => item.id !== legacy?.id), live.rows)) {
      setMessage('草稿已在其他设备更新，请刷新后重新选择。')
      return
    }
    session.blocked = true
    ++session.read
    setLoading(false)
    setRemoving(true)
    setMessage(null)
    const deleted = new Set<string>()
    try {
      const targets = identities
      if (legacy) {
        const row = await adoptOwnerLegacyDraft(legacy)
        if (!session.mounted) return
        if (row.version !== legacy.version) throw new Error('DRAFT_CONFLICT')
      }
      for (let i = 0; i < targets.length && session.mounted; i += DRAFT_BATCH_LIMIT) {
        const chunk = targets.slice(i, i + DRAFT_BATCH_LIMIT)
        try { for (const id of await deleteOwnerDrafts(chunk)) deleted.add(id) }
        catch (error) {
          // A lost response is ambiguous; only exact DELETED states prove the operation.
          const checked = await listOwnerDrafts({ ids: chunk.map(row => row.id) }).catch(() => null)
          for (const row of checked?.rows ?? []) if (row.state === 'DELETED') deleted.add(row.id)
          if (!chunk.every(row => deleted.has(row.id))) throw error
        }
      }
      if (session.mounted) setMessage('已删除 ' + deleted.size + ' 篇草稿。')
    } catch {
      if (session.mounted) {
        setStale(true)
        setMessage((deleted.size > 0 ? `已删除 ${deleted.size} 篇。` : '') + '还有草稿未确认删除，已保留，请刷新后再试。')
      }
    } finally {
      for (const id of deleted) session.terminal.add(id)
      session.blocked = false
      if (session.mounted) {
        setRows(previous => previous.filter(row => !deleted.has(row.id)))
        setSelected(previous => previous.filter(row => !deleted.has(row.id)))
        if (legacy && deleted.has(legacy.id)) setPage(previous => previous ? { ...previous, legacy: null } : previous)
        setRemoving(false)
      }
    }
  }

  function confirm(identities: readonly DraftIdentity[], legacy?: CloudDraft) {
    if ((!identities.length && !legacy) || !canManage || removing || loading) return
    const selectedLegacy = legacy ?? (selectableLegacy && identities.some(item => item.id === selectableLegacy.id) ? selectableLegacy : undefined)
    const targets = legacy && !identities.some(item => item.id === legacy.id) ? [...identities, { id: legacy.id, version: legacy.version }] : identities
    const count = targets.length
    Alert.alert(count === 1 ? '删除草稿' : `删除 ${count} 篇草稿`, DRAFT_DELETE_CONFIRMATION, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => { void remove(targets, selectedLegacy) } },
    ])
  }

  const color = { color: theme.colors.text }
  const muted = { color: theme.colors.textMuted }
  const accent = { color: theme.colors.accent }
  const danger = { color: theme.colors.danger }
  function card(draft: CloudDraft, row?: DraftRow) {
    const processing = row?.state === 'SUBMITTING'
    const selectedRow = selected.some(item => item.id === draft.id && item.version === draft.version)
    const selectable = row?.state === 'ACTIVE' || (!row && selectableLegacy?.id === draft.id)
    const canSelect = selectable && canManage && !removing && !loading
    return <View key={draft.id} style={[styles.card, { borderColor: theme.colors.border, backgroundColor: selectedRow ? theme.colors.accentSoft : theme.colors.surface }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(selectedRow), disabled: Boolean(processing || stale || removing) }}
        disabled={Boolean(processing || stale || removing || (managing && !canSelect))}
        onLongPress={canSelect ? () => { setManaging(true); if (!selectedRow) toggle(draft) } : undefined}
        onPress={() => { if (managing && selectable) toggle(draft); else open(draft, !row) }}>
        <Text style={[styles.cardTitle, color]} numberOfLines={2}>{managing && selectable ? (selectedRow ? '☑ ' : '☐ ') : ''}{draft.title || '未命名草稿'}</Text>
        <Text style={muted} numberOfLines={3}>{draft.content || '还没有正文'}</Text>
        <Text style={[styles.meta, muted]}>{new Date(draft.updatedAt).toLocaleString('zh-CN')} · {draft.imageUrls.length} 张图片{draft.videoAssetIds?.length ? ` · ${draft.videoAssetIds.length} 个视频` : ''}</Text>
      </Pressable>
      {processing ? <Text style={muted}>处理中，暂不可删除</Text> : !managing && canManage ?
        <Pressable accessibilityRole="button" disabled={removing || loading} onPress={() => confirm(row ? [row] : [], row ? undefined : draft)}>
          <Text style={danger}>删除</Text>
        </Pressable> : null}
    </View>
  }

  return <Screen edges={['top', 'bottom']}>
    <View style={styles.topBar}>
      <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/create-post')}><Text style={accent}>‹ 返回</Text></Pressable>
      <Text style={[styles.title, color]}>草稿箱</Text>
      <Pressable accessibilityRole="button" disabled={removing || stale || loading || !page || Boolean(page.protocol === 'v2' && !page.writesEnabled) || Boolean(page.protocol === 'legacy' && page.legacy)} onPress={() => router.push({ pathname: '/create-post', params: { newDraft: '1' } })}>
        <Text style={removing || stale || loading || !page || (page.protocol === 'v2' && !page.writesEnabled) || (page.protocol === 'legacy' && page.legacy) ? muted : accent}>新建</Text>
      </Pressable>
    </View>
    {!page && loading ? <ActivityIndicator color={theme.colors.accent} style={styles.loader} /> : !page ?
      <ErrorView message={message || '草稿暂时无法加载'} onRetry={() => void refresh()} /> :
      <ScrollView contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}>
        {!canManage ? <Text style={muted}>{stale ? '当前为上次同步的内容，刷新后可继续操作。' : '当前暂不支持删除草稿。'}</Text> : null}
        {activeSelection.length > 0 && canManage ? <View style={styles.topBar}>
          <Pressable accessibilityRole="button" disabled={removing || loading} onPress={() => { setManaging(!managing); setSelected([]) }}><Text style={accent}>{managing ? '完成' : '管理'}</Text></Pressable>
          {managing ? <>
            <Pressable accessibilityRole="button" disabled={removing || loading} onPress={() => void selectAll()}><Text style={accent}>{all ? '取消全选' : '全选'}</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={removing || loading || !selected.length} onPress={() => confirm(selected)}><Text style={selected.length ? danger : muted}>删除{selected.length ? '（' + selected.length + '）' : ''}</Text></Pressable>
          </> : null}
        </View> : null}
        {removing ? <Text style={muted}>正在删除草稿…</Text> : null}
        {message ? <Text accessibilityLiveRegion="polite" style={muted}>{message}</Text> : null}
        {rows.length === 0 && !page.legacy ? <EmptyView message="还没有云端草稿" /> : null}
        {rows.flatMap(row => 'draft' in row ? [card(row.draft, row)] : [])}
        {page.legacy ? card(page.legacy) : null}
        {page.nextCursor ? <Pressable accessibilityRole="button" disabled={loading || removing || stale} onPress={() => { if (page.nextCursor) void refresh(page.nextCursor) }}><Text style={accent}>加载更多</Text></Pressable> : null}
      </ScrollView>}
  </Screen>
}

const styles = StyleSheet.create({
  topBar: { minHeight: 52, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 17, fontWeight: '800' },
  list: { padding: 16, paddingBottom: 24, gap: 12 },
  card: { padding: 16, borderWidth: 1, borderRadius: 6, gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '700', marginBottom: 5 },
  meta: { fontSize: 12, marginTop: 7 },
  loader: { marginTop: 32 },
})
