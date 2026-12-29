import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated'
import { Avatar } from '@/src/components/Avatar'
import { shunMasterApi, type AttackCode, type ShunBox, type ShunFriend, type ShunHistoryRow, type ShunItemAction, type ShunItemCode } from '@/src/api/shun-master'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { formatPublicUid } from '@/src/lib/user-identity'

const gold = '#e6c27d'
const ink = '#cdbd9c'
const attackCodes: readonly string[] = ['TARGET_FRIEND', 'DOUBLE_AMOUNT', 'EXTRA_SUSPECT']
const itemSymbols: Record<ShunItemCode, string> = {
  EXTRA_ATTEMPT: '+', FRIEND_GIFT: '◇', TARGET_FRIEND: '◎', DOUBLE_AMOUNT: '×2',
  EXTRA_SUSPECT: '☷', REVENGE: '↶', RETRY_CAPTURE: '↻',
}

function Check({ checked }: { checked: boolean }) {
  return <View style={[styles.check, checked && styles.checkSelected]}><Text style={{ color: checked ? '#211a11' : gold, fontWeight: '900', fontSize: 14 }}>{checked ? '✓' : ''}</Text></View>
}

function BoxButton({ title, onPress, disabled = false }: { title: string; onPress: () => void; disabled?: boolean }) {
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
  const compact = mode === 'attack'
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
    Alert.alert(title, message, [{ text: '取消', style: 'cancel' }, { text: '确认', onPress: action }])
  const action = (title: string, onPress: () => void, disabled = false) => <Pressable accessibilityRole="button" disabled={busy || disabled}
    onPress={onPress} style={[styles.button, (busy || disabled) && styles.disabled]}><Text style={styles.accent}>{title}</Text></Pressable>
  const settle = () => {
    if (!canSubmit || (selected.includes('TARGET_FRIEND') && !target)) return
    const consumption = selectedItems.map(item => item.name + ' ×1').join('、')
    if (!consumption) { onAttack([]); return }
    confirm('确认本次顺取', [target ? '目标：' + target.displayName : '', '消耗 ' + consumption, ...(combo?.effects ?? [])].filter(Boolean).join('\n'),
      () => onAttack(selected, selected.includes('TARGET_FRIEND') ? target?.id : undefined))
  }

  return <Modal transparent={compact} animationType={compact ? 'fade' : 'slide'} onRequestClose={busy ? undefined : onClose}>
    <View style={compact ? styles.overlay : styles.fullscreen}>
    {compact ? <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="关闭道具选择" disabled={busy} onPress={onClose} /> : null}
    <View style={[styles.page, compact && { ...styles.popup, maxHeight: height * 0.80 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{tab === 'history' ? '道具记录' : tab === 'friends' ? '任我顺 · 选择好友' : tab === 'attack' ? '顺取道具组合' : '百宝箱'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="关闭百宝箱" disabled={busy} onPress={onClose} style={styles.close}><Text style={styles.title}>×</Text></Pressable>
      </View>
      {error || loadError ? <Text accessibilityRole="alert" style={styles.error}>{error || loadError}</Text> : null}
      {feedback ? <Animated.Text entering={ZoomIn.duration(220).reduceMotion(ReduceMotion.System)} accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Animated.Text> : null}
      {busy ? <ActivityIndicator color={gold} /> : null}
      {retryTake ? action('重试原顺取请求', () => onAttack([])) : null}
      {retryItem ? action('重试上一笔道具请求', retryItem) : null}
      {tab === 'friends' ? <>
        <TextInput accessibilityLabel="搜索好友" placeholder="昵称、UID、好友 ID 或备注" placeholderTextColor={ink} value={query}
          onChangeText={value => { generation.current++; setCursor(null); setQuery(value); setFriends([]); setTarget(undefined) }} maxLength={50} style={styles.search} autoCorrect={false} />
        <FlatList style={compact ? { maxHeight: height * 0.42, flexGrow: 0 } : undefined} data={friends} keyExtractor={row => row.id} keyboardShouldPersistTaps="handled"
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
        <FlatList data={history} keyExtractor={row => row.id}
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
      </> : <ScrollView style={compact ? { flexGrow: 0, flexShrink: 1 } : undefined} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={loading}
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
              <Check checked={checked} /><View style={styles.fill}>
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
            <View style={styles.headingRow}><View style={styles.itemSymbol}><Text style={styles.accent}>{itemSymbols[item.code] || '◇'}</Text></View>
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
    </View></View>
  </Modal>
}

const styles = StyleSheet.create({
  fullscreen: { flex: 1 },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18, backgroundColor: 'rgba(0,0,0,0.52)' },
  page: { flex: 1, backgroundColor: '#211a11', paddingTop: 40, paddingBottom: 16, paddingHorizontal: 12 },
  popup: { flex: 0, width: '100%', maxWidth: 400, borderRadius: 14, borderColor: '#8e6c38', borderWidth: 1, paddingTop: 8, paddingBottom: 12, paddingHorizontal: 12 },
  optionRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 9, borderRadius: 8, borderWidth: 1, borderColor: '#6c512e' },
  optionSelected: { borderColor: gold, backgroundColor: '#332819' },
  check: { width: 21, height: 21, borderRadius: 5, borderWidth: 1, borderColor: gold, alignItems: 'center', justifyContent: 'center' },
  checkSelected: { backgroundColor: gold },
  headingRow: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  itemSymbol: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#8e6c38', borderRadius: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: gold },
  list: { gap: 6, paddingBottom: 8 },
  accent: { fontSize: 14, fontWeight: '600', color: gold },
  copy: { color: ink, lineHeight: 18, fontSize: 12 },
  error: { color: '#ffb2a3', marginBottom: 8 },
  feedback: { color: gold, fontSize: 17, paddingVertical: 8, textAlign: 'center' },
  button: { alignSelf: 'center', paddingHorizontal: 12, minHeight: 42, justifyContent: 'center', borderRadius: 8, borderColor: '#8e6c38', borderWidth: 1, marginVertical: 2 },
  disabled: { opacity: 0.48 },
  card: { borderRadius: 9, borderColor: '#6c512e', borderWidth: 1, padding: 9, gap: 4, marginBottom: 1 },
  search: { borderColor: '#8e6c38', borderWidth: 1, borderRadius: 12, color: gold, paddingHorizontal: 12, minHeight: 44, marginBottom: 8 },
  friend: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10 },
  fill: { flex: 1 },
})
