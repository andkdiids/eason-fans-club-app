import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated'
import { Avatar } from '@/src/components/Avatar'
import { shunMasterApi, type AttackCode, type ShunBox, type ShunFriend, type ShunHistoryRow, type ShunItemAction, type ShunItemCode } from '@/src/api/shun-master'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { formatPublicUid } from '@/src/lib/user-identity'
import { useAppTheme, type AppTheme } from '@/src/theme'
import Svg, { Path } from 'react-native-svg'

const attackCodes: readonly string[] = ['TARGET_FRIEND', 'DOUBLE_AMOUNT', 'EXTRA_SUSPECT']
const itemIcons: Record<ShunItemCode, string> = {
  EXTRA_ATTEMPT: 'M4 12h16m-6-6 6 6-6 6M4 7v10',
  FRIEND_GIFT: 'M3 9h18v4H3zM5 13v8h14v-8M12 9v12m0-12C3 9 6 2 9 5l3 4c9 0 6-7 3-4z',
  EXTRA_SUSPECT: 'M12 3v18M3 12h18M6 6l12 12M6 18 18 6m-6 1a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  REVENGE: 'M20 5v7h-7m7 0-4-4a7 7 0 1 0 2 8',
  TARGET_FRIEND: 'M12 2v4m0 12v4M2 12h4m12 0h4M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 5v4m-2-2h4',
  DOUBLE_AMOUNT: 'M3 6h18v12H3zM3 10h18m-13 5h3m3 0h2',
  RETRY_CAPTURE: 'M5 9a8 8 0 1 1 1 9M4 4v6h6m2-3v5l4 2',
}
function ItemIcon({ code, color }: { code: ShunItemCode; color: string }) {
  return <Svg width={21} height={21} viewBox="0 0 24 24"><Path d={itemIcons[code] ?? 'M12 3l9 9-9 9-9-9z'} stroke={color} strokeWidth={1.65} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
}

function Check({ checked }: { checked: boolean }) {
  const { colors } = useAppTheme()
  const styles = useMemo(() => createStyles(colors), [colors])
  return <View style={[styles.check, checked && styles.checkSelected]}><Text style={{ color: checked ? colors.surface : colors.accent, fontWeight: '900', fontSize: 14 }}>{checked ? '✓' : ''}</Text></View>
}

function BoxButton({ title, onPress, disabled = false }: { title: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useAppTheme()
  const styles = useMemo(() => createStyles(colors), [colors])
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, disabled && styles.disabled]}>
    <Text style={styles.accent}>{title}</Text>
  </Pressable>
}

export function ShunTreasureBox({ box, mode, busy, error, feedback, canTake, retryTake, retryItem, onClose, onRefresh, onAttack, onUse, onRecords }: {
  box?: ShunBox
  mode: 'box' | 'attack'
  busy: boolean
  error: string
  feedback: string
  canTake: boolean
  retryTake: boolean
  retryItem?: () => void
  onClose: () => void
  onRefresh: () => Promise<unknown>
  onAttack: (items: AttackCode[], friendId?: string) => void
  onUse: (action: ShunItemAction, code?: 'DOUBLE_AMOUNT' | 'EXTRA_SUSPECT') => void
  onRecords: () => void
}) {
  const [tab, setTab] = useState<'items' | 'attack' | 'friends' | 'history'>(mode === 'attack' ? 'attack' : 'items')
  const [selected, setSelected] = useState<AttackCode[]>(() => mode === 'attack' && box?.enabled
    ? box.items.filter(item => item.enabled && item.pending > 0 && attackCodes.includes(item.code)).map(item => item.code as AttackCode)
    : [])
  const [query, setQuery] = useState('')
  const [guideOpen, setGuideOpen] = useState(false)
  const { height } = useWindowDimensions()
  const { colors } = useAppTheme()
  const styles = useMemo(() => createStyles(colors), [colors])
  const gold = colors.accent
  const ink = colors.textMuted
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; action: () => void }>()
  const close = () => { if (busy) return; if (confirmation) setConfirmation(undefined); else onClose() }
  const [target, setTarget] = useState<ShunFriend>()
  const [friends, setFriends] = useState<ShunFriend[]>([])
  const [history, setHistory] = useState<ShunHistoryRow[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const generation = useRef(0)
  const fetching = useRef(false)
  const load = useCallback(async (after?: string) => {
    if (after && fetching.current) return
    const current = ++generation.current
    const session = apiClient.getSessionGeneration()
    const isCurrent = () => current === generation.current && session === apiClient.getSessionGeneration()
    fetching.current = true
    setLoading(true)
    setLoadError('')
    try {
      if (tab === 'friends') {
        const page = await shunMasterApi.targetFriends(query.trim(), after)
        if (!isCurrent()) return
        setFriends(previous => after ? [...new Map([...previous, ...page.friends].map(row => [row.id, row])).values()] : page.friends)
        setCursor(page.nextCursor)
      } else if (tab === 'history') {
        const page = await shunMasterApi.itemHistory(after)
        if (!isCurrent()) return
        setHistory(previous => after ? [...new Map([...previous, ...page.records].map(row => [row.id, row])).values()] : page.records)
        setCursor(page.nextCursor)
      }
    } catch (cause) {
      if (isCurrent()) {
        setFriends([])
        setHistory([])
        setTarget(undefined)
        setCursor(null)
        setLoadError(getUserFacingErrorMessage(cause, '暂时无法加载，请重试。'))
      }
    } finally {
      if (isCurrent()) { fetching.current = false; setLoading(false) }
    }
  }, [query, tab])
  useEffect(() => {
    if (tab !== 'friends' && tab !== 'history') return
    setCursor(null)
    const timer = setTimeout(() => { void load() }, tab === 'friends' ? 350 : 0)
    return () => { clearTimeout(timer); generation.current++ }
  }, [load, tab])

  const items = box?.enabled ? box.items : []
  const combo = box?.enabled ? box.attackCombos?.find(candidate =>
    candidate.codes.length === selected.length && selected.every(code => candidate.codes.includes(code))) : undefined
  const selectedItems = items.filter(item => selected.includes(item.code as AttackCode))
  const inStock = selectedItems.length === selected.length && selectedItems.every(item => item.enabled && item.available + item.pending > 0)
  const canSubmit = canTake && inStock && (selected.length === 0 || Boolean(combo))
  const confirm = (title: string, message: string, action: () => void) =>
    setConfirmation({ title, message, action })
  const action = (title: string, onPress: () => void, disabled = false) => <Pressable accessibilityRole="button" disabled={busy || disabled}
    onPress={onPress} style={[styles.button, (busy || disabled) && styles.disabled]}><Text style={styles.accent}>{title}</Text></Pressable>
  const settle = () => {
    if (!canSubmit || (selected.includes('TARGET_FRIEND') && !target)) return
    const consumption = selectedItems.map(item => item.name + ' ×1').join('、')
    if (!consumption) { onAttack([]); return }
    confirm('确认本次顺取', [target ? '目标：' + target.displayName : '', '消耗 ' + consumption, ...(combo?.effects ?? [])].filter(Boolean).join('\n'),
      () => onAttack(selected, selected.includes('TARGET_FRIEND') ? target?.id : undefined))
  }

  return <Modal transparent animationType="fade" onRequestClose={close}>
    <View style={styles.overlay}>
    <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="关闭道具选择" disabled={busy} onPress={close} />
    <View style={[styles.page, styles.popup, { maxHeight: height * 0.77 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{tab === 'history' ? '道具记录' : tab === 'friends' ? '任我顺 · 选择好友' : tab === 'attack' ? '顺取道具组合' : '百宝箱'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭百宝箱" disabled={busy} onPress={close} style={styles.close}><Text style={styles.title}>×</Text></Pressable>
      </View>
      {error || loadError ? <Text accessibilityRole="alert" style={styles.error}>{error || loadError}</Text> : null}
      {feedback ? <Animated.Text entering={ZoomIn.duration(220).reduceMotion(ReduceMotion.System)} accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Animated.Text> : null}
      {busy ? <ActivityIndicator color={gold} /> : null}
      {retryTake ? action('重试原顺取请求', () => onAttack([])) : null}
      {retryItem ? action('重试上一笔道具请求', retryItem) : null}
      {tab === 'friends' ? <>
        <TextInput accessibilityLabel="搜索好友" placeholder="昵称、UID、好友 ID 或备注" placeholderTextColor={ink} value={query}
          onChangeText={value => { generation.current++; setCursor(null); setQuery(value); setFriends([]); setTarget(undefined) }} maxLength={50} style={styles.search} autoCorrect={false} />
        <FlatList style={{ maxHeight: height * 0.42, flexGrow: 0, flexShrink: 1 }} data={friends} keyExtractor={row => row.id} keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={gold} />}
          ListEmptyComponent={!loading ? <Text style={styles.copy}>没有符合条件的好友。对方可能已达到今天的被顺取额度，或不满足当前顺取条件。</Text> : null}
          renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: target?.id === item.id }} onPress={() => setTarget(item)} style={styles.friend}>
            <Avatar uid={item.uid} uri={item.avatarUrl} label={item.nickname} size={38} />
            <View style={styles.fill}><Text style={styles.accent}>{item.nickname}{target?.id === item.id ? ' ✓' : ''}</Text>
              <Text style={styles.copy}>UID {formatPublicUid(item.uid)}{item.remark ? ' · 备注 ' + item.remark : ''}</Text></View>
          </Pressable>}
          ListFooterComponent={cursor ? <BoxButton title="加载更多" disabled={loading || busy} onPress={() => void load(cursor)} />
            : loadError ? <BoxButton title="重试" disabled={loading || busy} onPress={() => void load()} /> : null} />
        {action('确认目标并顺取', settle, !target || !canSubmit)}
        {action('返回道具组合', () => setTab('attack'))}
      </> : tab === 'history' ? <>
        <FlatList style={{ maxHeight: height * 0.59, flexGrow: 0, flexShrink: 1 }} data={history} keyExtractor={row => row.id}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={gold} />}
          ListEmptyComponent={!loading ? <Text style={styles.copy}>暂无道具记录</Text> : null}
          renderItem={({ item }) => <View style={styles.card}>
            <Text style={styles.accent}>{item.name} · {item.sourceLabel}</Text>
            <Text style={styles.copy}>{new Date(item.createdAt).toLocaleString('zh-CN')} · 库存变化 {item.amount > 0 ? '+' : ''}{item.amount}{item.pendingDelta ? ' · 预备变化 ' + item.pendingDelta : ''}</Text>
            {item.gift?.counterpart ? <Text style={styles.copy}>{item.gift.counterpart.nickname}{item.gift.rewardName ? ' · 回礼 ' + item.gift.rewardName : ''}</Text> : null}
            {item.settlement ? <Text style={styles.copy}>{item.settlement.combination.length ? item.settlement.combination.join(' + ') + ' · ' : ''}本次结算 +{item.settlement.amount} 挂号费</Text> : null}
            {item.grantReason ? <Text style={styles.copy}>{item.grantReason}</Text> : null}
          </View>}
          ListFooterComponent={cursor ? <BoxButton title="加载更多" disabled={loading || busy} onPress={() => void load(cursor)} />
            : loadError ? <BoxButton title="重试" disabled={loading || busy} onPress={() => void load()} /> : null} />
        {action('返回百宝箱', () => setTab('items'))}
      </> : <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={loading}
        onRefresh={() => { setLoading(true); void onRefresh().finally(() => setLoading(false)) }} tintColor={gold} />}>
        {tab === 'attack' ? <>
          <Pressable accessibilityRole="checkbox" accessibilityLabel="不使用道具" accessibilityState={{ checked: selected.length === 0, disabled: busy }}
            disabled={busy} onPress={() => { setSelected([]); setTarget(undefined) }} style={[styles.optionRow, selected.length === 0 && styles.optionSelected]} testID="shun-no-item">
            <Check checked={selected.length === 0} /><Text style={styles.accent}>不使用道具</Text>
          </Pressable>
          {items.filter(item => attackCodes.includes(item.code)).map(item => {
            const code = item.code as AttackCode
            const checked = selected.includes(code)
            return <Pressable key={item.code} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: !item.enabled || item.available + item.pending < 1 }}
              disabled={busy || (!checked && (!item.enabled || item.available + item.pending < 1))}
              onPress={() => { if (code === 'TARGET_FRIEND') setTarget(undefined); setSelected(previous => previous.includes(code) ? previous.filter(value => value !== code) : [...previous, code]) }}
              style={[styles.optionRow, checked && styles.optionSelected]}>
              <Check checked={checked} /><ItemIcon code={code} color={gold} /><View style={styles.fill}>
                <Text style={styles.accent}>{item.name} · 可用 {item.available}{item.pending ? ' · 已预备 ' + item.pending : ''}</Text>
                <Text style={styles.copy}>{item.description}</Text>
              </View>
            </Pressable>
          })}
          {combo?.effects.map(line => <Text key={line} style={styles.copy}>{line}</Text>)}
          {action(selected.includes('TARGET_FRIEND') ? '选择好友' : selected.length ? '确认道具组合' : '不使用道具，顺一手',
            () => selected.includes('TARGET_FRIEND') ? setTab('friends') : settle(), !canSubmit)}
          {mode === 'box' ? action('返回百宝箱', () => setTab('items')) : null}
        </> : <>
          {box?.enabled ? <Text style={styles.copy}>共有 {box.total} 件道具{box.total === 0 ? ' · 暂无库存' : ''}</Text> :
            <Text style={styles.copy}>{box ? '百宝箱暂未开放' : '库存暂未加载，下拉刷新或重试。'}</Text>}
          {box?.enabled ? <View style={styles.card}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: guideOpen }} onPress={() => setGuideOpen(value => !value)} style={styles.headingRow}><Text style={styles.accent}>道具获取</Text><Text style={styles.copy}>{guideOpen ? '收起 ∧' : '展开 ∨'}</Text></Pressable>
            {guideOpen ? <Text style={styles.copy}>{[
              box.guide.dailyMain ? '完成每日主要任务可获得道具。' : '',
              Object.entries(box.guide.weekly).filter(([, enabled]) => enabled).map(([days]) => `每周完成 ${days} 天`).join('、'),
              box.guide.community ? `社区互动每日最多获得 ${box.guide.dailyMax} 件。` : '',
              box.guide.giftEnabled ? '好友赠礼及回礼按当前规则结算。' : '',
            ].filter(Boolean).join('\n') || '当前没有开放的获取活动。'}</Text> : null}
          </View> : null}
          {!box ? action('重试加载库存', () => void onRefresh()) : null}
          {items.map(item => <View key={item.code} style={styles.card}>
            <View style={styles.headingRow}><View style={styles.itemSymbol}><ItemIcon code={item.code} color={gold} /></View>
              <View style={styles.fill}><Text style={styles.accent}>{item.name} · {item.rarity}</Text>
                <Text style={styles.copy}>可用 {item.available}{item.pending ? ' · 已预备 ' + item.pending : ''}{item.enabled ? '' : ' · 暂未开放'}</Text></View>
            </View>
            <Text style={styles.copy}>{item.description}</Text>
            <View style={styles.actions}>{attackCodes.includes(item.code) ? <>
              {action('加入顺取组合', () => { setSelected([item.code as AttackCode]); setTab('attack') }, !item.enabled || item.available + item.pending < 1 || !canTake)}
              {item.pending > 0 && (item.code === 'DOUBLE_AMOUNT' || item.code === 'EXTRA_SUSPECT') ?
                action('取消预备', () => onUse('pending-item', item.code as 'DOUBLE_AMOUNT' | 'EXTRA_SUSPECT')) : null}
            </> : item.code === 'RETRY_CAPTURE' || item.code === 'REVENGE' ?
              action('查看符合条件的抓捕记录', onRecords, !item.enabled || item.available < 1) :
              action('使用 1 件', () => confirm(item.name, item.description, () => onUse(item.code === 'FRIEND_GIFT' ? 'gift' : 'extra-attempt')), !item.enabled || item.available < 1)}</View>
          </View>)}
          {box?.enabled ? action('道具记录', () => setTab('history')) : null}
        </>}
      </ScrollView>}
      {confirmation ? <View style={styles.confirmOverlay}><Pressable style={StyleSheet.absoluteFill} accessibilityLabel="取消确认" onPress={() => setConfirmation(undefined)} /><View style={styles.confirmCard}><Text style={styles.title}>{confirmation.title}</Text><Text style={styles.copy}>{confirmation.message}</Text><View style={styles.actions}>{action('取消', () => setConfirmation(undefined))}{action('确认', () => { const pending = confirmation; setConfirmation(undefined); pending.action() })}</View></View></View> : null}
    </View></View>
  </Modal>
}

function createStyles(colors: AppTheme['colors']) { return StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18, backgroundColor: colors.overlay },
  page: { backgroundColor: colors.surface, paddingBottom: 10, paddingHorizontal: 12, overflow: 'hidden' },
  popup: { flex: 0, width: '100%', maxWidth: 420, borderRadius: 14, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth, paddingTop: 4, paddingBottom: 10, paddingHorizontal: 12 },
  confirmOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 12, backgroundColor: colors.overlay },
  confirmCard: { backgroundColor: colors.surface, padding: 14, gap: 10, borderRadius: 12, width: '100%', borderColor: colors.border, borderWidth: 1 },
  optionRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 9, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  optionSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  check: { width: 21, height: 21, borderRadius: 5, borderWidth: 1, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  checkSelected: { backgroundColor: colors.accent },
  headingRow: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  itemSymbol: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  list: { gap: 5, paddingBottom: 6 },
  accent: { fontSize: 13, fontWeight: '600', color: colors.text },
  copy: { color: colors.textMuted, lineHeight: 16, fontSize: 12 },
  error: { color: colors.danger, marginBottom: 5 },
  feedback: { color: colors.success, fontSize: 14, paddingVertical: 5, textAlign: 'center' },
  button: { alignSelf: 'center', paddingHorizontal: 12, minHeight: 38, justifyContent: 'center', borderRadius: 8, borderColor: colors.border, borderWidth: 1, marginVertical: 2 },
  disabled: { opacity: 0.48 },
  card: { borderRadius: 8, borderColor: colors.border, backgroundColor: colors.surfaceMuted, borderWidth: StyleSheet.hairlineWidth, padding: 8, gap: 3, marginBottom: 1 },
  search: { borderColor: colors.border, borderWidth: 1, borderRadius: 12, color: colors.text, paddingHorizontal: 12, minHeight: 44, marginBottom: 8 },
  friend: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10 },
  fill: { flex: 1, minWidth: 0 },
}) }
