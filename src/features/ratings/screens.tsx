import { useCallback, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { ratingsApi } from '@/src/api/ratings'
import { CoverArt, Button, Tabs, Search, WorkLabel, Status, Pager, Stars, RatingPageShell, useRatingPage, ui } from './ui'
import { ratingTarget, ratingView, ratingLanguages, ratingNoun, ratingPath, routeParam, scoreLabel, type RatingLanguage, type RatingTarget, type RatingSort } from './model'
import { PersonalRankingScreen } from './PersonalRankingScreen'
import { RatingPanel } from './RatingPanel'
import { Avatar } from '@/src/components/Avatar'

const targetTabs = [{ value: 'song', label: '单曲榜单' }, { value: 'album', label: '专辑榜单' }] as const
const viewTabs = [{ value: 'public', label: '公开榜单' }, { value: 'personal', label: '个人榜单' }] as const

export function RatingsScreen({ initialPersonal = false }: { initialPersonal?: boolean } = {}) {
  const params = useLocalSearchParams<{ type?: string | string[]; target?: string | string[]; view?: string | string[] }>()
  const [target, setTarget] = useState<RatingTarget>(() => ratingTarget(params.type ?? params.target))
  const [view, setView] = useState(() => initialPersonal ? 'personal' as const : ratingView(params.view))
  const { user, status, sessionGeneration } = useAuth()
  const router = useRouter()
  return <RatingPageShell title="歌·颂" right={<Button label="我的评分" onPress={() => router.push('/ratings/me' as never)} />}>
    <View style={{ paddingHorizontal: 13, paddingTop: 10, gap: 7 }}>
      <Tabs options={viewTabs} selected={view} onSelect={setView} />
      <Tabs options={targetTabs} selected={target} onSelect={setTarget} compact />
    </View>
    {view === 'public' ? <PublicRanking key={target} target={target} />
      : status === 'authenticated' && user
        ? <PersonalRankingScreen key={user.id + ':' + sessionGeneration + ':' + target} target={target} />
        : <SignIn />}
  </RatingPageShell>
}

function SignIn() {
  const router = useRouter()
  const { colors } = useAppTheme()
  return <View style={{ padding: 18, gap: 8 }}><Text style={[ui.body, { color: colors.textMuted }]}>登录后建立个人榜单及评分记录。</Text><Button label="登录" filled onPress={() => router.push('/(auth)/login' as never)} /></View>
}

function PublicRanking({ target }: { target: RatingTarget }) {
  const [language, setLanguage] = useState<RatingLanguage>('ALL')
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.content}>
    <Tabs options={ratingLanguages} selected={language} onSelect={setLanguage} compact />
    <Search value={draft} onChange={setDraft} onSearch={() => setQuery(draft.trim())} placeholder={target === 'song' ? '搜索歌曲或所属专辑' : '搜索专辑'} />
    <PublicRows key={target + ':' + language + ':' + query} target={target} language={language} query={query} />
  </ScrollView>
}
function PublicRows({ target, language, query }: { target: RatingTarget; language: RatingLanguage; query: string }) {
  const { colors, isDark } = useAppTheme()
  const router = useRouter()
  const load = useCallback((page: number) => ratingsApi.publicRanking(target, language, query, page), [target, language, query])
  const resource = useRatingPage(load)
  const result = resource.data
  return <>
    {result ? <Text style={[ui.meta, { color: colors.textMuted }]}>共 {result.total.toLocaleString('zh-CN')} {target === 'song' ? '首歌曲' : '张专辑'}</Text> : null}
    {result?.items.map((item, index) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'查看' + item.title + '评分'}
      onPress={() => router.push(ratingPath(target, item.id) as never)} style={({ pressed }) => [ui.row, { borderBottomColor: colors.border, opacity: pressed ? .72 : 1 }]}>
      <Text style={{ width: 25, fontSize: 13, fontWeight: '700', color: colors.accent, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{String((result.page - 1) * result.pageSize + index + 1).padStart(2, '0')}</Text>
      <CoverArt work={item} size={46} /><WorkLabel work={item} />
      <View style={{ minWidth: 59, alignItems: 'flex-end', gap: 2 }}>
        <Text style={{ color: isDark ? '#E8BD79' : '#98641E', fontWeight: '700', fontSize: item.ratingCount === 0 ? 12 : 16 }}>{scoreLabel(item.averageScore, item.ratingCount)}</Text>
        <Text style={[ui.caption, { color: colors.textMuted }]}>{item.ratingCount} 人评分</Text>
        <Text style={[ui.caption, { color: colors.textMuted }]}>{item.reviewCount} 条评价</Text>
      </View>
    </Pressable>)}
    <Status loading={resource.loading} error={resource.error} empty={result?.items.length === 0 ? '没有匹配的' + ratingNoun(target) : undefined} retry={resource.retry} />
    {result && (result.page > 1 || result.hasMore) ? <Pager result={result} loading={resource.loading} onPage={resource.setPage} /> : null}
  </>
}

const mineTabs = [{ value: 'all', label: '全部' }, { value: 'song', label: '单曲' }, { value: 'album', label: '专辑' }] as const
export function MyRatingsScreen() {
  const { status, user, sessionGeneration } = useAuth()
  const params = useLocalSearchParams<{ target?: string }>()
  const [target, setTarget] = useState<'all' | RatingTarget>(params.target === 'song' || params.target === 'album' ? params.target : 'all')
  return <RatingPageShell title="我的评分">
    <View style={{ paddingHorizontal: 13, paddingTop: 10 }}>
      <Tabs options={mineTabs} selected={target} onSelect={setTarget} />
    </View>
    {status === 'authenticated' && user ? <MineRows key={user.id + ':' + sessionGeneration + ':' + target} target={target === 'all' ? undefined : target} /> : <SignIn />}
  </RatingPageShell>
}
function MineRows({ target }: { target?: RatingTarget }) {
  const { colors, isDark } = useAppTheme()
  const router = useRouter()
  const load = useCallback((page: number) => ratingsApi.mine(target, page), [target])
  const resource = useRatingPage(load)
  const result = resource.data
  return <ScrollView contentContainerStyle={ui.content}>
    <Text style={[ui.meta, { color: colors.textMuted }]}>评分提交后不能修改，评价可删除后重新发表。</Text>
    {result?.items.map((item) => <Pressable key={item.id} accessibilityRole="button" onPress={() => router.push(ratingPath(item.target, item.targetId) as never)}
      style={({ pressed }) => [ui.row, { borderBottomColor: colors.border, opacity: pressed ? .7 : 1 }]}>
      <CoverArt work={item} size={48} />
      <View style={ui.fill}>
        <WorkLabel work={item} />
        {item.review ? <Text numberOfLines={2} style={[ui.meta, { color: colors.text }]}>{item.review.content}</Text> : null}
        <Stars score={item.score} small />
      </View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <Text style={{ color: isDark ? '#E8BD79' : '#98641E', fontSize: 16, fontWeight: '700' }}>{item.score}/10</Text>
        <Text style={[ui.caption, { color: colors.textMuted }]}>{item.review ? '已发表评价' : '仅评分'}</Text>
        <Text style={[ui.caption, { color: colors.textMuted }]}>{item.createdAt.slice(0, 10)}</Text>
      </View>
    </Pressable>)}
    <Status loading={resource.loading} error={resource.error} empty={result?.items.length === 0 ? '你还没有评分记录' : undefined} retry={resource.retry} />
    {result && (result.page > 1 || result.hasMore) ? <Pager result={result} loading={resource.loading} onPage={resource.setPage} /> : null}
  </ScrollView>
}
export function RatingDetailScreen({ target }: { target: RatingTarget }) {
  const params = useLocalSearchParams<{ songId?: string | string[]; albumId?: string | string[] }>()
  const itemId = routeParam(target === 'song' ? params.songId : params.albumId)
  return <RatingPageShell title={ratingNoun(target) + '评分'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.content}>
    {itemId ? <RatingPanel target={target} targetId={itemId} standalone /> : <Status loading={false} empty="作品不存在" retry={() => undefined} />}
  </ScrollView></RatingPageShell>
}
const sorts = [{ value: 'hot', label: '热门评价' }, { value: 'latest', label: '最新评价' }] as const
export function RatingCommentsScreen() {
  const params = useLocalSearchParams<{ target?: string | string[]; id?: string | string[] }>()
  const target = ratingTarget(params.target), itemId = routeParam(params.id)
  const [sort, setSort] = useState<RatingSort>('hot')
  return <RatingPageShell title="公开评价">
    <View style={{ paddingHorizontal: 13, paddingTop: 10 }}><Tabs options={sorts} selected={sort} onSelect={setSort} /></View>
    {itemId ? <CommentsRows key={target + ':' + itemId + ':' + sort} target={target} itemId={itemId} sort={sort} /> : <Status loading={false} empty="作品不存在" retry={() => undefined} />}
  </RatingPageShell>
}
function CommentsRows({ target, itemId, sort }: { target: RatingTarget; itemId: string; sort: RatingSort }) {
  const { colors } = useAppTheme()
  const router = useRouter()
  const load = useCallback((page: number) => ratingsApi.comments(target, itemId, sort, page), [target, itemId, sort])
  const resource = useRatingPage(load)
  const result = resource.data
  return <ScrollView contentContainerStyle={ui.content}>{result?.items.map((item) => <View key={item.id} style={[ui.block, { borderColor: colors.border }]}>
    <Pressable accessibilityRole="button" onPress={() => router.push('/user/' + encodeURIComponent(item.author.uid) as never)} style={ui.line}>
      <Avatar uid={item.author.uid} uri={item.author.avatarUrl} label={item.author.name} size={34} />
      <View style={ui.fill}><Text style={[ui.title, { color: colors.text }]}>{item.author.name}</Text><Text style={[ui.caption, { color: colors.textMuted }]}>{item.createdAt.slice(0, 10)}</Text></View>
    </Pressable>
    <Text style={[ui.body, { color: colors.text }]}>{item.content}</Text>
  </View>)}
    <Status loading={resource.loading} error={resource.error} empty={result?.items.length === 0 ? '暂无公开评价' : undefined} retry={resource.retry} />
    {result && (result.page > 1 || result.hasMore) ? <Pager result={result} loading={resource.loading} onPage={resource.setPage} /> : null}
  </ScrollView>
}
