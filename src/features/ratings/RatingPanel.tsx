import { useCallback, useState } from 'react'
import { Alert, Pressable, Text, TextInput, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAuth } from '@/src/auth/AuthProvider'
import { useAppTheme } from '@/src/theme'
import { Avatar } from '@/src/components/Avatar'
import { apiClient, getUserFacingErrorMessage } from '@/src/api/client'
import { ratingsApi, type RatingDetail, type RatingReview } from '@/src/api/ratings'
import { Button, CoverArt, Stars, Status, Tabs, WorkLabel, ui, useRatingMutation } from './ui'
import { RatingRequestFence, ratingChoice, ratingNoun, ratingPath, scoreLabel, type RatingSort, type RatingTarget } from './model'

const sorts = [{ value: 'hot', label: '热门评价' }, { value: 'latest', label: '最新评价' }] as const
export function RatingPanel({ target, targetId, standalone = false }: { target: RatingTarget; targetId: string; standalone?: boolean }) {
  const auth = useAuth()
  return <Panel key={target + ':' + targetId + ':' + (auth.user?.id || 'guest') + ':' + auth.sessionGeneration} target={target} targetId={targetId} standalone={standalone} viewer={auth.status === 'authenticated' && !!auth.user} />
}
function Panel({ target, targetId, standalone, viewer }: { target: RatingTarget; targetId: string; standalone: boolean; viewer: boolean }) {
  const theme = useAppTheme(), { colors } = theme
  const router = useRouter()
  const [detail, setDetail] = useState<RatingDetail | null>(null)
  const [sort, setSort] = useState<RatingSort>('hot')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [choice, setChoice] = useState<number | null>(null)
  const [content, setContent] = useState('')
  const [fence] = useState(() => new RatingRequestFence(() => apiClient.getSessionGeneration()))
  const mut = useRatingMutation()

  const load = useCallback(async () => {
    const valid = fence.begin()
    setLoading(true); setError(null); setDetail(null)
    try { const value = await ratingsApi.detail(target, targetId, sort, viewer); if (valid()) setDetail(value) }
    catch (e) { if (valid()) setError(getUserFacingErrorMessage(e, '评分与评价暂时无法加载。')) }
    finally { if (valid()) setLoading(false) }
  }, [fence, target, targetId, sort, viewer])
  useFocusEffect(useCallback(() => { void load(); return () => fence.invalidate() }, [fence, load]))
  const login = () => Alert.alert('请先登录', '登录后即可评分或发表评价。', [{ text: '取消' }, { text: '登录', onPress: () => router.push('/(auth)/login' as never) }])
  const submit = () => {
    if (!viewer) { login(); return }
    if (mut.busy || !detail || detail.myReview || (detail.myRating ? !content.trim() : !ratingChoice(choice))) return
    const validPrompt = mut.current()
    const send = () => { if (!validPrompt()) return; void mut.run(async (valid) => {
      setActionError(null)
      try {
        if (detail.myRating) await ratingsApi.review(target, targetId, content)
        else if (ratingChoice(choice)) await ratingsApi.rate(target, targetId, choice, content)
        if (!valid()) return
        setContent(''); setChoice(null)
        await load()
      } catch (e) {
        if (!valid()) return
        setActionError(getUserFacingErrorMessage(e, '提交未完成，请重新读取确认后再试。'))
        // A timed out/mismatched response might already have committed. Never
        // silently resend; read authoritative myRating/myReview again.
        await load()
      }
    }) }
    if (detail.myRating) send()
    else Alert.alert('确认提交 ' + choice + ' 分？', '评分提交后不能修改。', [{ text: '返回修改' }, { text: '确认评分', onPress: send }])
  }
  const like = (reviewId: string) => {
    if (!viewer) { login(); return }
    void mut.run(async (valid) => {
      setActionError(null)
      try {
        const result = await ratingsApi.like(reviewId)
        if (valid()) setDetail((current) => current ? { ...current, reviews: current.reviews.map((r) => r.id === reviewId ? { ...r, ...result } : r) } : current)
      } catch (e) { if (valid()) { setActionError(getUserFacingErrorMessage(e, '喜欢操作未完成，请刷新后确认。')); await load() } }
    })
  }
  const remove = (reviewId: string) => {
    if (!viewer || mut.busy) return
    const validPrompt = mut.current()
    Alert.alert('删除这条评价？', '评分会永久保留，可以重新发表评价。', [{ text: '取消' }, { text: '删除', style: 'destructive', onPress: () => {
      if (!validPrompt()) return
      void mut.run(async (valid) => {
        setActionError(null)
        try { await ratingsApi.removeReview(reviewId); if (valid()) await load() }
        catch (e) { if (valid()) { setActionError(getUserFacingErrorMessage(e, '删除未完成，请刷新后确认。')); await load() } }
      })
    } }])
  }
  const accent = theme.isDark ? '#E8BD79' : '#98641E'
  return <View style={{ gap: 10, marginTop: standalone ? 0 : 14 }}>
    {!standalone ? <Text style={[ui.title, { color: colors.text }]}>歌·颂 · 评分与评价</Text> : null}
    {actionError ? <Text accessibilityRole="alert" style={[ui.body, { color: colors.danger }]}>{actionError}</Text> : null}
    <Status loading={loading} error={error} retry={() => void load()} />
    {detail ? <>
      <View style={[ui.block, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        {standalone ? <View style={ui.line}>
          <CoverArt work={detail.work} size={72} /><WorkLabel work={detail.work} subtitle={[detail.albumName || detail.work.artist, detail.work.releaseYear, detail.work.languageLabel].filter(Boolean).join(' · ')} />
        </View> : null}
        <View style={[ui.line, { justifyContent: 'space-between' }]}>
          <Text style={{ fontSize: detail.stats.ratingCount ? 29 : 16, fontWeight: '800', color: accent, fontVariant: ['tabular-nums'] }}>{scoreLabel(detail.stats.averageScore, detail.stats.ratingCount)}</Text>
          <View style={[ui.fill, { alignItems: 'flex-end' }]}><Stars score={detail.stats.averageScore} /><Text style={[ui.meta, { color: colors.textMuted }]}>{detail.stats.ratingCount} 人评分 · {detail.stats.reviewCount} 条评价</Text></View>
        </View>
        {standalone ? <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Button label={'进入 EasMusic' + (target === 'song' ? '歌曲' : '专辑')} onPress={() => router.push(('/easmusic/' + target + '/' + encodeURIComponent(targetId)) as never)} />
          {detail.albumId ? <Button label="所属专辑评分" onPress={() => router.push(ratingPath('album', detail.albumId!) as never)} /> : null}
        </View> : null}
      </View>
      <View style={[ui.block, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Text style={[ui.title, { color: colors.text }]}>{detail.myRating ? '我的评分 · ' + detail.myRating.score + '/10' : '为这' + (target === 'song' ? '首歌' : '张专辑') + '评分'}</Text>
        {detail.myRating ? <Stars score={detail.myRating.score} /> : viewer ? <>
          <Text style={[ui.meta, { color: colors.textMuted }]}>{choice == null ? '请选择 1–10 分' : '已选择 ' + choice + ' 分'} · 提交后不可修改</Text>
          {[0, 5].map((start) => <View key={start} style={{ flexDirection: 'row', gap: 5 }}>
            {Array.from({ length: 5 }, (_, index) => start + index + 1).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={value + '分'}
              accessibilityState={{ selected: choice === value, disabled: mut.busy }} disabled={mut.busy} onPress={() => setChoice(value)}
              style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: 6, backgroundColor: choice === value ? colors.accentSoft : colors.surfaceMuted,
                borderWidth: 1, borderColor: choice === value ? colors.accent : colors.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? .7 : 1 })}>
              <Text style={{ color: choice === value ? colors.accent : colors.text, fontWeight: '700', fontSize: 14 }}>{value}</Text>
            </Pressable>)}
          </View>)}
        </> : null}
        {detail.myReview ? <>
          <Text style={[ui.body, { color: colors.text }]}>{detail.myReview.content}</Text>
          <Button label="删除我的评价" danger disabled={mut.busy} onPress={() => remove(detail.myReview!.id)} />
        </> : viewer ? <>
          <TextInput accessibilityLabel="评价内容" value={content} onChangeText={setContent} multiline placeholder={detail.myRating ? '写下你的评价' : '评价内容（可选，最多300字）'}
            placeholderTextColor={colors.textMuted} style={[ui.note, { color: colors.text, borderColor: colors.border }]} editable={!mut.busy} />
          <Button label={mut.busy ? '处理中…' : detail.myRating ? '发表评价' : '提交评分'} filled disabled={mut.busy || (detail.myRating ? !content.trim() : !ratingChoice(choice))} onPress={submit} />
        </> : <Button label="登录后评分" filled onPress={login} />}
      </View>
      {standalone && target === 'album' && detail.tracks.length > 0 ? <View style={{ gap: 3 }}>
        <Text style={[ui.title, { color: colors.text }]}>专辑曲目 · {detail.tracks.length}</Text>
        {detail.tracks.map((track) => <Pressable key={track.id} accessibilityRole="button" onPress={() => router.push(ratingPath('song', track.id) as never)} style={({ pressed }) => [ui.row, { borderBottomColor: colors.border, opacity: pressed ? .7 : 1 }]}>
          <CoverArt work={track} size={42} /><WorkLabel work={track} /><Text style={{ color: accent, fontSize: 13, fontWeight: '700' }}>{scoreLabel(track.averageScore, track.ratingCount)}</Text>
        </Pressable>)}
      </View> : null}
      <Text style={[ui.title, { color: colors.text }]}>院友评价</Text>
      <Tabs options={sorts} selected={sort} onSelect={(value) => { if (!mut.busy) setSort(value) }} compact />
      {detail.reviews.map((review) => <ReviewRow key={review.id} review={review} busy={mut.busy} onLike={() => like(review.id)} onDelete={() => remove(review.id)} />)}
      {!detail.reviews.length ? <Text style={[ui.body, { color: colors.textMuted }]}>暂无评价。</Text> : null}
      {detail.stats.reviewCount > detail.reviews.length ? <Button label="查看更多公开评价" onPress={() => router.push(('/ratings/comments/' + target + '?id=' + encodeURIComponent(targetId)) as never)} /> : null}
    </> : null}
  </View>
}

function ReviewRow({ review, busy, onLike, onDelete }: { review: RatingReview; busy: boolean; onLike: () => void; onDelete: () => void }) {
  const { colors, isDark } = useAppTheme()
  const router = useRouter()
  return <View style={{ gap: 5, paddingVertical: 8, borderBottomColor: colors.border, borderBottomWidth: 1 }}>
    <View style={ui.line}>
      <Pressable accessibilityRole="button" onPress={() => router.push(('/user/' + encodeURIComponent(review.user.uid)) as never)} style={[ui.line, ui.fill]}>
        <Avatar uid={review.user.uid} uri={review.user.avatarUrl} label={review.user.name} size={34} />
        <View style={ui.fill}><Text numberOfLines={1} style={[ui.title, { color: colors.text }]}>{review.user.name}</Text><Text style={[ui.meta, { color: colors.textMuted }]}>{review.createdAt.slice(0, 10)}</Text></View>
      </Pressable>
      <Text style={{ color: isDark ? '#E8BD79' : '#98641E', fontSize: 14, fontWeight: '700' }}>{review.score}/10</Text>
    </View>
    <Text style={[ui.body, { color: colors.text }]}>{review.content}</Text>
    <View style={[ui.line, { justifyContent: 'flex-end' }]}>
      {review.isOwn ? <Button label="删除评价" danger disabled={busy} onPress={onDelete} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={review.liked ? '取消喜欢' : '喜欢评价'} accessibilityState={{ selected: review.liked, disabled: busy }} disabled={busy} onPress={onLike}
        style={[ui.button, { minWidth: 55 }]}><Text style={{ color: review.liked ? colors.danger : colors.textMuted, fontSize: 15 }}>{review.liked ? '♥' : '♡'} {review.likeCount}</Text></Pressable>
    </View>
  </View>
}
