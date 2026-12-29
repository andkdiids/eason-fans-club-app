import { useCallback, useState } from 'react'
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { ratingsApi, type PersonalRanking, type RankingItem, type RankingOption } from '@/src/api/ratings'
import { apiClient, ApiError, getUserFacingErrorMessage } from '@/src/api/client'
import { useAppTheme } from '@/src/theme'
import { Button, CoverArt, Pager, Search, Status, WorkLabel, useRatingMutation, useRatingPage, ui } from './ui'
import { RatingRequestFence, moveRankItem, ratingNoun, ratingPath, rankingLimit, type RatingTarget } from './model'

export function PersonalRankingScreen({ target }: { target: RatingTarget }) {
  const { colors } = useAppTheme()
  const router = useRouter()
  const [ranking, setRanking] = useState<PersonalRanking | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const [picker, setPicker] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [fence] = useState(() => new RatingRequestFence(() => apiClient.getSessionGeneration()))
  const mut = useRatingMutation()
  const load = useCallback(async () => {
    const valid = fence.begin()
    setLoading(true); setError(null); setRanking(null)
    try { const result = await ratingsApi.personal(target); if (valid()) setRanking(result) }
    catch (e) { if (valid()) setError(getUserFacingErrorMessage(e, '个人榜单暂时无法加载。')) }
    finally { if (valid()) setLoading(false) }
  }, [fence, target])
  useFocusEffect(useCallback(() => { void load(); return () => fence.invalidate() }, [load, fence]))
  const perform = (job: () => Promise<PersonalRanking>, after?: () => void) => void mut.run(async (valid) => {
    setMutationError(null)
    try { const updated = await job(); if (valid()) { setRanking(updated); after?.() } }
    catch (error) {
      if (!valid()) return
      setMutationError(getUserFacingErrorMessage(error, '榜单修改未完成，请刷新确认后重试。'))
      if (error instanceof ApiError && error.code === 'STALE_REVISION') await load()
    }
  })
  const move = (entry: RankingItem, offset: -1 | 1) => {
    if (!ranking || mut.busy || editing) return
    const next = moveRankItem(ranking.items, entry.id, offset)
    if (next) perform(() => ratingsApi.reorder(ranking, next))
  }
  const remove = (entry: RankingItem) => {
    const valid = mut.current()
    Alert.alert('移出个人榜单？', entry.title, [{ text: '取消' }, { text: '移出', style: 'destructive', onPress: () => { if (valid()) perform(() => ratingsApi.remove(target, entry.id)) } }])
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.content}>
    <View style={ui.line}><View style={ui.fill}><Text style={[ui.title, { color: colors.text }]}>我的{ratingNoun(target)}榜</Text>
      <Text style={[ui.meta, { color: colors.textMuted }]}>{ranking ? ranking.items.length + ' / ' + ranking.limit : '最多收录 ' + rankingLimit(target) + ' 件作品'}</Text></View>
      <Button label={picker ? '收起搜索' : '+ 添加作品'} filled={!picker} disabled={loading || mut.busy || !ranking || (!picker && ranking.items.length >= ranking.limit)} onPress={() => setPicker(!picker)} /></View>
    {picker && ranking ? <RankingPicker target={target} ranking={ranking} busy={mut.busy} onAdd={(option) => perform(() => ratingsApi.add(target, option.id))} /> : null}
    {mutationError ? <View style={[ui.block, { borderColor: colors.border }]}><Text accessibilityRole="alert" style={{ color: colors.danger }}>{mutationError}</Text><Button label="重新读取榜单" disabled={mut.busy} onPress={() => { setMutationError(null); void load() }} /></View> : null}
    {ranking?.items.map((entry, index) => <View key={entry.id} style={{ paddingVertical: 8, gap: 5, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Pressable accessibilityRole="button" onPress={() => router.push(ratingPath(target, entry.targetId) as never)} style={ui.line}>
        <Text style={{ width: 24, textAlign: 'center', fontWeight: '700', color: colors.accent, fontVariant: ['tabular-nums'] }}>{String(entry.position).padStart(2, '0')}</Text>
        <CoverArt work={entry} size={46} /><WorkLabel work={entry} />
      </Pressable>
      {editing === entry.id ? <>
        <TextInput accessibilityLabel="榜单备注" value={draft} onChangeText={setDraft} placeholder="写下喜欢它的原因" placeholderTextColor={colors.textMuted} multiline
          maxLength={1000} style={[ui.note, { color: colors.text, borderColor: colors.border }]} />
        <View style={[ui.line, { justifyContent: 'flex-end' }]}><Button label="取消" onPress={() => setEditing(null)} disabled={mut.busy} />
          <Button label="保存备注" filled disabled={mut.busy} onPress={() => perform(() => ratingsApi.note(target, entry.id, draft), () => setEditing(null))} /></View>
      </> : <>
        {!!entry.note && <Text style={[ui.body, { color: colors.text, paddingLeft: 34 }]}>{entry.note}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Button label="↑" accessibilityLabel={'上移' + entry.title} compact disabled={mut.busy || !!editing || index === 0} onPress={() => move(entry, -1)} />
          <Button label="↓" accessibilityLabel={'下移' + entry.title} compact disabled={mut.busy || !!editing || index === ranking.items.length - 1} onPress={() => move(entry, 1)} />
          <Button label="备注" compact disabled={mut.busy || !!editing} onPress={() => { setDraft(entry.note || ''); setEditing(entry.id) }} />
          <Button label={'评价 ' + entry.publicCommentCount} compact onPress={() => router.push(('/ratings/comments/' + target + '?id=' + encodeURIComponent(entry.targetId)) as never)} />
          <Button label="移出" compact danger disabled={mut.busy || !!editing} onPress={() => remove(entry)} />
        </View>
      </>}
    </View>)}
    <Status loading={loading} error={error} empty={ranking?.items.length === 0 && !picker ? '尚未添加作品，可从公开曲库选择。' : undefined} retry={() => void load()} />
  </ScrollView>
}
function RankingPicker({ target, ranking, busy, onAdd }: { target: RatingTarget; ranking: PersonalRanking; busy: boolean; onAdd: (option: RankingOption) => void }) {
  const { colors } = useAppTheme()
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  return <View style={[ui.block, { borderColor: colors.border, backgroundColor: colors.surfaceMuted }]}>
    <Search placeholder={target === 'song' ? '搜索歌曲或所属专辑' : '搜索专辑'} value={draft} onChange={setDraft} onSearch={() => setQuery(draft.trim())} disabled={busy} />
    <OptionRows key={query} query={query} target={target} ranking={ranking} busy={busy} onAdd={onAdd} />
  </View>
}
function OptionRows({ query, target, ranking, busy, onAdd }: { query: string; target: RatingTarget; ranking: PersonalRanking; busy: boolean; onAdd: (option: RankingOption) => void }) {
  const { colors } = useAppTheme()
  const loader = useCallback((page: number) => ratingsApi.options(target, query, page), [target, query])
  const resource = useRatingPage(loader)
  const result = resource.data
  return <>
    {result?.items.map((item) => {
      const added = ranking.items.some((entry) => entry.targetId === item.id)
      return <View key={item.id} style={[ui.row, { borderBottomColor: colors.border }]}>
        <CoverArt work={item} size={39} /><WorkLabel work={item} />
        <Button label={added ? '已添加' : '+ 添加'} disabled={added || busy || ranking.items.length >= ranking.limit} onPress={() => onAdd(item)} />
      </View>
    })}
    <Status loading={resource.loading} error={resource.error} empty={result?.items.length === 0 ? '未找到作品' : undefined} retry={resource.retry} />
    {result && (result.page > 1 || result.hasMore) ? <Pager result={result} loading={resource.loading} onPage={resource.setPage} /> : null}
  </>
}
